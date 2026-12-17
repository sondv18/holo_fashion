// SPDX-License-Identifier: GPL-3.0-or-later
// Mẫu thiết kế (style) → phối màu → size. Mỗi biến thể màu-size là một "sản phẩm" kho riêng (kind = finished)
// để tận dụng nguyên phần kho, giá vốn bình quân, kiểm kê, tem nhãn, bán tại quầy của khuôn.
import crypto from 'node:crypto';
import {
  STYLE_STEPS,
  DEFAULT_FASHION_SETTINGS,
  bomUnitCost,
  variantSku,
  normalizeSearch,
  type BomInput,
  type FashionSettings,
  type PomInput,
  type StyleInput,
} from '@fashion/shared';
import type { z } from 'zod';
import type { MaterialInput, AttachmentInput, StyleStepInput, TechVersionInput } from '@fashion/shared';
import type { Row } from '../../db/database.ts';
import type { Actor, AppContext } from '../../core/context.ts';
import { badRequest, conflict, notFound } from '../../core/errors.ts';
import { uuidv7 } from '../../core/ids.ts';
import { findOrCreateUnit, saveProduct } from '../catalog.ts';
import { defaultWarehouseId } from '../stock.ts';

// ---------------- Cài đặt
export function fashionSettings(ctx: AppContext): FashionSettings {
  return { ...DEFAULT_FASHION_SETTINGS, ...ctx.getSetting<Partial<FashionSettings>>('fashion', {}) };
}
export function saveFashionSettings(ctx: AppContext, actor: Actor, input: FashionSettings): void {
  ctx.db.tx(() => {
    ctx.setSetting('fashion', input);
    ctx.audit(actor, 'fashion.settings', 'settings', 'fashion', input);
  });
}

// ---------------- Mẫu
function styleRow(ctx: AppContext, id: string): Row {
  const s = ctx.db.get<Row>('SELECT * FROM fs_styles WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!s) throw notFound('Mẫu');
  return s;
}

export function listStyles(ctx: AppContext, opts: { q?: string; status?: string } = {}) {
  const wh = defaultWarehouseId(ctx);
  const where = ['s.store_id = ?'];
  const params: unknown[] = [ctx.storeId()];
  if (opts.status) {
    where.push('s.status = ?');
    params.push(opts.status);
  }
  const rows = ctx.db.all<Row>(
    `SELECT s.*, c.name AS category_name,
       (SELECT COUNT(*) FROM fs_colorways cw WHERE cw.style_id = s.id AND cw.active = 1) AS colorway_count,
       (SELECT COUNT(*) FROM fs_style_steps st WHERE st.style_id = s.id AND st.status = 'done') AS steps_done,
       (SELECT COALESCE(SUM(b.qty_on_hand_milli),0) FROM fs_variants fv JOIN product_variants v ON v.product_id = fv.product_id
          JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ? WHERE fv.style_id = s.id) AS qty_milli
     FROM fs_styles s LEFT JOIN categories c ON c.id = s.category_id WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC`,
    wh,
    ...(params as string[]),
  );
  const q = normalizeSearch(opts.q ?? '');
  return rows
    .filter((r) => !q || normalizeSearch(`${r.code} ${r.name} ${r.collection ?? ''}`).includes(q))
    .map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      categoryName: r.category_name,
      collection: r.collection,
      sizes: JSON.parse(r.sizes_json) as string[],
      retailPriceMinor: r.retail_price_minor,
      status: r.status,
      colorwayCount: r.colorway_count,
      stepsDone: r.steps_done,
      qtyOnHand: Math.round(r.qty_milli / 1000),
      updatedAt: r.updated_at,
    }));
}

/** Tạo / sửa mẫu, đồng bộ biến thể màu × size thành mã kho. Size hoặc màu bị bỏ thì mã kho ngừng bán (không xóa lịch sử). */
export function saveStyle(ctx: AppContext, actor: Actor, id: string | null, input: StyleInput): string {
  const sizes = [...new Set(input.sizes.map((s) => s.trim().toUpperCase()))];
  const colorCodes = input.colorways.map((c) => c.code.toUpperCase());
  if (new Set(colorCodes).size !== colorCodes.length) throw badRequest('Mã phối màu bị trùng');
  const now = ctx.now();
  const sid = ctx.storeId();
  return ctx.db.tx(() => {
    const code = input.code.toUpperCase();
    const dup = ctx.db.get<Row>('SELECT id FROM fs_styles WHERE store_id = ? AND code = ? COLLATE NOCASE AND id <> ?', sid, code, id ?? '');
    if (dup) throw conflict('DUPLICATE', `Mã mẫu ${code} đã tồn tại`);
    if (input.categoryId && !ctx.db.get('SELECT 1 FROM categories WHERE id = ? AND store_id = ?', input.categoryId, sid)) throw badRequest('Danh mục không tồn tại');
    if (!id) {
      id = uuidv7();
      ctx.db.run(
        `INSERT INTO fs_styles(id, store_id, code, name, category_id, collection, sizes_json, retail_price_minor, rnd_cost_minor, planned_qty, status, note, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        sid,
        code,
        input.name,
        input.categoryId ?? null,
        input.collection ?? null,
        JSON.stringify(sizes),
        input.retailPriceMinor,
        input.rndCostMinor,
        input.plannedQty,
        input.status,
        input.note ?? null,
        now,
        now,
      );
      for (let step = 1; step <= STYLE_STEPS.length; step++) {
        ctx.db.run("INSERT INTO fs_style_steps(style_id, step, status, note, updated_by, updated_at) VALUES (?, ?, 'todo', NULL, ?, ?)", id, step, actor.userId, now);
      }
    } else {
      const cur = styleRow(ctx, id);
      if (cur.code !== code && ctx.db.get('SELECT 1 FROM fs_variants WHERE style_id = ?', id)) {
        throw badRequest('Không đổi được mã mẫu khi đã sinh mã kho; hãy tạo mẫu mới');
      }
      ctx.db.run(
        `UPDATE fs_styles SET code = ?, name = ?, category_id = ?, collection = ?, sizes_json = ?, retail_price_minor = ?, rnd_cost_minor = ?, planned_qty = ?,
           status = ?, note = ?, updated_at = ? WHERE id = ?`,
        code,
        input.name,
        input.categoryId ?? null,
        input.collection ?? null,
        JSON.stringify(sizes),
        input.retailPriceMinor,
        input.rndCostMinor,
        input.plannedQty,
        input.status,
        input.note ?? null,
        now,
        id,
      );
    }
    // Phối màu
    const existing = ctx.db.all<Row>('SELECT * FROM fs_colorways WHERE style_id = ?', id);
    const keep = new Set<string>();
    input.colorways.forEach((c, idx) => {
      const ccode = c.code.toUpperCase();
      const match = existing.find((e) => (c.id && e.id === c.id) || e.code === ccode);
      if (match) {
        if (match.code !== ccode && ctx.db.get('SELECT 1 FROM fs_variants WHERE colorway_id = ?', match.id)) {
          throw badRequest(`Không đổi được mã phối màu ${match.code} khi đã sinh mã kho`);
        }
        ctx.db.run('UPDATE fs_colorways SET code = ?, name = ?, sort = ?, active = 1 WHERE id = ?', ccode, c.name, idx, match.id);
        keep.add(match.id);
      } else {
        const cid = uuidv7();
        ctx.db.run('INSERT INTO fs_colorways(id, style_id, code, name, sort, active) VALUES (?,?,?,?,?,1)', cid, id, ccode, c.name, idx);
        keep.add(cid);
      }
    });
    for (const e of existing) if (!keep.has(e.id)) ctx.db.run('UPDATE fs_colorways SET active = 0 WHERE id = ?', e.id);
    syncVariants(ctx, actor, id);
    ctx.audit(actor, 'style.save', 'style', id, { code, name: input.name });
    return id;
  });
}

function syncVariants(ctx: AppContext, actor: Actor, styleId: string): void {
  const s = styleRow(ctx, styleId);
  const sizes = JSON.parse(s.sizes_json) as string[];
  const unitId = findOrCreateUnit(ctx, actor, 'Cái');
  const colorways = ctx.db.all<Row>('SELECT * FROM fs_colorways WHERE style_id = ? ORDER BY sort', styleId);
  const variants = ctx.db.all<Row>('SELECT fv.*, p.sku, p.active FROM fs_variants fv JOIN products p ON p.id = fv.product_id WHERE fv.style_id = ?', styleId);
  for (const cw of colorways) {
    sizes.forEach((size, si) => {
      const v = variants.find((x) => x.colorway_id === cw.id && x.size === size);
      const want = !!cw.active;
      const name = `${s.name} - ${cw.name} - ${size}`;
      if (v) {
        ctx.db.run('UPDATE products SET name = ?, category_id = ?, active = ?, updated_at = ? WHERE id = ?', name, s.category_id, want, ctx.now(), v.product_id);
        ctx.db.run(
          'UPDATE product_units SET retail_price_minor = ? WHERE is_base = 1 AND variant_id IN (SELECT id FROM product_variants WHERE product_id = ?)',
          s.retail_price_minor,
          v.product_id,
        );
        ctx.db.run('UPDATE fs_variants SET sort = ? WHERE product_id = ?', cw.sort * 100 + si, v.product_id);
        // làm mới ô tìm kiếm theo tên mới
        const text = normalizeSearch(`${name} ${v.sku}`);
        ctx.db.run('UPDATE products SET search_text = ? WHERE id = ?', text, v.product_id);
        ctx.db.run('DELETE FROM products_fts WHERE product_id = ?', v.product_id);
        ctx.db.run('INSERT INTO products_fts(search_text, product_id) VALUES (?, ?)', text, v.product_id);
      } else if (want) {
        const sku = variantSku(s.code, cw.code, size);
        const pid = saveProduct(ctx, actor, null, {
          sku,
          name,
          categoryId: s.category_id,
          trackInventory: true,
          active: true,
          units: [{ unitId, factor: 1, isBase: true, retailPriceMinor: s.retail_price_minor, wholesalePriceMinor: null, barcodes: [sku], active: true }],
        });
        ctx.db.run("UPDATE products SET kind = 'finished' WHERE id = ?", pid);
        ctx.db.run('INSERT INTO fs_variants(product_id, style_id, colorway_id, size, sort) VALUES (?,?,?,?,?)', pid, styleId, cw.id, size, cw.sort * 100 + si);
      }
    });
  }
  // size đã bỏ khỏi mẫu
  for (const v of variants) if (!sizes.includes(v.size)) ctx.db.run('UPDATE products SET active = 0 WHERE id = ?', v.product_id);
}

/** Danh sách mã kho (biến thể) của mẫu kèm tồn và giá vốn. */
export function styleVariants(ctx: AppContext, styleId: string) {
  const wh = defaultWarehouseId(ctx);
  return ctx.db
    .all<Row>(
      `SELECT fv.product_id, fv.colorway_id, fv.size, p.sku, p.name, p.active, v.id AS variant_id, v.avg_cost_minor, pu.retail_price_minor,
         COALESCE(b.qty_on_hand_milli, 0) AS qty_milli, cw.name AS colorway_name, cw.code AS colorway_code
       FROM fs_variants fv JOIN products p ON p.id = fv.product_id JOIN product_variants v ON v.product_id = p.id
       JOIN product_units pu ON pu.variant_id = v.id AND pu.is_base = 1
       JOIN fs_colorways cw ON cw.id = fv.colorway_id
       LEFT JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ?
       WHERE fv.style_id = ? ORDER BY fv.sort`,
      wh,
      styleId,
    )
    .map((r) => ({
      productId: r.product_id,
      variantId: r.variant_id,
      colorwayId: r.colorway_id,
      colorwayName: r.colorway_name,
      colorwayCode: r.colorway_code,
      size: r.size,
      sku: r.sku,
      name: r.name,
      active: !!r.active,
      avgCostMinor: r.avg_cost_minor,
      retailPriceMinor: r.retail_price_minor,
      qtyOnHand: Math.round(r.qty_milli / 1000),
    }));
}

export function getStyle(ctx: AppContext, id: string) {
  const s = styleRow(ctx, id);
  const colorways = ctx.db.all<Row>('SELECT id, code, name, active FROM fs_colorways WHERE style_id = ? ORDER BY sort', id);
  const steps = ctx.db.all<Row>(
    'SELECT st.step, st.status, st.note, st.updated_at, u.full_name FROM fs_style_steps st LEFT JOIN users u ON u.id = st.updated_by WHERE st.style_id = ? ORDER BY st.step',
    id,
  );
  const versions = ctx.db.all<Row>(
    'SELECT tv.id, tv.version, tv.note, tv.created_at, u.full_name FROM fs_tech_versions tv JOIN users u ON u.id = tv.created_by WHERE tv.style_id = ? ORDER BY tv.created_at DESC',
    id,
  );
  const files = ctx.db.all<Row>(
    'SELECT id, version_id, file_name, mime, size_bytes, created_at FROM fs_attachments WHERE style_id = ? ORDER BY created_at DESC',
    id,
  );
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    categoryId: s.category_id,
    collection: s.collection,
    sizes: JSON.parse(s.sizes_json) as string[],
    retailPriceMinor: s.retail_price_minor,
    rndCostMinor: s.rnd_cost_minor,
    rndAmortizedMinor: s.rnd_amortized_minor,
    plannedQty: s.planned_qty,
    status: s.status,
    note: s.note,
    colorways: colorways.map((c) => ({ id: c.id, code: c.code, name: c.name, active: !!c.active })),
    steps: steps.map((st) => ({ step: st.step, name: STYLE_STEPS[st.step - 1], status: st.status, note: st.note, updatedAt: st.updated_at, updatedBy: st.full_name })),
    versions: versions.map((v) => ({ id: v.id, version: v.version, note: v.note, createdAt: v.created_at, createdBy: v.full_name })),
    files: files.map((f) => ({ id: f.id, versionId: f.version_id, fileName: f.file_name, mime: f.mime, sizeBytes: f.size_bytes, createdAt: f.created_at })),
    variants: styleVariants(ctx, id),
    pom: getPom(ctx, id),
    bom: getBom(ctx, id),
    estimate: estimateStyle(ctx, id),
  };
}

export function setStyleStep(ctx: AppContext, actor: Actor, styleId: string, step: number, input: z.infer<typeof StyleStepInput>): void {
  styleRow(ctx, styleId);
  if (!(step >= 1 && step <= STYLE_STEPS.length)) throw badRequest('Bước không hợp lệ');
  ctx.db.tx(() => {
    ctx.db.run(
      `INSERT INTO fs_style_steps(style_id, step, status, note, updated_by, updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(style_id, step) DO UPDATE SET status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      styleId,
      step,
      input.status,
      input.note ?? null,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'style.step', 'style', styleId, { step, ...input });
  });
}

// ---------------- Tech pack: phiên bản + file đính kèm (lưu trong CSDL để sao lưu đi kèm)
export function addTechVersion(ctx: AppContext, actor: Actor, styleId: string, input: z.infer<typeof TechVersionInput>): string {
  styleRow(ctx, styleId);
  return ctx.db.tx(() => {
    const vid = uuidv7();
    ctx.db.run('INSERT INTO fs_tech_versions(id, style_id, version, note, created_by, created_at) VALUES (?,?,?,?,?,?)', vid, styleId, input.version, input.note ?? null, actor.userId, ctx.now());
    ctx.audit(actor, 'style.tech_version', 'style', styleId, input);
    return vid;
  });
}

const ALLOWED_EXT = /\.(pdf|png|jpe?g|webp|gif|svg|ai|psd|dxf|zip|xlsx?|csv|docx?|txt|zprj|zpac|obj)$/i;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function addAttachment(ctx: AppContext, actor: Actor, styleId: string, input: z.infer<typeof AttachmentInput>, buf: Buffer): string {
  styleRow(ctx, styleId);
  const fileName = input.fileName.replace(/[\\/:*?"<>|]+/g, '_');
  if (!ALLOWED_EXT.test(fileName)) throw badRequest('Loại file không được hỗ trợ');
  if (!buf.length) throw badRequest('File rỗng');
  if (buf.length > MAX_ATTACHMENT_BYTES) throw badRequest('File quá lớn (tối đa 10 MB)');
  if (input.versionId && !ctx.db.get('SELECT 1 FROM fs_tech_versions WHERE id = ? AND style_id = ?', input.versionId, styleId)) throw badRequest('Phiên bản không tồn tại');
  return ctx.db.tx(() => {
    const aid = uuidv7();
    ctx.db.run(
      'INSERT INTO fs_attachments(id, store_id, style_id, version_id, file_name, mime, size_bytes, sha256, content, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      aid,
      ctx.storeId(),
      styleId,
      input.versionId ?? null,
      fileName,
      input.mime,
      buf.length,
      crypto.createHash('sha256').update(buf).digest('hex'),
      buf,
      actor.userId,
      ctx.now(),
    );
    ctx.audit(actor, 'style.attachment.add', 'style', styleId, { fileName, size: buf.length });
    return aid;
  });
}

export function getAttachment(ctx: AppContext, id: string): { fileName: string; mime: string; content: Buffer } {
  const r = ctx.db.get<Row>('SELECT file_name, mime, content FROM fs_attachments WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!r) throw notFound('File');
  return { fileName: r.file_name, mime: r.mime, content: Buffer.from(r.content as Uint8Array) };
}

export function deleteAttachment(ctx: AppContext, actor: Actor, id: string): void {
  ctx.db.tx(() => {
    const r = ctx.db.get<Row>('SELECT style_id, file_name FROM fs_attachments WHERE id = ? AND store_id = ?', id, ctx.storeId());
    if (!r) throw notFound('File');
    ctx.db.run('DELETE FROM fs_attachments WHERE id = ?', id);
    ctx.audit(actor, 'style.attachment.delete', 'style', r.style_id, { fileName: r.file_name });
  });
}

// ---------------- Bảng thông số size (POM)
export function getPom(ctx: AppContext, styleId: string) {
  const pts = ctx.db.all<Row>('SELECT * FROM fs_pom_points WHERE style_id = ? ORDER BY sort', styleId);
  const vals = pts.length
    ? ctx.db.all<Row>(`SELECT * FROM fs_pom_values WHERE point_id IN (${pts.map(() => '?').join(',')})`, ...pts.map((p) => p.id as string))
    : [];
  return pts.map((p) => ({
    id: p.id as string,
    code: p.code as string,
    name: p.name as string,
    tolCm: p.tol_cm as number,
    isKey: !!p.is_key,
    method: p.method as string | null,
    values: Object.fromEntries(vals.filter((v) => v.point_id === p.id).map((v) => [v.size, v.value_cm as number])) as Record<string, number>,
  }));
}

/** Ghi lại toàn bộ bảng POM. Điểm đo đã có số đo QC thì giữ id (khớp theo mã điểm đo). */
export function savePom(ctx: AppContext, actor: Actor, styleId: string, input: PomInput): void {
  styleRow(ctx, styleId);
  const codes = input.points.map((p) => p.code.toUpperCase());
  if (new Set(codes).size !== codes.length) throw badRequest('Mã điểm đo bị trùng');
  ctx.db.tx(() => {
    const existing = ctx.db.all<Row>('SELECT id, code FROM fs_pom_points WHERE style_id = ?', styleId);
    const keep = new Set<string>();
    input.points.forEach((p, idx) => {
      const pcode = p.code.toUpperCase();
      let pid = existing.find((e) => e.code === pcode)?.id as string | undefined;
      if (pid) {
        ctx.db.run('UPDATE fs_pom_points SET name = ?, tol_cm = ?, is_key = ?, method = ?, sort = ? WHERE id = ?', p.name, p.tolCm, p.isKey, p.method ?? null, idx, pid);
      } else {
        pid = uuidv7();
        ctx.db.run('INSERT INTO fs_pom_points(id, style_id, code, name, tol_cm, is_key, method, sort) VALUES (?,?,?,?,?,?,?,?)', pid, styleId, pcode, p.name, p.tolCm, p.isKey, p.method ?? null, idx);
      }
      keep.add(pid);
      ctx.db.run('DELETE FROM fs_pom_values WHERE point_id = ?', pid);
      for (const [size, v] of Object.entries(p.values)) {
        if (v === null || v === undefined) continue;
        ctx.db.run('INSERT INTO fs_pom_values(point_id, size, value_cm) VALUES (?,?,?)', pid, size.toUpperCase(), v);
      }
    });
    for (const e of existing) {
      if (keep.has(e.id)) continue;
      if (ctx.db.get('SELECT 1 FROM fs_qc_measures WHERE point_id = ?', e.id)) throw badRequest(`Điểm đo ${e.code} đã có số đo QC, không xóa được`);
      ctx.db.run('DELETE FROM fs_pom_values WHERE point_id = ?', e.id);
      ctx.db.run('DELETE FROM fs_pom_points WHERE id = ?', e.id);
    }
    ctx.audit(actor, 'style.pom', 'style', styleId, { points: codes.length });
  });
}

// ---------------- Định mức (BOM có số lượng)
export function getBom(ctx: AppContext, styleId: string) {
  return ctx.db
    .all<Row>(
      `SELECT l.*, p.name AS material_name, p.sku AS material_sku, u.name AS unit_name, v.avg_cost_minor AS material_avg, cw.name AS colorway_name
       FROM fs_bom_lines l LEFT JOIN products p ON p.id = l.material_product_id
       LEFT JOIN product_variants v ON v.product_id = p.id LEFT JOIN units u ON u.id = v.base_unit_id
       LEFT JOIN fs_colorways cw ON cw.id = l.colorway_id WHERE l.style_id = ? ORDER BY l.sort`,
      styleId,
    )
    .map((l) => ({
      id: l.id as string,
      colorwayId: l.colorway_id as string | null,
      colorwayName: l.colorway_name as string | null,
      lineType: l.line_type as 'material' | 'cost',
      materialId: l.material_product_id as string | null,
      materialName: l.material_name as string | null,
      materialSku: l.material_sku as string | null,
      unitName: l.unit_name as string | null,
      name: l.name as string | null,
      qtyMilli: l.qty_milli as number,
      wasteBp: l.waste_bp as number,
      unitCostMinor: l.unit_cost_minor as number | null,
      materialAvgCostMinor: l.material_avg as number | null,
      note: l.note as string | null,
    }));
}

export function saveBom(ctx: AppContext, actor: Actor, styleId: string, input: BomInput): void {
  styleRow(ctx, styleId);
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM fs_bom_lines WHERE style_id = ?', styleId);
    input.lines.forEach((l, idx) => {
      if (l.colorwayId && !ctx.db.get('SELECT 1 FROM fs_colorways WHERE id = ? AND style_id = ?', l.colorwayId, styleId)) throw badRequest('Phối màu không thuộc mẫu này');
      if (l.lineType === 'material') {
        if (!l.materialId) throw badRequest('Dòng vật tư phải chọn vật tư');
        if (!ctx.db.get("SELECT 1 FROM products WHERE id = ? AND store_id = ? AND kind = 'material'", l.materialId, ctx.storeId())) throw badRequest('Vật tư không tồn tại');
        if (l.qtyMilli <= 0) throw badRequest('Lượng vật tư / SP phải lớn hơn 0');
      } else if (!l.name) throw badRequest('Dòng chi phí phải có tên');
      ctx.db.run(
        'INSERT INTO fs_bom_lines(id, style_id, colorway_id, line_type, material_product_id, name, qty_milli, waste_bp, unit_cost_minor, note, sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        uuidv7(),
        styleId,
        l.colorwayId ?? null,
        l.lineType,
        l.lineType === 'material' ? l.materialId : null,
        l.name ?? null,
        l.lineType === 'material' ? l.qtyMilli : 0,
        l.lineType === 'material' ? l.wasteBp : 0,
        l.lineType === 'cost' ? (l.unitCostMinor ?? 0) : (l.unitCostMinor ?? null),
        l.note ?? null,
        idx,
      );
    });
    ctx.audit(actor, 'style.bom', 'style', styleId, { lines: input.lines.length });
  });
}

/** Định mức áp dụng cho một phối màu: dòng chung (không chọn màu) + dòng riêng màu đó. */
export function bomFor(ctx: AppContext, styleId: string, colorwayId: string) {
  return getBom(ctx, styleId).filter((l) => !l.colorwayId || l.colorwayId === colorwayId);
}

/** Giá vốn dự toán 1 SP cho từng phối màu theo định mức (đơn giá vật tư trống = giá vốn bình quân hiện tại). */
export function estimateStyle(ctx: AppContext, styleId: string) {
  const s = styleRow(ctx, styleId);
  const st = fashionSettings(ctx);
  const cws = ctx.db.all<Row>('SELECT id, code, name FROM fs_colorways WHERE style_id = ? AND active = 1 ORDER BY sort', styleId);
  return cws.map((cw) => {
    const lines = bomFor(ctx, styleId, cw.id);
    const b = bomUnitCost(
      lines.map((l) => ({ lineType: l.lineType, qtyMilli: l.qtyMilli, wasteBp: l.wasteBp, unitCostMinor: l.unitCostMinor ?? l.materialAvgCostMinor ?? 0 })),
      { rndCostMinor: s.rnd_cost_minor, plannedQty: s.planned_qty, vatBp: st.inputVatBp, vatInCost: st.vatInCost },
    );
    return { colorwayId: cw.id as string, colorwayCode: cw.code as string, colorwayName: cw.name as string, ...b };
  });
}

// ---------------- Vật tư / phụ liệu
export function listMaterials(ctx: AppContext, opts: { q?: string; includeInactive?: boolean } = {}) {
  const wh = defaultWarehouseId(ctx);
  const q = normalizeSearch(opts.q ?? '');
  return ctx.db
    .all<Row>(
      `SELECT p.id, p.sku, p.name, p.active, p.moq_milli, v.id AS variant_id, v.avg_cost_minor, u.id AS unit_id, u.name AS unit_name, u.allow_decimal,
         pu.id AS product_unit_id, COALESCE(b.qty_on_hand_milli, 0) AS qty_milli,
         (SELECT COUNT(DISTINCT style_id) FROM fs_bom_lines WHERE material_product_id = p.id) AS used_in
       FROM products p JOIN product_variants v ON v.product_id = p.id JOIN units u ON u.id = v.base_unit_id
       JOIN product_units pu ON pu.variant_id = v.id AND pu.is_base = 1
       LEFT JOIN stock_balances b ON b.variant_id = v.id AND b.warehouse_id = ?
       WHERE p.store_id = ? AND p.kind = 'material' ${opts.includeInactive ? '' : 'AND p.active = 1'} ORDER BY p.name`,
      wh,
      ctx.storeId(),
    )
    .filter((r) => !q || normalizeSearch(`${r.sku} ${r.name}`).includes(q))
    .map((r) => ({
      id: r.id as string,
      sku: r.sku as string,
      name: r.name as string,
      active: !!r.active,
      variantId: r.variant_id as string,
      productUnitId: r.product_unit_id as string,
      unitId: r.unit_id as string,
      unitName: r.unit_name as string,
      allowDecimal: !!r.allow_decimal,
      moqMilli: r.moq_milli as number | null,
      avgCostMinor: r.avg_cost_minor as number,
      qtyMilli: r.qty_milli as number,
      valueMinor: Math.round(((r.qty_milli as number) * (r.avg_cost_minor as number)) / 1000),
      usedIn: r.used_in as number,
    }));
}

export function saveMaterial(ctx: AppContext, actor: Actor, id: string | null, input: z.infer<typeof MaterialInput>): string {
  return ctx.db.tx(() => {
    if (id && !ctx.db.get("SELECT 1 FROM products WHERE id = ? AND store_id = ? AND kind = 'material'", id, ctx.storeId())) throw notFound('Vật tư');
    const existingUnit = id
      ? ctx.db.get<Row>('SELECT pu.id FROM product_units pu JOIN product_variants v ON v.id = pu.variant_id WHERE v.product_id = ? AND pu.is_base = 1', id)
      : null;
    const curSku = id ? (ctx.db.get<Row>('SELECT sku FROM products WHERE id = ?', id)?.sku as string | undefined) : undefined;
    const pid = saveProduct(ctx, actor, id, {
      sku: input.sku?.trim() || curSku || null,
      name: input.name,
      categoryId: null,
      trackInventory: true,
      active: input.active,
      units: [{ id: existingUnit?.id, unitId: input.unitId, factor: 1, isBase: true, retailPriceMinor: 0, wholesalePriceMinor: null, barcodes: [], active: true }],
    });
    ctx.db.run("UPDATE products SET kind = 'material', moq_milli = ? WHERE id = ?", input.moqMilli ?? null, pid);
    return pid;
  });
}
