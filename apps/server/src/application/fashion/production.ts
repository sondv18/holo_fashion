// SPDX-License-Identifier: GPL-3.0-or-later
// Lô sản xuất tại xưởng gia công: đặt số lượng theo mã (màu × size) → theo dõi công đoạn → nhận hàng + QC.
// Khi nhận: trừ vật tư theo lượng thực dùng, cộng thành phẩm đạt QC, tính giá vốn thật của lô.
import { allocate, percentOf, valueOf, withWaste, withinTolerance, type BatchStatus } from '@fashion/shared';
import type { z } from 'zod';
import type { BatchCreateInput, BatchPatchInput, BatchReceiveInput, BatchStageInput } from '@fashion/shared';
import type { Row } from '../../db/database.ts';
import type { Actor, AppContext } from '../../core/context.ts';
import { badRequest, conflict, notFound } from '../../core/errors.ts';
import { uuidv7 } from '../../core/ids.ts';
import { allowNegativeStock, defaultWarehouseId, getBalance, postMovement } from '../stock.ts';
import { bomFor, estimateStyle, fashionSettings, getPom } from './styles.ts';

function batchRow(ctx: AppContext, id: string): Row {
  const b = ctx.db.get<Row>('SELECT * FROM fs_batches WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!b) throw notFound('Lô sản xuất');
  return b;
}
function assertEditable(b: Row): void {
  if (b.status !== 'draft' && b.status !== 'in_progress') throw conflict('BATCH_LOCKED', 'Lô đã nhận hàng hoặc đã hủy, không sửa được');
}
function variantOf(ctx: AppContext, styleId: string, productId: string): Row {
  const v = ctx.db.get<Row>('SELECT fv.*, v.id AS variant_id FROM fs_variants fv JOIN product_variants v ON v.product_id = fv.product_id WHERE fv.product_id = ? AND fv.style_id = ?', productId, styleId);
  if (!v) throw badRequest('Mã hàng không thuộc mẫu của lô');
  return v;
}

/** Vật tư và chi phí dự kiến theo định mức × số lượng đặt từng phối màu. */
function planFromBom(ctx: AppContext, styleId: string, lines: { productId: string; qty: number }[]) {
  const qtyByColor = new Map<string, number>();
  for (const l of lines) {
    const v = variantOf(ctx, styleId, l.productId);
    qtyByColor.set(v.colorway_id, (qtyByColor.get(v.colorway_id) ?? 0) + l.qty);
  }
  const materials = new Map<string, number>();
  const costs = new Map<string, number>();
  for (const [cw, qty] of qtyByColor) {
    if (!qty) continue;
    for (const l of bomFor(ctx, styleId, cw)) {
      if (l.lineType === 'material' && l.materialId) materials.set(l.materialId, (materials.get(l.materialId) ?? 0) + withWaste(l.qtyMilli, l.wasteBp) * qty);
      else if (l.lineType === 'cost') {
        const name = l.name ?? '';
        costs.set(name, (costs.get(name) ?? 0) + (l.unitCostMinor ?? 0) * qty);
      }
    }
  }
  return { materials, costs };
}

/** R&D phân bổ cho một lô: R&D × số lượng lô ÷ số lượng dự kiến của mẫu, không vượt phần chưa phân bổ
 *  (số lượng dự kiến = 0 thì lô nhận hết phần còn lại). Khớp với cách tính giá vốn dự tính. */
function rndShare(style: Row, batchQty: number): number {
  const remaining = Math.max(0, (style.rnd_cost_minor as number) - (style.rnd_amortized_minor as number));
  const planned = style.planned_qty as number;
  if (planned <= 0) return remaining;
  return Math.min(remaining, Math.round(((style.rnd_cost_minor as number) * batchQty) / planned));
}

export function createBatch(ctx: AppContext, actor: Actor, input: z.infer<typeof BatchCreateInput>): string {
  const now = ctx.now();
  return ctx.db.tx(() => {
    const style = ctx.db.get<Row>('SELECT * FROM fs_styles WHERE id = ? AND store_id = ?', input.styleId, ctx.storeId());
    if (!style) throw badRequest('Mẫu không tồn tại');
    if (input.dropId && !ctx.db.get('SELECT 1 FROM fs_drops WHERE id = ? AND store_id = ?', input.dropId, ctx.storeId())) throw badRequest('Drop không tồn tại');
    if (input.factoryId && !ctx.db.get('SELECT 1 FROM suppliers WHERE id = ? AND store_id = ?', input.factoryId, ctx.storeId())) throw badRequest('Xưởng không tồn tại');
    const lines = input.lines.filter((l) => l.qty > 0);
    if (!lines.length) throw badRequest('Lô phải có ít nhất một mã với số lượng > 0');
    const st = fashionSettings(ctx);
    const id = uuidv7();
    ctx.db.run(
      `INSERT INTO fs_batches(id, store_id, batch_no, style_id, drop_id, factory_id, status, due_date, vat_bp, rnd_alloc_minor, note, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?, 'draft', ?,?,?,?,?,?,?)`,
      id,
      ctx.storeId(),
      ctx.nextDocNo('LSX', now),
      input.styleId,
      input.dropId ?? null,
      input.factoryId ?? null,
      input.dueDate ?? null,
      st.vatInCost ? st.inputVatBp : 0,
      rndShare(style, lines.reduce((a, l) => a + l.qty, 0)),
      input.note ?? null,
      actor.userId,
      now,
      now,
    );
    writeLines(ctx, id, input.styleId, lines);
    st.batchStages.forEach((name, i) => ctx.db.run("INSERT INTO fs_batch_stages(batch_id, seq, name, status) VALUES (?, ?, ?, 'todo')", id, i + 1, name));
    const plan = planFromBom(ctx, input.styleId, lines);
    writeMaterials(ctx, id, [...plan.materials].map(([materialId, plannedQtyMilli]) => ({ materialId, plannedQtyMilli })));
    writeCosts(ctx, id, [...plan.costs].map(([name, amountMinor]) => ({ name, amountMinor, vatApplies: true })));
    ctx.audit(actor, 'batch.create', 'batch', id, { styleId: input.styleId, qty: lines.reduce((a, l) => a + l.qty, 0) });
    return id;
  });
}

function writeLines(ctx: AppContext, batchId: string, styleId: string, lines: { productId: string; qty: number }[]): void {
  const ids = lines.map((l) => l.productId);
  if (new Set(ids).size !== ids.length) throw badRequest('Mã hàng bị trùng trong lô');
  ctx.db.run('DELETE FROM fs_batch_lines WHERE batch_id = ?', batchId);
  for (const l of lines) {
    variantOf(ctx, styleId, l.productId);
    if (l.qty > 0) ctx.db.run('INSERT INTO fs_batch_lines(id, batch_id, product_id, qty_planned) VALUES (?,?,?,?)', uuidv7(), batchId, l.productId, l.qty);
  }
}
function writeMaterials(ctx: AppContext, batchId: string, mats: { materialId: string; plannedQtyMilli: number }[]): void {
  ctx.db.run('DELETE FROM fs_batch_materials WHERE batch_id = ?', batchId);
  for (const m of mats) {
    if (!ctx.db.get("SELECT 1 FROM products WHERE id = ? AND store_id = ? AND kind = 'material'", m.materialId, ctx.storeId())) throw badRequest('Vật tư không tồn tại');
    ctx.db.run(
      'INSERT INTO fs_batch_materials(id, batch_id, material_product_id, planned_qty_milli) VALUES (?,?,?,?) ON CONFLICT(batch_id, material_product_id) DO UPDATE SET planned_qty_milli = planned_qty_milli + excluded.planned_qty_milli',
      uuidv7(),
      batchId,
      m.materialId,
      m.plannedQtyMilli,
    );
  }
}
function writeCosts(ctx: AppContext, batchId: string, costs: { name: string; amountMinor: number; vatApplies: boolean }[]): void {
  ctx.db.run('DELETE FROM fs_batch_costs WHERE batch_id = ?', batchId);
  costs.forEach((c, i) => ctx.db.run('INSERT INTO fs_batch_costs(id, batch_id, name, amount_minor, vat_applies, sort) VALUES (?,?,?,?,?,?)', uuidv7(), batchId, c.name, c.amountMinor, c.vatApplies, i));
}

export function patchBatch(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof BatchPatchInput>): void {
  ctx.db.tx(() => {
    const b = batchRow(ctx, id);
    assertEditable(b);
    if (input.dropId && !ctx.db.get('SELECT 1 FROM fs_drops WHERE id = ? AND store_id = ?', input.dropId, ctx.storeId())) throw badRequest('Drop không tồn tại');
    if (input.factoryId && !ctx.db.get('SELECT 1 FROM suppliers WHERE id = ? AND store_id = ?', input.factoryId, ctx.storeId())) throw badRequest('Xưởng không tồn tại');
    ctx.db.run(
      `UPDATE fs_batches SET factory_id = ?, drop_id = ?, due_date = ?, note = ?, vat_bp = ?, rnd_alloc_minor = ?, updated_at = ? WHERE id = ?`,
      input.factoryId !== undefined ? input.factoryId : b.factory_id,
      input.dropId !== undefined ? input.dropId : b.drop_id,
      input.dueDate !== undefined ? input.dueDate : b.due_date,
      input.note !== undefined ? input.note : b.note,
      input.vatBp ?? b.vat_bp,
      input.rndAllocMinor ?? b.rnd_alloc_minor,
      ctx.now(),
      id,
    );
    if (input.lines) writeLines(ctx, id, b.style_id, input.lines.filter((l) => l.qty > 0));
    if (input.costs) writeCosts(ctx, id, input.costs);
    if (input.materials) writeMaterials(ctx, id, input.materials);
    ctx.audit(actor, 'batch.update', 'batch', id, input);
  });
}

/** Tính lại vật tư & chi phí dự kiến theo định mức hiện tại và số lượng đặt. */
export function replanBatch(ctx: AppContext, actor: Actor, id: string): void {
  ctx.db.tx(() => {
    const b = batchRow(ctx, id);
    assertEditable(b);
    const lines = ctx.db.all<Row>('SELECT product_id, qty_planned FROM fs_batch_lines WHERE batch_id = ?', id).map((l) => ({ productId: l.product_id as string, qty: l.qty_planned as number }));
    const plan = planFromBom(ctx, b.style_id, lines);
    writeMaterials(ctx, id, [...plan.materials].map(([materialId, plannedQtyMilli]) => ({ materialId, plannedQtyMilli })));
    writeCosts(ctx, id, [...plan.costs].map(([name, amountMinor]) => ({ name, amountMinor, vatApplies: true })));
    const style = ctx.db.get<Row>('SELECT * FROM fs_styles WHERE id = ?', b.style_id)!;
    ctx.db.run('UPDATE fs_batches SET rnd_alloc_minor = ?, updated_at = ? WHERE id = ?', rndShare(style, lines.reduce((a, l) => a + l.qty, 0)), ctx.now(), id);
    ctx.audit(actor, 'batch.replan', 'batch', id);
  });
}

export function setBatchStage(ctx: AppContext, actor: Actor, id: string, seq: number, input: z.infer<typeof BatchStageInput>): void {
  ctx.db.tx(() => {
    const b = batchRow(ctx, id);
    assertEditable(b);
    const r = ctx.db.run('UPDATE fs_batch_stages SET status = ?, note = ?, done_at = ? WHERE batch_id = ? AND seq = ?', input.status, input.note ?? null, input.status === 'done' ? ctx.now() : null, id, seq);
    if (!r.changes) throw notFound('Công đoạn');
    if (b.status === 'draft' && input.status !== 'todo') ctx.db.run("UPDATE fs_batches SET status = 'in_progress', updated_at = ? WHERE id = ?", ctx.now(), id);
    ctx.audit(actor, 'batch.stage', 'batch', id, { seq, ...input });
  });
}

export function setBatchStatus(ctx: AppContext, actor: Actor, id: string, status: 'in_progress' | 'cancelled'): void {
  ctx.db.tx(() => {
    const b = batchRow(ctx, id);
    assertEditable(b);
    ctx.db.run('UPDATE fs_batches SET status = ?, updated_at = ? WHERE id = ?', status, ctx.now(), id);
    ctx.audit(actor, status === 'cancelled' ? 'batch.cancel' : 'batch.start', 'batch', id);
  });
}

/**
 * Nhận hàng + QC. Giá vốn lô = vật tư thực dùng (theo giá vốn bình quân lúc xuất) + chi phí gia công/in/wash/bao bì
 * + VAT đầu vào (nếu tính vào giá vốn) + khấu hao R&D phân bổ cho lô. Chia cho số SP đạt; hàng lỗi không nhập kho
 * (chi phí của hàng lỗi dồn vào hàng đạt). Phân bổ giữa các mã theo giá vốn dự toán của phối màu.
 */
export function receiveBatch(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof BatchReceiveInput>) {
  const now = ctx.now();
  return ctx.db.tx(() => {
    const b = batchRow(ctx, id);
    assertEditable(b);
    const wh = defaultWarehouseId(ctx);
    const lines = ctx.db.all<Row>(
      'SELECT bl.*, fv.colorway_id, fv.size, v.id AS variant_id FROM fs_batch_lines bl JOIN fs_variants fv ON fv.product_id = bl.product_id JOIN product_variants v ON v.product_id = bl.product_id WHERE bl.batch_id = ?',
      id,
    );
    const got = new Map(input.lines.map((l) => [l.productId, l]));
    for (const pid of got.keys()) if (!lines.some((l) => l.product_id === pid)) throw badRequest('Mã hàng không thuộc lô');
    const recv = lines.map((l) => ({ ...l, passed: got.get(l.product_id)?.passed ?? 0, defect: got.get(l.product_id)?.defect ?? 0 }) as Row & { passed: number; defect: number });
    const totalPassed = recv.reduce((a, l) => a + l.passed, 0);
    const totalDefect = recv.reduce((a, l) => a + l.defect, 0);
    if (totalPassed <= 0) throw badRequest('Phải có ít nhất 1 SP đạt QC để nhận lô');

    // Vật tư thực dùng
    const mats = ctx.db.all<Row>('SELECT bm.*, p.name, v.id AS variant_id FROM fs_batch_materials bm JOIN products p ON p.id = bm.material_product_id JOIN product_variants v ON v.product_id = p.id WHERE bm.batch_id = ?', id);
    const actualOverride = new Map((input.materials ?? []).map((m) => [m.materialId, m.actualQtyMilli]));
    for (const mid of actualOverride.keys()) if (!mats.some((m) => m.material_product_id === mid)) throw badRequest('Vật tư không thuộc lô');
    const use = mats.map((m) => ({ ...m, actual: actualOverride.get(m.material_product_id) ?? (m.planned_qty_milli as number) }) as Row & { actual: number });
    if (!allowNegativeStock(ctx)) {
      const short = use
        .filter((m) => m.actual > 0)
        .map((m) => ({ name: m.name as string, needMilli: m.actual, haveMilli: getBalance(ctx, wh, m.variant_id).qty }))
        .filter((x) => x.haveMilli < x.needMilli);
      if (short.length) throw conflict('MATERIAL_SHORTAGE', `Không đủ vật tư: ${short.map((s) => s.name).join(', ')}`, { items: short });
    }
    let materialMinor = 0;
    for (const m of use) {
      let value = 0;
      let unitCost = getBalance(ctx, wh, m.variant_id).avg;
      if (m.actual > 0) {
        const r = postMovement(ctx, { warehouseId: wh, variantId: m.variant_id, type: 'production_use', sourceType: 'batch', sourceId: id, qtyDeltaMilli: -m.actual });
        unitCost = r.unitCostMinor;
        value = valueOf(m.actual, unitCost);
      }
      materialMinor += value;
      ctx.db.run('UPDATE fs_batch_materials SET actual_qty_milli = ?, unit_cost_minor = ?, value_minor = ? WHERE id = ?', m.actual, unitCost, value, m.id);
    }
    const costs = ctx.db.all<Row>('SELECT amount_minor, vat_applies FROM fs_batch_costs WHERE batch_id = ?', id);
    const extraMinor = costs.reduce((a, c) => a + (c.amount_minor as number), 0);
    const vatBase = materialMinor + costs.filter((c) => c.vat_applies).reduce((a, c) => a + (c.amount_minor as number), 0);
    const vatMinor = percentOf(vatBase, b.vat_bp);
    // R&D không vượt phần chưa phân bổ lúc nhận (hai lô mở song song không cùng gánh trọn R&D)
    const st = ctx.db.get<Row>('SELECT rnd_cost_minor, rnd_amortized_minor FROM fs_styles WHERE id = ?', b.style_id)!;
    const rndMinor = Math.min(b.rnd_alloc_minor as number, Math.max(0, (st.rnd_cost_minor as number) - (st.rnd_amortized_minor as number)));
    const totalMinor = materialMinor + extraMinor + vatMinor + rndMinor;

    // Phân bổ giá vốn cho từng mã, nhập kho thành phẩm
    const est = new Map(estimateStyle(ctx, b.style_id).map((e) => [e.colorwayId, e.totalMinor]));
    const allEst = recv.every((l) => (est.get(l.colorway_id) ?? 0) > 0);
    const weights = recv.map((l) => l.passed * (allEst ? est.get(l.colorway_id)! : 1));
    const alloc = allocate(totalMinor, weights);
    recv.forEach((l, i) => {
      if (l.passed > 0) {
        postMovement(ctx, { warehouseId: wh, variantId: l.variant_id, type: 'production_in', sourceType: 'batch', sourceId: id, qtyDeltaMilli: l.passed * 1000, inValueMinor: alloc[i]! });
      }
      ctx.db.run('UPDATE fs_batch_lines SET qty_passed = ?, qty_defect = ?, cost_alloc_minor = ? WHERE id = ?', l.passed, l.defect, alloc[i]!, l.id);
    });

    // QC theo POM
    let outCount = 0;
    if (input.measures?.length) {
      const pom = new Map(getPom(ctx, b.style_id).map((p) => [p.id, p]));
      for (const m of input.measures) {
        const p = pom.get(m.pointId);
        if (!p) throw badRequest('Điểm đo không thuộc mẫu');
        const size = m.size.toUpperCase();
        const spec = p.values[size];
        const ok = spec === undefined ? true : withinTolerance(m.measuredCm, spec, p.tolCm);
        if (!ok) outCount++;
        ctx.db.run(
          'INSERT INTO fs_qc_measures(batch_id, point_id, size, measured_cm, spec_cm, within) VALUES (?,?,?,?,?,?) ON CONFLICT(batch_id, point_id, size) DO UPDATE SET measured_cm = excluded.measured_cm, spec_cm = excluded.spec_cm, within = excluded.within',
          id,
          m.pointId,
          size,
          m.measuredCm,
          spec ?? null,
          ok,
        );
      }
    }
    ctx.db.run(
      `UPDATE fs_batches SET status = 'received', received_at = ?, material_cost_minor = ?, extra_cost_minor = ?, vat_minor = ?, total_cost_minor = ?,
         qty_passed = ?, qty_defect = ?, unit_cost_minor = ?, qc_note = ?, qc_out_count = ?, updated_at = ? WHERE id = ?`,
      now,
      materialMinor,
      extraMinor,
      vatMinor,
      totalMinor,
      totalPassed,
      totalDefect,
      Math.round(totalMinor / totalPassed),
      input.qcNote ?? null,
      outCount,
      now,
      id,
    );
    ctx.db.run('UPDATE fs_batches SET rnd_alloc_minor = ? WHERE id = ?', rndMinor, id);
    ctx.db.run('UPDATE fs_styles SET rnd_amortized_minor = rnd_amortized_minor + ?, updated_at = ? WHERE id = ?', rndMinor, now, b.style_id);
    ctx.audit(actor, 'batch.receive', 'batch', id, { totalPassed, totalDefect, totalMinor, outCount });
    ctx.touchTxnTime(now);
    return { totalMinor, materialMinor, extraMinor, vatMinor, rndMinor, qtyPassed: totalPassed, qtyDefect: totalDefect, unitCostMinor: Math.round(totalMinor / totalPassed), qcOutCount: outCount };
  });
}

export function listBatches(ctx: AppContext, opts: { status?: string; styleId?: string; dropId?: string } = {}) {
  const where = ['b.store_id = ?'];
  const params: string[] = [ctx.storeId()];
  if (opts.status) {
    where.push('b.status = ?');
    params.push(opts.status);
  }
  if (opts.styleId) {
    where.push('b.style_id = ?');
    params.push(opts.styleId);
  }
  if (opts.dropId) {
    where.push('b.drop_id = ?');
    params.push(opts.dropId);
  }
  return ctx.db
    .all<Row>(
      `SELECT b.*, s.code AS style_code, s.name AS style_name, f.name AS factory_name, d.name AS drop_name,
         (SELECT COALESCE(SUM(qty_planned),0) FROM fs_batch_lines WHERE batch_id = b.id) AS qty_planned,
         (SELECT COUNT(*) FROM fs_batch_stages WHERE batch_id = b.id) AS stages_total,
         (SELECT COUNT(*) FROM fs_batch_stages WHERE batch_id = b.id AND status = 'done') AS stages_done
       FROM fs_batches b JOIN fs_styles s ON s.id = b.style_id LEFT JOIN suppliers f ON f.id = b.factory_id LEFT JOIN fs_drops d ON d.id = b.drop_id
       WHERE ${where.join(' AND ')} ORDER BY b.created_at DESC LIMIT 500`,
      ...params,
    )
    .map((b) => ({
      id: b.id as string,
      batchNo: b.batch_no as string,
      styleId: b.style_id as string,
      styleCode: b.style_code as string,
      styleName: b.style_name as string,
      factoryName: b.factory_name as string | null,
      dropName: b.drop_name as string | null,
      status: b.status as BatchStatus,
      dueDate: b.due_date as string | null,
      qtyPlanned: b.qty_planned as number,
      qtyPassed: b.qty_passed as number | null,
      qtyDefect: b.qty_defect as number | null,
      unitCostMinor: b.unit_cost_minor as number | null,
      totalCostMinor: b.total_cost_minor as number | null,
      stagesTotal: b.stages_total as number,
      stagesDone: b.stages_done as number,
      createdAt: b.created_at as number,
      receivedAt: b.received_at as number | null,
    }));
}

export function getBatch(ctx: AppContext, id: string) {
  const b = batchRow(ctx, id);
  const head = listBatches(ctx, {}).find((x) => x.id === id)!;
  const wh = defaultWarehouseId(ctx);
  const lines = ctx.db.all<Row>(
    `SELECT bl.*, p.sku, fv.size, fv.colorway_id, cw.name AS colorway_name FROM fs_batch_lines bl JOIN products p ON p.id = bl.product_id
     JOIN fs_variants fv ON fv.product_id = bl.product_id JOIN fs_colorways cw ON cw.id = fv.colorway_id WHERE bl.batch_id = ? ORDER BY fv.sort`,
    id,
  );
  const mats = ctx.db.all<Row>(
    `SELECT bm.*, p.name, p.sku, u.name AS unit_name, v.avg_cost_minor, COALESCE(sb.qty_on_hand_milli,0) AS stock_milli
     FROM fs_batch_materials bm JOIN products p ON p.id = bm.material_product_id JOIN product_variants v ON v.product_id = p.id
     JOIN units u ON u.id = v.base_unit_id LEFT JOIN stock_balances sb ON sb.variant_id = v.id AND sb.warehouse_id = ? WHERE bm.batch_id = ? ORDER BY p.name`,
    wh,
    id,
  );
  const est = new Map(estimateStyle(ctx, b.style_id).map((e) => [e.colorwayId, e.totalMinor]));
  return {
    ...head,
    factoryId: b.factory_id as string | null,
    dropId: b.drop_id as string | null,
    note: b.note as string | null,
    vatBp: b.vat_bp as number,
    rndAllocMinor: b.rnd_alloc_minor as number,
    materialCostMinor: b.material_cost_minor as number | null,
    extraCostMinor: b.extra_cost_minor as number | null,
    vatMinor: b.vat_minor as number | null,
    qcNote: b.qc_note as string | null,
    qcOutCount: b.qc_out_count as number | null,
    lines: lines.map((l) => ({
      productId: l.product_id as string,
      sku: l.sku as string,
      colorwayId: l.colorway_id as string,
      colorwayName: l.colorway_name as string,
      size: l.size as string,
      qtyPlanned: l.qty_planned as number,
      qtyPassed: l.qty_passed as number | null,
      qtyDefect: l.qty_defect as number | null,
      costAllocMinor: l.cost_alloc_minor as number | null,
      estUnitCostMinor: est.get(l.colorway_id) ?? 0,
    })),
    stages: ctx.db.all<Row>('SELECT seq, name, status, note, done_at FROM fs_batch_stages WHERE batch_id = ? ORDER BY seq', id).map((s) => ({
      seq: s.seq as number,
      name: s.name as string,
      status: s.status as string,
      note: s.note as string | null,
      doneAt: s.done_at as number | null,
    })),
    costs: ctx.db.all<Row>('SELECT name, amount_minor, vat_applies FROM fs_batch_costs WHERE batch_id = ? ORDER BY sort', id).map((c) => ({
      name: c.name as string,
      amountMinor: c.amount_minor as number,
      vatApplies: !!c.vat_applies,
    })),
    materials: mats.map((m) => ({
      materialId: m.material_product_id as string,
      name: m.name as string,
      sku: m.sku as string,
      unitName: m.unit_name as string,
      plannedQtyMilli: m.planned_qty_milli as number,
      actualQtyMilli: m.actual_qty_milli as number | null,
      unitCostMinor: (m.unit_cost_minor as number | null) ?? (m.avg_cost_minor as number),
      valueMinor: m.value_minor as number | null,
      stockMilli: m.stock_milli as number,
    })),
    measures: ctx.db.all<Row>('SELECT point_id, size, measured_cm, spec_cm, within FROM fs_qc_measures WHERE batch_id = ?', id).map((m) => ({
      pointId: m.point_id as string,
      size: m.size as string,
      measuredCm: m.measured_cm as number,
      specCm: m.spec_cm as number | null,
      within: !!m.within,
    })),
    pom: getPom(ctx, b.style_id),
  };
}
