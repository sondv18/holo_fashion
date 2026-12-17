// SPDX-License-Identifier: GPL-3.0-or-later
// Đơn online nhiều dòng: loại đơn (pre-order / thường / tặng / đổi size), kênh, ship, thanh toán, trạng thái.
// Kho: chốt đơn (Mới → Đã chốt) trừ kho theo giá vốn bình quân; hủy / hoàn sau khi đã chốt cộng lại đúng giá vốn đã trừ.
import {
  ORDER_TRANSITIONS,
  PLATFORM_CHANNELS,
  STOCK_OUT_STATUSES,
  businessDate,
  normalizePhone,
  normalizeSearch,
  percentOf,
  startOfBusinessDay,
  valueOf,
  type OrderInput,
  type OrderStatus,
} from '@fashion/shared';
import type { z } from 'zod';
import type { OrderPaymentInput, OrderStatusInput } from '@fashion/shared';
import type { Row } from '../../db/database.ts';
import type { Actor, AppContext } from '../../core/context.ts';
import { requirePerm } from '../../core/context.ts';
import { badRequest, conflict, notFound } from '../../core/errors.ts';
import { uuidv7 } from '../../core/ids.ts';
import { saveCustomer } from '../partners.ts';
import { allowNegativeStock, defaultWarehouseId, getBalance, postMovement } from '../stock.ts';
import { fashionSettings } from './styles.ts';

function orderRow(ctx: AppContext, id: string): Row {
  const o = ctx.db.get<Row>('SELECT * FROM fs_orders WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!o) throw notFound('Đơn hàng');
  return o;
}

function productForOrder(ctx: AppContext, productId: string): Row {
  const p = ctx.db.get<Row>(
    `SELECT p.id, p.sku, p.name, p.kind, p.active, v.id AS variant_id, pu.retail_price_minor FROM products p JOIN product_variants v ON v.product_id = p.id
     JOIN product_units pu ON pu.variant_id = v.id AND pu.is_base = 1 WHERE p.id = ? AND p.store_id = ?`,
    productId,
    ctx.storeId(),
  );
  if (!p) throw badRequest('Mã hàng không tồn tại');
  if (p.kind === 'material') throw badRequest(`"${p.name}" là vật tư, không bán được`);
  return p;
}

/** Số suất pre-order đang giữ (không tính đơn đã hủy). */
export function preorderUsed(ctx: AppContext, dropId: string): number {
  return ctx.db.get<Row>("SELECT COUNT(*) AS n FROM fs_orders WHERE drop_id = ? AND order_type = 'preorder' AND status <> 'cancelled' AND preorder_no IS NOT NULL", dropId)!.n as number;
}

function assignPreorderNo(ctx: AppContext, drop: Row): number {
  const used = new Set(
    ctx.db.all<Row>("SELECT preorder_no FROM fs_orders WHERE drop_id = ? AND status <> 'cancelled' AND preorder_no IS NOT NULL", drop.id).map((r) => r.preorder_no as number),
  );
  for (let n = 1; n <= drop.preorder_slots; n++) if (!used.has(n)) return n;
  throw conflict('PREORDER_FULL', `Đã hết suất pre-order của drop ${drop.name} (${drop.preorder_slots} suất)`);
}

interface PricedItem {
  product: Row;
  direction: 'out' | 'in';
  qty: number;
  listPrice: number;
  discountBp: number;
  unitPrice: number;
  lineTotal: number;
}

function priceItems(ctx: AppContext, input: OrderInput, drop: Row | null): PricedItem[] {
  return input.items.map((it) => {
    const product = productForOrder(ctx, it.productId);
    const listPrice = product.retail_price_minor as number;
    if (it.direction === 'in' && input.orderType !== 'exchange') throw badRequest('Chỉ đơn đổi size mới có dòng hàng khách trả lại');
    let discountBp = 0;
    let unitPrice = listPrice;
    if (it.direction === 'in' || input.orderType === 'gift') unitPrice = 0;
    else if (input.orderType === 'preorder') {
      discountBp = drop?.preorder_discount_bp ?? 0;
      unitPrice = listPrice - percentOf(listPrice, discountBp);
    } else if (input.orderType === 'exchange') unitPrice = it.unitPriceMinor ?? 0;
    else if (it.unitPriceMinor !== null && it.unitPriceMinor !== undefined) unitPrice = it.unitPriceMinor;
    return { product, direction: it.direction, qty: it.qty, listPrice, discountBp, unitPrice, lineTotal: it.direction === 'in' ? 0 : unitPrice * it.qty };
  });
}

function resolveCustomer(ctx: AppContext, actor: Actor, input: OrderInput): string | null {
  if (input.customerId) {
    if (!ctx.db.get('SELECT 1 FROM customers WHERE id = ? AND store_id = ?', input.customerId, ctx.storeId())) throw badRequest('Khách hàng không tồn tại');
    return input.customerId;
  }
  const phone = normalizePhone(input.customerPhone);
  if (!phone) return null;
  const found = ctx.db.get<Row>('SELECT id FROM customers WHERE store_id = ? AND phone_normalized = ? ORDER BY created_at LIMIT 1', ctx.storeId(), phone);
  if (found) return found.id;
  return saveCustomer(ctx, actor, null, { name: input.customerName, phone: input.customerPhone, groupId: null, creditLimitMinor: null, address: input.shipAddress ?? null, taxCode: null, note: null, active: true });
}

function totals(ctx: AppContext, input: OrderInput, items: PricedItem[], drop: Row | null) {
  const subtotal = items.reduce((a, i) => a + i.lineTotal, 0);
  if (input.discountMinor > subtotal) throw badRequest('Giảm giá lớn hơn tiền hàng');
  const net = subtotal - input.discountMinor;
  const feeBp = drop ? (drop.platform_fee_bp as number) : fashionSettings(ctx).platformFeeBp;
  const platformFee = PLATFORM_CHANNELS.includes(input.channel) ? percentOf(net, feeBp) : 0;
  const total = net + input.shipFeeMinor;
  let paid = 0;
  if (input.paymentStatus === 'paid') paid = total;
  else if (input.paymentStatus === 'deposit') {
    if (input.paidMinor <= 0 || input.paidMinor >= total) throw badRequest('Tiền cọc phải lớn hơn 0 và nhỏ hơn tổng đơn');
    paid = input.paidMinor;
  }
  return { subtotal, platformFee, total, paid };
}

function loadDrop(ctx: AppContext, input: OrderInput): Row | null {
  if (!input.dropId) {
    if (input.orderType === 'preorder') throw badRequest('Đơn pre-order phải chọn drop');
    return null;
  }
  const d = ctx.db.get<Row>('SELECT * FROM fs_drops WHERE id = ? AND store_id = ?', input.dropId, ctx.storeId());
  if (!d) throw badRequest('Drop không tồn tại');
  if (input.orderType === 'preorder' && d.preorder_slots <= 0) throw badRequest('Drop này không mở pre-order');
  return d;
}

function writeItems(ctx: AppContext, orderId: string, items: PricedItem[]): void {
  ctx.db.run('DELETE FROM fs_order_items WHERE order_id = ?', orderId);
  items.forEach((i, idx) =>
    ctx.db.run(
      `INSERT INTO fs_order_items(id, order_id, product_id, direction, qty, list_price_minor, discount_bp, unit_price_minor, line_total_minor, sku_snapshot, name_snapshot, sort)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      uuidv7(),
      orderId,
      i.product.id,
      i.direction,
      i.qty,
      i.listPrice,
      i.discountBp,
      i.unitPrice,
      i.lineTotal,
      i.product.sku,
      i.product.name,
      idx,
    ),
  );
}

export function createOrder(ctx: AppContext, actor: Actor, input: OrderInput, idempotencyKey: string | null): { id: string; orderNo: string } {
  if (idempotencyKey) {
    const ex = ctx.db.get<Row>('SELECT id, order_no FROM fs_orders WHERE idempotency_key = ?', idempotencyKey);
    if (ex) return { id: ex.id, orderNo: ex.order_no };
  }
  const now = ctx.now();
  return ctx.db.tx(() => {
    const drop = loadDrop(ctx, input);
    const items = priceItems(ctx, input, drop);
    const t = totals(ctx, input, items, drop);
    const customerId = resolveCustomer(ctx, actor, input);
    const id = uuidv7();
    const orderedAt = input.orderedAt ?? now;
    const orderNo = ctx.nextDocNo('DH', orderedAt);
    const preorderNo = input.orderType === 'preorder' ? assignPreorderNo(ctx, drop!) : null;
    ctx.db.run(
      `INSERT INTO fs_orders(id, store_id, order_no, drop_id, order_type, channel, customer_id, customer_name, customer_phone, ship_address, ref_order_id, preorder_no,
         subtotal_minor, discount_minor, ship_fee_minor, ship_cost_minor, platform_fee_minor, total_minor, payment_status, paid_minor, status, carrier, tracking_no, note,
         ordered_at, idempotency_key, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'new', ?,?,?,?,?,?,?,?)`,
      id,
      ctx.storeId(),
      orderNo,
      drop?.id ?? null,
      input.orderType,
      input.channel,
      customerId,
      input.customerName,
      input.customerPhone ?? null,
      input.shipAddress ?? null,
      input.refOrderId ?? null,
      preorderNo,
      t.subtotal,
      input.discountMinor,
      input.shipFeeMinor,
      input.shipCostMinor,
      t.platformFee,
      t.total,
      input.paymentStatus,
      t.paid,
      input.carrier ?? null,
      input.trackingNo ?? null,
      input.note ?? null,
      orderedAt,
      idempotencyKey,
      actor.userId,
      now,
      now,
    );
    writeItems(ctx, id, items);
    ctx.audit(actor, 'order.create', 'order', id, { orderNo, type: input.orderType, total: t.total });
    if (input.confirm) changeStatus(ctx, actor, id, { status: 'confirmed' });
    return { id, orderNo };
  });
}

/** Sửa đơn: chỉ khi còn "Mới" (chưa trừ kho). */
export function updateOrder(ctx: AppContext, actor: Actor, id: string, input: OrderInput): void {
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    if (o.status !== 'new') throw conflict('ORDER_LOCKED', 'Chỉ sửa được đơn ở trạng thái Mới; đơn đã chốt hãy hủy rồi tạo lại');
    if (o.order_type !== input.orderType && (o.order_type === 'preorder' || input.orderType === 'preorder')) throw badRequest('Không đổi loại đơn pre-order; hãy hủy và tạo đơn mới');
    if (o.order_type === 'preorder' && (input.dropId ?? null) !== o.drop_id) throw badRequest('Không đổi drop của đơn pre-order');
    const drop = loadDrop(ctx, input);
    const items = priceItems(ctx, input, drop);
    const t = totals(ctx, input, items, drop);
    const customerId = resolveCustomer(ctx, actor, input);
    ctx.db.run(
      `UPDATE fs_orders SET drop_id = ?, order_type = ?, channel = ?, customer_id = ?, customer_name = ?, customer_phone = ?, ship_address = ?, ref_order_id = ?,
         subtotal_minor = ?, discount_minor = ?, ship_fee_minor = ?, ship_cost_minor = ?, platform_fee_minor = ?, total_minor = ?, payment_status = ?, paid_minor = ?,
         carrier = ?, tracking_no = ?, note = ?, ordered_at = ?, updated_at = ? WHERE id = ?`,
      drop?.id ?? null,
      input.orderType,
      input.channel,
      customerId,
      input.customerName,
      input.customerPhone ?? null,
      input.shipAddress ?? null,
      input.refOrderId ?? null,
      t.subtotal,
      input.discountMinor,
      input.shipFeeMinor,
      input.shipCostMinor,
      t.platformFee,
      t.total,
      input.paymentStatus,
      t.paid,
      input.carrier ?? null,
      input.trackingNo ?? null,
      input.note ?? null,
      input.orderedAt ?? o.ordered_at,
      ctx.now(),
      id,
    );
    writeItems(ctx, id, items);
    ctx.audit(actor, 'order.update', 'order', id, { total: t.total });
    if (input.confirm) changeStatus(ctx, actor, id, { status: 'confirmed' });
  });
}

function postStockOut(ctx: AppContext, orderId: string): void {
  const wh = defaultWarehouseId(ctx);
  const items = ctx.db.all<Row>('SELECT oi.*, v.id AS variant_id FROM fs_order_items oi JOIN product_variants v ON v.product_id = oi.product_id WHERE oi.order_id = ? ORDER BY oi.sort', orderId);
  if (!allowNegativeStock(ctx)) {
    const need = new Map<string, { name: string; qty: number; variantId: string }>();
    for (const i of items.filter((x) => x.direction === 'out')) {
      const cur = need.get(i.variant_id) ?? { name: i.sku_snapshot as string, qty: 0, variantId: i.variant_id };
      cur.qty += i.qty * 1000;
      need.set(i.variant_id, cur);
    }
    const short = [...need.values()].filter((n) => getBalance(ctx, wh, n.variantId).qty < n.qty);
    if (short.length) throw conflict('OUT_OF_STOCK', `Không đủ hàng: ${short.map((s) => s.name).join(', ')}`, { items: short.map((s) => s.name) });
  }
  let cogs = 0;
  for (const i of items) {
    const qtyMilli = i.qty * 1000;
    if (i.direction === 'out') {
      const r = postMovement(ctx, { warehouseId: wh, variantId: i.variant_id, type: 'order_out', sourceType: 'order', sourceId: orderId, qtyDeltaMilli: -qtyMilli });
      const c = valueOf(qtyMilli, r.unitCostMinor);
      cogs += c;
      ctx.db.run('UPDATE fs_order_items SET cost_price_minor = ?, cogs_minor = ? WHERE id = ?', r.unitCostMinor, c, i.id);
    } else {
      // Hàng khách trả lại (đổi size): nhập lại theo giá vốn bình quân hiện tại.
      const avg = getBalance(ctx, wh, i.variant_id).avg;
      const c = valueOf(qtyMilli, avg);
      postMovement(ctx, { warehouseId: wh, variantId: i.variant_id, type: 'order_return', sourceType: 'order', sourceId: orderId, qtyDeltaMilli: qtyMilli, inValueMinor: c });
      cogs -= c;
      ctx.db.run('UPDATE fs_order_items SET cost_price_minor = ?, cogs_minor = ? WHERE id = ?', avg, -c, i.id);
    }
  }
  ctx.db.run('UPDATE fs_orders SET stock_posted = 1, cogs_minor = ? WHERE id = ?', cogs, orderId);
}

function reverseStock(ctx: AppContext, orderId: string): void {
  const wh = defaultWarehouseId(ctx);
  const items = ctx.db.all<Row>('SELECT oi.*, v.id AS variant_id FROM fs_order_items oi JOIN product_variants v ON v.product_id = oi.product_id WHERE oi.order_id = ?', orderId);
  for (const i of items) {
    const qtyMilli = i.qty * 1000;
    if (i.direction === 'out') {
      postMovement(ctx, { warehouseId: wh, variantId: i.variant_id, type: 'order_return', sourceType: 'order', sourceId: orderId, qtyDeltaMilli: qtyMilli, inValueMinor: (i.cogs_minor as number) ?? 0 });
    } else {
      postMovement(ctx, { warehouseId: wh, variantId: i.variant_id, type: 'order_out', sourceType: 'order', sourceId: orderId, qtyDeltaMilli: -qtyMilli });
    }
  }
  ctx.db.run('UPDATE fs_orders SET stock_posted = 0 WHERE id = ?', orderId);
}

export function changeStatus(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof OrderStatusInput>): void {
  const now = ctx.now();
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    const from = o.status as OrderStatus;
    const to = input.status;
    if (from === to) return;
    if (!ORDER_TRANSITIONS[from].includes(to)) throw conflict('BAD_TRANSITION', `Không chuyển được đơn từ "${from}" sang "${to}"`);
    if (to === 'cancelled') {
      if (from !== 'new') requirePerm(actor, 'orders.cancel');
      if (from !== 'new' && !input.reason) throw badRequest('Hủy / hoàn đơn đã chốt phải ghi lý do');
    }
    const wasOut = STOCK_OUT_STATUSES.includes(from) && !!o.stock_posted;
    const willOut = STOCK_OUT_STATUSES.includes(to);
    if (!wasOut && willOut) postStockOut(ctx, id);
    if (wasOut && !willOut) reverseStock(ctx, id);
    const set: string[] = ['status = ?', 'updated_at = ?'];
    const vals: unknown[] = [to, now];
    if (to === 'confirmed') {
      set.push('confirmed_at = ?');
      vals.push(now);
    }
    if (to === 'shipping') {
      set.push('shipped_at = ?');
      vals.push(now);
    }
    if (to === 'done') {
      set.push('done_at = ?');
      vals.push(now);
      if (!o.confirmed_at) {
      set.push('confirmed_at = ?');
      vals.push(now);
    }
    }
    if (to === 'cancelled') {
      set.push('cancelled_at = ?', 'cancel_reason = ?');
      vals.push(now, input.reason ?? null);
    }
    if (input.carrier !== undefined) {
      set.push('carrier = ?');
      vals.push(input.carrier);
    }
    if (input.trackingNo !== undefined) {
      set.push('tracking_no = ?');
      vals.push(input.trackingNo);
    }
    ctx.db.run(`UPDATE fs_orders SET ${set.join(', ')} WHERE id = ?`, ...(vals as string[]), id);
    ctx.audit(actor, 'order.status', 'order', id, { from, to, reason: input.reason ?? null });
    ctx.touchTxnTime(now);
  });
}

export function setPayment(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof OrderPaymentInput>): void {
  ctx.db.tx(() => {
    const o = orderRow(ctx, id);
    if (o.status === 'cancelled') throw conflict('ORDER_LOCKED', 'Đơn đã hủy');
    let paid = 0;
    if (input.paymentStatus === 'paid') paid = o.total_minor;
    else if (input.paymentStatus === 'deposit') {
      paid = input.paidMinor ?? 0;
      if (paid <= 0 || paid >= o.total_minor) throw badRequest('Tiền cọc phải lớn hơn 0 và nhỏ hơn tổng đơn');
    }
    const codCollected = o.payment_status === 'cod' && input.paymentStatus === 'paid' ? ctx.now() : o.cod_collected_at;
    ctx.db.run('UPDATE fs_orders SET payment_status = ?, paid_minor = ?, cod_collected_at = ?, updated_at = ? WHERE id = ?', input.paymentStatus, paid, codCollected, ctx.now(), id);
    ctx.audit(actor, 'order.payment', 'order', id, input);
  });
}

function orderDto(r: Row) {
  return {
    id: r.id as string,
    orderNo: r.order_no as string,
    dropId: r.drop_id as string | null,
    dropName: (r.drop_name as string | null) ?? null,
    orderType: r.order_type as string,
    channel: r.channel as string,
    customerId: r.customer_id as string | null,
    customerName: r.customer_name as string,
    customerPhone: r.customer_phone as string | null,
    shipAddress: r.ship_address as string | null,
    preorderNo: r.preorder_no as number | null,
    preorderSlots: (r.preorder_slots as number | null) ?? null,
    subtotalMinor: r.subtotal_minor as number,
    discountMinor: r.discount_minor as number,
    shipFeeMinor: r.ship_fee_minor as number,
    shipCostMinor: r.ship_cost_minor as number,
    platformFeeMinor: r.platform_fee_minor as number,
    totalMinor: r.total_minor as number,
    cogsMinor: r.cogs_minor as number,
    paymentStatus: r.payment_status as string,
    paidMinor: r.paid_minor as number,
    status: r.status as OrderStatus,
    carrier: r.carrier as string | null,
    trackingNo: r.tracking_no as string | null,
    note: r.note as string | null,
    orderedAt: r.ordered_at as number,
    confirmedAt: r.confirmed_at as number | null,
    shippedAt: r.shipped_at as number | null,
    doneAt: r.done_at as number | null,
    cancelledAt: r.cancelled_at as number | null,
    cancelReason: r.cancel_reason as string | null,
    itemCount: (r.item_count as number | undefined) ?? undefined,
    itemsText: (r.items_text as string | undefined) ?? undefined,
  };
}

const LIST_SELECT = `SELECT o.*, d.name AS drop_name, d.preorder_slots,
  (SELECT COALESCE(SUM(qty),0) FROM fs_order_items WHERE order_id = o.id AND direction = 'out') AS item_count,
  (SELECT GROUP_CONCAT(sku_snapshot || ' ×' || qty, ', ') FROM fs_order_items WHERE order_id = o.id AND direction = 'out') AS items_text
  FROM fs_orders o LEFT JOIN fs_drops d ON d.id = o.drop_id`;

export interface OrderQuery {
  q?: string;
  status?: string;
  channel?: string;
  orderType?: string;
  paymentStatus?: string;
  dropId?: string;
  from?: number;
  to?: number;
  limit?: number;
  offset?: number;
}

export function listOrders(ctx: AppContext, query: OrderQuery) {
  const where = ['o.store_id = ?'];
  const params: unknown[] = [ctx.storeId()];
  for (const [col, v] of [
    ['o.status', query.status],
    ['o.channel', query.channel],
    ['o.order_type', query.orderType],
    ['o.payment_status', query.paymentStatus],
    ['o.drop_id', query.dropId],
  ] as const) {
    if (v) {
      where.push(`${col} = ?`);
      params.push(v);
    }
  }
  if (query.from !== undefined) {
      where.push('o.ordered_at >= ?');
      params.push(query.from);
    }
  if (query.to !== undefined) {
      where.push('o.ordered_at < ?');
      params.push(query.to);
    }
  const q = (query.q ?? '').trim();
  if (q) {
    const phone = normalizePhone(q);
    where.push('(o.order_no LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.tracking_no LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${phone ?? q}%`, `%${q}%`);
  }
  const w = where.join(' AND ');
  const total = ctx.db.get<Row>(`SELECT COUNT(*) AS c FROM fs_orders o WHERE ${w}`, ...(params as string[]))!.c as number;
  const rows = ctx.db.all<Row>(`${LIST_SELECT} WHERE ${w} ORDER BY o.ordered_at DESC LIMIT ? OFFSET ?`, ...(params as string[]), Math.min(query.limit ?? 50, 500), query.offset ?? 0);
  return { total, items: rows.map(orderDto) };
}

export function getOrder(ctx: AppContext, id: string) {
  orderRow(ctx, id);
  const r = ctx.db.get<Row>(`${LIST_SELECT} WHERE o.id = ?`, id)!;
  const items = ctx.db.all<Row>(
    `SELECT oi.*, fv.size, cw.name AS colorway_name FROM fs_order_items oi LEFT JOIN fs_variants fv ON fv.product_id = oi.product_id
     LEFT JOIN fs_colorways cw ON cw.id = fv.colorway_id WHERE oi.order_id = ? ORDER BY oi.sort`,
    id,
  );
  return {
    ...orderDto(r),
    store: ctx.store()?.name ?? '',
    items: items.map((i) => ({
      id: i.id as string,
      productId: i.product_id as string,
      direction: i.direction as 'out' | 'in',
      qty: i.qty as number,
      sku: i.sku_snapshot as string,
      name: i.name_snapshot as string,
      size: i.size as string | null,
      colorwayName: i.colorway_name as string | null,
      listPriceMinor: i.list_price_minor as number,
      discountBp: i.discount_bp as number,
      unitPriceMinor: i.unit_price_minor as number,
      lineTotalMinor: i.line_total_minor as number,
      costPriceMinor: i.cost_price_minor as number | null,
      cogsMinor: i.cogs_minor as number | null,
    })),
  };
}

/** Phiếu đóng gói cho nhiều đơn (in một lần). */
export function packingSlips(ctx: AppContext, ids: string[]) {
  return ids.map((id) => getOrder(ctx, id));
}

// ---------------- Màn hình Hôm nay
export function todayReport(ctx: AppContext) {
  const tz = ctx.tz();
  const now = ctx.now();
  const from = startOfBusinessDay(now, tz);
  const to = from + 86_400_000;
  const sid = ctx.storeId();
  const wh = defaultWarehouseId(ctx);
  const st = fashionSettings(ctx);
  const ordersToday = ctx.db.all<Row>(`${LIST_SELECT} WHERE o.store_id = ? AND o.ordered_at >= ? AND o.ordered_at < ? ORDER BY o.ordered_at DESC`, sid, from, to).map(orderDto);
  const toPack = ctx.db.all<Row>(`${LIST_SELECT} WHERE o.store_id = ? AND o.status = 'confirmed' ORDER BY o.confirmed_at`, sid).map(orderDto);
  const shipping = ctx.db.all<Row>(`${LIST_SELECT} WHERE o.store_id = ? AND o.status = 'shipping' ORDER BY o.shipped_at`, sid).map(orderDto);
  const codPending = ctx.db.all<Row>(`${LIST_SELECT} WHERE o.store_id = ? AND o.payment_status = 'cod' AND o.status IN ('shipping','done') ORDER BY o.shipped_at`, sid).map(orderDto);
  const lowStock = ctx.db
    .all<Row>(
      `SELECT p.id, p.sku, p.name, COALESCE(b.qty_on_hand_milli,0) AS qty_milli FROM products p JOIN product_variants v ON v.product_id = p.id
       LEFT JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ?
       WHERE p.store_id = ? AND p.kind = 'finished' AND p.active = 1 AND COALESCE(b.qty_on_hand_milli,0) <= ? ORDER BY qty_milli, p.sku LIMIT 100`,
      wh,
      sid,
      st.lowStockQty * 1000,
    )
    .map((r) => ({ productId: r.id as string, sku: r.sku as string, name: r.name as string, qty: Math.round((r.qty_milli as number) / 1000) }));
  // Doanh thu & lãi gộp: đơn chốt trong ngày (đã trừ kho), không tính đơn đã hủy.
  const s = ctx.db.get<Row>(
    `SELECT COUNT(*) AS n,
       COALESCE(SUM(CASE WHEN order_type <> 'gift' THEN subtotal_minor - discount_minor ELSE 0 END),0) AS revenue,
       COALESCE(SUM(CASE WHEN order_type <> 'gift' THEN cogs_minor ELSE 0 END),0) AS cogs,
       COALESCE(SUM(CASE WHEN order_type = 'gift' THEN cogs_minor ELSE 0 END),0) AS gift_cost,
       COALESCE(SUM(platform_fee_minor),0) AS platform_fee,
       COALESCE(SUM(ship_fee_minor),0) AS ship_fee,
       COALESCE(SUM(ship_cost_minor),0) AS ship_cost
     FROM fs_orders WHERE store_id = ? AND status <> 'cancelled' AND confirmed_at >= ? AND confirmed_at < ?`,
    sid,
    from,
    to,
  )!;
  const units = ctx.db.get<Row>(
    `SELECT COALESCE(SUM(oi.qty),0) AS q FROM fs_order_items oi JOIN fs_orders o ON o.id = oi.order_id
     WHERE o.store_id = ? AND o.status <> 'cancelled' AND o.order_type <> 'gift' AND oi.direction = 'out' AND o.confirmed_at >= ? AND o.confirmed_at < ?`,
    sid,
    from,
    to,
  )!.q as number;
  const cancelledToday = ctx.db.get<Row>('SELECT COUNT(*) AS n FROM fs_orders WHERE store_id = ? AND cancelled_at >= ? AND cancelled_at < ?', sid, from, to)!.n as number;
  const drops = ctx.db
    .all<Row>("SELECT id, code, name, preorder_slots FROM fs_drops WHERE store_id = ? AND status <> 'closed' AND preorder_slots > 0 ORDER BY created_at", sid)
    .map((d) => {
      const used = preorderUsed(ctx, d.id);
      return { id: d.id as string, code: d.code as string, name: d.name as string, slots: d.preorder_slots as number, used, remaining: Math.max(0, d.preorder_slots - used) };
    });
  const revenue = s.revenue as number;
  const cogs = s.cogs as number;
  const giftCost = s.gift_cost as number;
  return {
    date: businessDate(now, tz),
    ordersToday,
    toPack,
    shipping,
    codPending,
    codPendingMinor: codPending.reduce((a, o) => a + o.totalMinor - o.paidMinor, 0),
    lowStock,
    lowStockQty: st.lowStockQty,
    preorder: drops,
    sales: {
      orders: s.n as number,
      units,
      revenueMinor: revenue,
      cogsMinor: cogs,
      giftCostMinor: giftCost,
      platformFeeMinor: s.platform_fee as number,
      shipFeeMinor: s.ship_fee as number,
      shipCostMinor: s.ship_cost as number,
      /** Lãi gộp = doanh thu hàng − giá vốn hàng bán − giá vốn hàng tặng. */
      grossProfitMinor: revenue - cogs - giftCost,
      cancelled: cancelledToday,
    },
  };
}

export function searchSellable(ctx: AppContext, q: string) {
  const wh = defaultWarehouseId(ctx);
  const n = normalizeSearch(q);
  return ctx.db
    .all<Row>(
      `SELECT p.id, p.sku, p.name, pu.retail_price_minor, COALESCE(b.qty_on_hand_milli,0) AS qty_milli FROM products p JOIN product_variants v ON v.product_id = p.id
       JOIN product_units pu ON pu.variant_id = v.id AND pu.is_base = 1 LEFT JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ?
       WHERE p.store_id = ? AND p.kind <> 'material' AND p.active = 1 AND (p.sku LIKE ? OR p.search_text LIKE ?) ORDER BY p.sku LIMIT 30`,
      wh,
      ctx.storeId(),
      `%${q.trim()}%`,
      `%${n}%`,
    )
    .map((r) => ({ productId: r.id as string, sku: r.sku as string, name: r.name as string, priceMinor: r.retail_price_minor as number, qty: Math.round((r.qty_milli as number) / 1000) }));
}
