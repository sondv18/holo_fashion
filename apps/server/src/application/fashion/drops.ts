// SPDX-License-Identifier: GPL-3.0-or-later
// Drop (đợt mở bán): tham số, mẫu tham gia + giá bán + sản lượng, chi phí dự toán vs thực tế, định giá & P&L, số thực tế.
import { dropPlan, dropPricing, type DropInput, type DropParams } from '@fashion/shared';
import type { Row } from '../../db/database.ts';
import type { Actor, AppContext } from '../../core/context.ts';
import { badRequest, conflict, notFound } from '../../core/errors.ts';
import { uuidv7 } from '../../core/ids.ts';
import { defaultWarehouseId } from '../stock.ts';
import { estimateStyle } from './styles.ts';
import { preorderUsed } from './orders.ts';

function dropRow(ctx: AppContext, id: string): Row {
  const d = ctx.db.get<Row>('SELECT * FROM fs_drops WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!d) throw notFound('Drop');
  return d;
}

export function listDrops(ctx: AppContext) {
  return ctx.db
    .all<Row>(
      `SELECT d.*, (SELECT COUNT(*) FROM fs_drop_styles WHERE drop_id = d.id) AS style_count,
         (SELECT COALESCE(SUM(planned_qty),0) FROM fs_drop_styles WHERE drop_id = d.id) AS planned_qty,
         (SELECT COUNT(*) FROM fs_orders WHERE drop_id = d.id AND status <> 'cancelled') AS order_count
       FROM fs_drops d WHERE d.store_id = ? ORDER BY d.created_at DESC`,
      ctx.storeId(),
    )
    .map((d) => ({
      id: d.id as string,
      code: d.code as string,
      name: d.name as string,
      launchDate: d.launch_date as string | null,
      status: d.status as string,
      preorderSlots: d.preorder_slots as number,
      preorderUsed: preorderUsed(ctx, d.id),
      styleCount: d.style_count as number,
      plannedQty: d.planned_qty as number,
      orderCount: d.order_count as number,
    }));
}

export function saveDrop(ctx: AppContext, actor: Actor, id: string | null, input: DropInput): string {
  const now = ctx.now();
  const code = input.code.toUpperCase();
  const styleIds = input.styles.map((s) => s.styleId);
  if (new Set(styleIds).size !== styleIds.length) throw badRequest('Mẫu bị trùng trong drop');
  return ctx.db.tx(() => {
    if (ctx.db.get('SELECT 1 FROM fs_drops WHERE store_id = ? AND code = ? COLLATE NOCASE AND id <> ?', ctx.storeId(), code, id ?? '')) throw conflict('DUPLICATE', `Mã drop ${code} đã tồn tại`);
    const vals = [
      code,
      input.name,
      input.launchDate ?? null,
      input.status,
      input.preorderSlots,
      input.preorderDiscountBp,
      input.sellThroughBp,
      input.salesTaxBp,
      input.returnReserveBp,
      input.shipSupportMinor,
      input.platformFeeBp,
      input.note ?? null,
    ];
    if (!id) {
      id = uuidv7();
      ctx.db.run(
        `INSERT INTO fs_drops(id, store_id, code, name, launch_date, status, preorder_slots, preorder_discount_bp, sell_through_bp, sales_tax_bp, return_reserve_bp,
           ship_support_minor, platform_fee_bp, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        ctx.storeId(),
        ...vals,
        now,
        now,
      );
    } else {
      dropRow(ctx, id);
      const used = preorderUsed(ctx, id);
      if (input.preorderSlots < used) throw badRequest(`Đã có ${used} suất pre-order được giữ, không giảm số suất xuống dưới mức này`);
      ctx.db.run(
        `UPDATE fs_drops SET code = ?, name = ?, launch_date = ?, status = ?, preorder_slots = ?, preorder_discount_bp = ?, sell_through_bp = ?, sales_tax_bp = ?,
           return_reserve_bp = ?, ship_support_minor = ?, platform_fee_bp = ?, note = ?, updated_at = ? WHERE id = ?`,
        ...vals,
        now,
        id,
      );
    }
    ctx.db.run('DELETE FROM fs_drop_styles WHERE drop_id = ?', id);
    for (const s of input.styles) {
      if (!ctx.db.get('SELECT 1 FROM fs_styles WHERE id = ? AND store_id = ?', s.styleId, ctx.storeId())) throw badRequest('Mẫu không tồn tại');
      ctx.db.run('INSERT INTO fs_drop_styles(drop_id, style_id, retail_price_minor, planned_qty) VALUES (?,?,?,?)', id, s.styleId, s.retailPriceMinor, s.plannedQty);
    }
    ctx.db.run('DELETE FROM fs_drop_costs WHERE drop_id = ?', id);
    input.costs.forEach((c, i) =>
      ctx.db.run(
        'INSERT INTO fs_drop_costs(id, drop_id, grp, name, budget_minor, actual_minor, spent_on, note, sort) VALUES (?,?,?,?,?,?,?,?,?)',
        uuidv7(),
        id,
        c.group,
        c.name,
        c.budgetMinor,
        c.actualMinor ?? null,
        c.spentOn ?? null,
        c.note ?? null,
        i,
      ),
    );
    ctx.audit(actor, 'drop.save', 'drop', id, { code, name: input.name });
    return id!;
  });
}

/** Giá vốn / SP của một mẫu: ưu tiên giá vốn bình quân thực của hàng đang có (sau khi nhận lô), nếu chưa có thì dự toán theo định mức. */
export function styleCogs(ctx: AppContext, styleId: string): { estimateMinor: number; actualMinor: number | null; usedMinor: number } {
  const est = estimateStyle(ctx, styleId);
  const estimateMinor = est.length ? Math.round(est.reduce((a, e) => a + e.totalMinor, 0) / est.length) : 0;
  const wh = defaultWarehouseId(ctx);
  const r = ctx.db.get<Row>(
    `SELECT COALESCE(SUM(b.qty_on_hand_milli),0) AS q, COALESCE(SUM(b.qty_on_hand_milli * b.avg_cost_minor),0) AS v FROM fs_variants fv
     JOIN product_variants v ON v.product_id = fv.product_id JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ? WHERE fv.style_id = ? AND b.qty_on_hand_milli > 0`,
    wh,
    styleId,
  )!;
  let actualMinor: number | null = r.q > 0 ? Math.round(r.v / r.q) : null;
  if (actualMinor === null) {
    const last = ctx.db.get<Row>("SELECT unit_cost_minor FROM fs_batches WHERE style_id = ? AND status = 'received' ORDER BY received_at DESC LIMIT 1", styleId);
    actualMinor = (last?.unit_cost_minor as number | undefined) ?? null;
  }
  return { estimateMinor, actualMinor, usedMinor: actualMinor ?? estimateMinor };
}

export function getDrop(ctx: AppContext, id: string) {
  const d = dropRow(ctx, id);
  const styles = ctx.db.all<Row>(
    'SELECT ds.*, s.code, s.name FROM fs_drop_styles ds JOIN fs_styles s ON s.id = ds.style_id WHERE ds.drop_id = ? ORDER BY s.code',
    id,
  );
  const costs = ctx.db.all<Row>('SELECT * FROM fs_drop_costs WHERE drop_id = ? ORDER BY sort', id).map((c) => ({
    group: c.grp as string,
    name: c.name as string,
    budgetMinor: c.budget_minor as number,
    actualMinor: c.actual_minor as number | null,
    appliedMinor: (c.actual_minor as number | null) ?? (c.budget_minor as number),
    spentOn: c.spent_on as string | null,
    note: c.note as string | null,
  }));
  const params: DropParams = {
    sellThroughBp: d.sell_through_bp,
    preorderDiscountBp: d.preorder_discount_bp,
    salesTaxBp: d.sales_tax_bp,
    returnReserveBp: d.return_reserve_bp,
    shipSupportMinor: d.ship_support_minor,
    platformFeeBp: d.platform_fee_bp,
    preorderSlots: d.preorder_slots,
  };
  const totalCost = costs.reduce((a, c) => a + c.appliedMinor, 0);
  const cogs = styles.map((s) => styleCogs(ctx, s.style_id));
  const items = styles.map((s, i) => ({ priceMinor: s.retail_price_minor as number, cogsMinor: cogs[i]!.usedMinor, plannedQty: s.planned_qty as number }));
  const pricing = dropPricing(items, totalCost, params);
  const plan = dropPlan(items, totalCost, params);
  // Thực tế
  const sold = ctx.db.get<Row>(
    `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN order_type <> 'gift' THEN subtotal_minor - discount_minor ELSE 0 END),0) AS revenue,
       COALESCE(SUM(cogs_minor),0) AS cogs, COALESCE(SUM(platform_fee_minor),0) AS fee,
       COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_minor ELSE paid_minor END),0) AS collected,
       COALESCE(SUM(CASE WHEN order_type = 'preorder' THEN subtotal_minor ELSE 0 END),0) AS pre_rev
     FROM fs_orders WHERE drop_id = ? AND status <> 'cancelled' AND stock_posted = 1`,
    id,
  )!;
  const units = ctx.db.get<Row>(
    `SELECT COALESCE(SUM(CASE WHEN o.order_type <> 'gift' THEN oi.qty ELSE 0 END),0) AS sold, COALESCE(SUM(CASE WHEN o.order_type = 'gift' THEN oi.qty ELSE 0 END),0) AS gift
     FROM fs_order_items oi JOIN fs_orders o ON o.id = oi.order_id WHERE o.drop_id = ? AND o.status <> 'cancelled' AND o.stock_posted = 1 AND oi.direction = 'out'`,
    id,
  )!;
  const produced = ctx.db.get<Row>("SELECT COALESCE(SUM(qty_passed),0) AS q, COALESCE(SUM(total_cost_minor),0) AS v FROM fs_batches WHERE drop_id = ? AND status = 'received'", id)!;
  const preUsed = preorderUsed(ctx, id);
  return {
    id: d.id as string,
    code: d.code as string,
    name: d.name as string,
    launchDate: d.launch_date as string | null,
    status: d.status as string,
    note: d.note as string | null,
    ...params,
    preorderUsed: preUsed,
    preorderRemaining: Math.max(0, d.preorder_slots - preUsed),
    styles: styles.map((s, i) => ({
      styleId: s.style_id as string,
      code: s.code as string,
      name: s.name as string,
      retailPriceMinor: s.retail_price_minor as number,
      plannedQty: s.planned_qty as number,
      cogsEstimateMinor: cogs[i]!.estimateMinor,
      cogsActualMinor: cogs[i]!.actualMinor,
      cogsMinor: cogs[i]!.usedMinor,
      ...pricing.rows[i]!,
    })),
    costs,
    budgetTotalMinor: costs.reduce((a, c) => a + c.budgetMinor, 0),
    actualTotalMinor: costs.reduce((a, c) => a + (c.actualMinor ?? 0), 0),
    appliedTotalMinor: totalCost,
    allocPerUnitMinor: pricing.allocMinor,
    plan,
    actual: {
      orders: sold.n as number,
      unitsSold: units.sold as number,
      unitsGift: units.gift as number,
      revenueMinor: sold.revenue as number,
      cogsMinor: sold.cogs as number,
      platformFeeMinor: sold.fee as number,
      collectedMinor: sold.collected as number,
      producedQty: produced.q as number,
      productionCostMinor: produced.v as number,
      sellThroughBp: produced.q > 0 ? Math.round(((units.sold as number) * 10000) / (produced.q as number)) : 0,
      grossProfitMinor: (sold.revenue as number) - (sold.cogs as number),
    },
  };
}
