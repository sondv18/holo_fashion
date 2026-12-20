// SPDX-License-Identifier: GPL-3.0-or-later
// Nhập dữ liệu từ file Excel "sổ vận hành" kiểu thương hiệu thời trang nhỏ hay dùng:
//  - bảng tồn kho theo SKU × size (Mã tồn kho, SKU, Sản phẩm, Phối màu, Size, Nhập kho đầu kỳ)  → mẫu, phối màu, mã kho, tồn đầu kỳ
//  - bảng định mức / giá vốn theo SKU (Định mức vải, Đơn giá vải, Hao hụt, các cột chi phí VNĐ)   → định mức
//  - bảng phụ liệu đặt theo MOQ (Tên phụ liệu, MOQ, Đơn giá)                                        → vật tư
//  - bảng giá bán (SKU, Giá bán lẻ)                                                                → giá bán của mẫu
//  - sổ đơn hàng (Mã đơn, Ngày, Loại đơn, Khách & SĐT, Kênh, SKU, Size, SL, Phí ship, Thanh toán, Trạng thái) → đơn nhiều dòng
// Nhận diện bảng theo dòng tiêu đề (không phụ thuộc tên sheet, vị trí cột). Xem trước = chạy thật trong giao dịch rồi hoàn tác.
import ExcelJS from 'exceljs';
import { normalizeSearch, variantSku, withWaste, zonedDateToEpoch, type Channel, type OrderType, type PaymentStatus, type OrderStatus } from '@fashion/shared';
import type { Row } from '../../db/database.ts';
import type { Actor, AppContext } from '../../core/context.ts';
import { AppError, badRequest } from '../../core/errors.ts';
import { findOrCreateUnit } from '../catalog.ts';
import { confirmReceipt, saveReceipt } from '../inventory.ts';
import { defaultWarehouseId } from '../stock.ts';
import { estimateStyle, fashionSettings, saveBom, saveMaterial, saveStyle, getBom } from './styles.ts';
import { changeStatus, createOrder } from './orders.ts';

type Cell = string | number | Date | null;
type Section = 'stock' | 'bom' | 'material' | 'price' | 'order';

interface SheetRow {
  sheet: string;
  row: number;
  get: (key: string) => Cell;
}

export interface ImportSummary {
  sections: Record<Section, number>;
  styles: number;
  variants: number;
  materials: number;
  bomStyles: number;
  openingQty: number;
  orders: number;
  errors: { sheet: string; row: number; message: string }[];
}

const N = (s: unknown) => normalizeSearch(String(s ?? ''));

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue((v as { result: ExcelJS.CellValue }).result);
    if ('richText' in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join('');
    if ('text' in v) return String((v as { text: unknown }).text);
    if ('error' in v) return null;
  }
  return null;
}

/** Ánh xạ cột → khóa chuẩn theo từ khóa trong tiêu đề (đã bỏ dấu, chữ thường). Thứ tự quan trọng: khớp đầu tiên thắng. */
const COLUMN_RULES: { key: string; test: (h: string) => boolean }[] = [
  { key: 'stockCode', test: (h) => h.startsWith('ma ton kho') },
  { key: 'orderNo', test: (h) => h.startsWith('ma don') },
  { key: 'sku', test: (h) => h === 'sku' || h.startsWith('ma hang') || h === 'ma sp' },
  { key: 'product', test: (h) => h.startsWith('san pham') || h.startsWith('ten sp') || h.startsWith('ten san pham') },
  { key: 'color', test: (h) => h.startsWith('phoi mau') || h === 'mau' },
  { key: 'size', test: (h) => h === 'size' || h === 'co' },
  { key: 'opening', test: (h) => h.includes('dau ky') || h.startsWith('ton dau') },
  { key: 'moqPlan', test: (h) => h.startsWith('moq du kien') },
  { key: 'fabricQty', test: (h) => h.startsWith('dinh muc vai') },
  { key: 'fabricPrice', test: (h) => h.startsWith('don gia vai') },
  { key: 'waste', test: (h) => h.startsWith('hao hut') },
  { key: 'materialName', test: (h) => h.includes('ten phu lieu') || h.startsWith('ten vat tu') },
  { key: 'moq', test: (h) => h.startsWith('moq dat') || h === 'moq' },
  { key: 'unitPrice', test: (h) => h.startsWith('don gia') },
  { key: 'retail', test: (h) => h.startsWith('gia ban le') || h === 'gia ban' || h.includes('rrp') },
  { key: 'cost', test: (h) => h === 'gia von' },
  { key: 'date', test: (h) => h.startsWith('ngay') },
  { key: 'orderType', test: (h) => h.startsWith('loai don') },
  { key: 'customer', test: (h) => h.startsWith('ten khach') || h.startsWith('khach hang') },
  { key: 'channel', test: (h) => h.startsWith('kenh') },
  { key: 'qty', test: (h) => h === 'sl' || h === 'so luong' },
  { key: 'shipFee', test: (h) => h.startsWith('phi ship') },
  { key: 'payment', test: (h) => h.startsWith('thanh toan') },
  { key: 'status', test: (h) => h.startsWith('trang thai') },
  { key: 'note', test: (h) => h.startsWith('ghi chu') },
];

/** Cột chi phí / SP trong bảng định mức: tiêu đề có "VNĐ", không phải cột tổng / thuế / khấu hao / tiền vải. */
function costColumn(h: string): boolean {
  if (!h.includes('vnd')) return false;
  return !['tong', 'vat', 'khau hao', 'tien vai', 'don gia', 'gia von', 'gia ban'].some((x) => h.includes(x));
}

function detectSection(keys: Set<string>): Section | null {
  if (keys.has('orderNo') && keys.has('sku') && keys.has('size')) return 'order';
  if (keys.has('sku') && keys.has('size') && keys.has('opening')) return 'stock';
  if (keys.has('sku') && keys.has('fabricQty')) return 'bom';
  if (keys.has('materialName') && keys.has('unitPrice')) return 'material';
  if (keys.has('sku') && keys.has('retail')) return 'price';
  return null;
}

async function readSections(buf: Buffer): Promise<Record<Section, SheetRow[]> & { costHeaders: Map<string, string[]> }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw badRequest('Không đọc được file Excel (.xlsx)');
  }
  const out = { stock: [], bom: [], material: [], price: [], order: [], costHeaders: new Map<string, string[]>() } as Record<Section, SheetRow[]> & { costHeaders: Map<string, string[]> };
  wb.eachSheet((ws) => {
    let section: Section | null = null;
    let colMap = new Map<string, number>();
    let costs: { col: number; name: string }[] = [];
    let lastRow = 0;
    ws.eachRow({ includeEmpty: false }, (row, rowNo) => {
      // Dòng trống ngắt bảng
      if (rowNo - lastRow > 1) section = null;
      lastRow = rowNo;
      const vals: Cell[] = [];
      row.eachCell({ includeEmpty: true }, (c, col) => (vals[col] = cellValue(c.value)));
      const heads = vals.map((v) => (typeof v === 'string' ? N(v) : ''));
      const map = new Map<string, number>();
      heads.forEach((h, col) => {
        if (!h) return;
        const rule = COLUMN_RULES.find((r) => r.test(h));
        if (rule && !map.has(rule.key)) map.set(rule.key, col);
      });
      const sec = map.size >= 2 ? detectSection(new Set(map.keys())) : null;
      if (sec) {
        section = sec;
        colMap = map;
        costs = sec === 'bom' ? heads.map((h, col) => ({ col, h })).filter((x) => x.h && costColumn(x.h) && ![...map.values()].includes(x.col)).map((x) => ({ col: x.col, name: String(vals[x.col]).split('(')[0]!.replace(/[:\s]+$/, '').trim() })) : [];
        return;
      }
      if (!section) return;
      const first = vals.find((v) => v !== null && v !== undefined && String(v).trim() !== '');
      if (first === undefined) return;
      const keyCol = colMap.get(section === 'material' ? 'materialName' : 'sku')!;
      const key = vals[keyCol];
      if (key === null || key === undefined || String(key).trim() === '') return;
      if (/^(tong|phan [a-z]\b)/.test(N(vals[1] ?? key)) || /^tong/.test(N(key))) {
        section = null;
        return;
      }
      const cm = colMap;
      const cs = costs;
      const sr: SheetRow = {
        sheet: ws.name,
        row: rowNo,
        get: (k) => {
          if (k.startsWith('cost:')) {
            const c = cs.find((x) => x.name === k.slice(5));
            return c ? (vals[c.col] ?? null) : null;
          }
          const col = cm.get(k);
          return col === undefined ? null : (vals[col] ?? null);
        },
      };
      if (section === 'bom') out.costHeaders.set(`${ws.name}:${rowNo}`, cs.map((c) => c.name));
      out[section].push(sr);
    });
  });
  return out;
}

const str = (v: Cell) => (v === null ? '' : v instanceof Date ? v.toISOString() : String(v).trim());
function num(v: Cell): number | null {
  if (v === null || v === '') return null;
  if (typeof v === 'number') return v;
  const s = String(v).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/** Tỷ lệ: 0.06 hoặc 6 hoặc "6%" → basis points. */
function pctBp(v: Cell): number {
  if (v === null || v === '') return 0;
  if (typeof v === 'number') return Math.round((v <= 1 ? v * 100 : v) * 100);
  const n = num(String(v).replace('%', ''));
  return n === null ? 0 : Math.round((n <= 1 && !String(v).includes('%') ? n * 100 : n) * 100);
}
function codeOf(s: string): string {
  const c = N(s).toUpperCase().replace(/[^A-Z0-9]+/g, '');
  return c.slice(0, 3) || 'MAU';
}
function commonPrefix(skus: string[]): string {
  const parts = skus.map((s) => s.split('-'));
  const out: string[] = [];
  for (let i = 0; i < parts[0]!.length; i++) {
    const p = parts[0]![i];
    if (parts.every((x) => x[i] === p) && parts.every((x) => x.length > i + 1)) out.push(p!);
    else break;
  }
  return out.join('-');
}

export function mapOrderType(s: string): OrderType {
  const n = N(s);
  if (/seed|tang|gift|kol/.test(n)) return 'gift';
  if (/doi/.test(n)) return 'exchange';
  if (/pre|founding|dat truoc/.test(n)) return 'preorder';
  return 'normal';
}
export function mapChannel(s: string): Channel {
  const n = N(s);
  if (n.includes('insta')) return 'instagram';
  if (n.includes('face') || n === 'fb') return 'facebook';
  if (n.includes('zalo')) return 'zalo';
  if (n.includes('shopee')) return 'shopee';
  if (n.includes('tiktok')) return 'tiktok';
  if (n.includes('web')) return 'website';
  if (n.includes('truc tiep') || n.includes('cua hang')) return 'direct';
  return 'other';
}
export function mapPayment(s: string): PaymentStatus {
  const n = N(s);
  if (n.includes('cod')) return 'cod';
  if (n.includes('coc')) return 'deposit';
  if (n.includes('du') || n === 'da thanh toan' || n.includes('paid')) return 'paid';
  return 'unpaid';
}
export function mapStatus(s: string): OrderStatus {
  const n = N(s);
  if (n.includes('huy') || n.includes('hoan')) return 'cancelled';
  if (n.includes('thanh cong') || n.includes('hoan tat')) return 'done';
  if (n.includes('dang giao')) return 'shipping';
  if (n.includes('chot')) return 'confirmed';
  return 'new';
}
function splitCustomer(s: string): { name: string; phone: string | null } {
  const m = s.match(/(\+?\d[\d .]{7,}\d)/);
  const phone = m ? m[1]!.replace(/[ .]/g, '') : null;
  const name = (m ? s.replace(m[1]!, '') : s).replace(/[—–-]+\s*$/, '').replace(/^\s*[—–-]+/, '').replace(/\s[—–-]\s*$/, '').trim();
  return { name: name || 'Khách lẻ', phone };
}
/**
 * Ngày giờ trong file Excel → epoch. Ô ngày của Excel không có múi giờ: ExcelJS trả Date mà các thành phần UTC chính là
 * giờ ghi trong file, nên phải hiểu theo múi giờ cửa hàng (không dùng thẳng getTime(), sẽ lệch 7 tiếng ở VN).
 * Chuỗi chỉ có ngày → 10:00 sáng giờ cửa hàng.
 */
export function sheetTimeToEpoch(v: Cell, timeZone: string): number | undefined {
  let wall: number | undefined;
  if (v instanceof Date) wall = v.getTime();
  else if (typeof v === 'number' && v > 20000 && v < 80000) wall = Math.round((v - 25569) * 86_400_000);
  if (wall !== undefined) {
    if (!Number.isFinite(wall)) return undefined;
    const dayStart = Math.floor(wall / 86_400_000) * 86_400_000;
    return zonedDateToEpoch(new Date(dayStart).toISOString().slice(0, 10), timeZone) + (wall - dayStart);
  }
  const s = str(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return undefined;
  const [y, mo, d] = s.includes('/') ? [Number(m[3]), Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2]), Number(m[3])];
  return zonedDateToEpoch(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, timeZone) + 10 * 3_600_000;
}

class Rollback extends Error {}

export async function importFashion(ctx: AppContext, actor: Actor, buf: Buffer, opts: { commit: boolean; dropId?: string | null }): Promise<ImportSummary> {
  const sec = await readSections(buf);
  const sum: ImportSummary = {
    sections: { stock: sec.stock.length, bom: sec.bom.length, material: sec.material.length, price: sec.price.length, order: sec.order.length },
    styles: 0,
    variants: 0,
    materials: 0,
    bomStyles: 0,
    openingQty: 0,
    orders: 0,
    errors: [],
  };
  if (!Object.values(sum.sections).some((n) => n > 0)) throw badRequest('Không tìm thấy bảng nào nhận diện được (cần dòng tiêu đề có các cột như SKU, Size, Nhập kho đầu kỳ / Định mức vải / Mã đơn)');
  if (opts.dropId && !ctx.db.get('SELECT 1 FROM fs_drops WHERE id = ? AND store_id = ?', opts.dropId, ctx.storeId())) throw badRequest('Drop không tồn tại');
  const err = (r: SheetRow, e: unknown) => sum.errors.push({ sheet: r.sheet, row: r.row, message: e instanceof Error ? e.message : String(e) });
  const st = fashionSettings(ctx);
  try {
    ctx.db.tx(() => {
      // ---- 1. Gom mẫu: Sản phẩm → các SKU (mỗi SKU một phối màu) → size
      interface Cw {
        sku: string;
        color: string;
        sizes: string[];
      }
      const styles = new Map<string, { name: string; cws: Map<string, Cw> }>();
      const addCw = (product: string, sku: string, color: string, size?: string) => {
        if (!product || !sku) return;
        const s = styles.get(product) ?? { name: product, cws: new Map() };
        styles.set(product, s);
        const cw = s.cws.get(sku) ?? { sku, color: color || sku, sizes: [] };
        if (color && cw.color === sku) cw.color = color;
        if (size && !cw.sizes.includes(size)) cw.sizes.push(size);
        s.cws.set(sku, cw);
      };
      for (const r of sec.stock) addCw(str(r.get('product')), str(r.get('sku')).toUpperCase(), str(r.get('color')), str(r.get('size')).toUpperCase());
      for (const r of sec.bom) addCw(str(r.get('product')), str(r.get('sku')).toUpperCase(), str(r.get('color')));
      const priceBySku = new Map<string, number>();
      for (const r of sec.price) {
        const p = num(r.get('retail'));
        if (p !== null && p > 0) priceBySku.set(str(r.get('sku')).toUpperCase(), Math.round(p));
      }
      const plannedBySku = new Map<string, number>();
      for (const r of sec.bom) {
        const q = num(r.get('moqPlan'));
        if (q) plannedBySku.set(str(r.get('sku')).toUpperCase(), Math.round(q));
      }
      /** SKU cấp phối màu → {styleId, colorwayCode} */
      const skuMap = new Map<string, { styleId: string; colorCode: string; styleCode: string }>();
      for (const s of styles.values()) {
        const skus = [...s.cws.keys()];
        const prefix = skus.length > 1 ? commonPrefix(skus) : '';
        const styleCode = (prefix || skus[0]!).toUpperCase();
        const usedCodes = new Set<string>();
        const cws = [...s.cws.values()].map((cw) => {
          let code = prefix ? cw.sku.slice(prefix.length + 1) : codeOf(cw.color);
          if (!code) code = codeOf(cw.color);
          while (usedCodes.has(code)) code += 'X';
          usedCodes.add(code);
          return { ...cw, code };
        });
        const sizes = [...new Set(cws.flatMap((c) => c.sizes))];
        const existing = ctx.db.get<Row>('SELECT id FROM fs_styles WHERE store_id = ? AND code = ?', ctx.storeId(), styleCode);
        const cur = existing ? ctx.db.get<Row>('SELECT * FROM fs_styles WHERE id = ?', existing.id)! : null;
        const curCws = existing ? ctx.db.all<Row>('SELECT id, code, name FROM fs_colorways WHERE style_id = ? AND active = 1 ORDER BY sort', existing.id) : [];
        const price = skus.map((k) => priceBySku.get(k)).find((p) => p !== undefined) ?? cur?.retail_price_minor ?? 0;
        const planned = skus.reduce((a, k) => a + (plannedBySku.get(k) ?? 0), 0);
        try {
          const mergedCws = [...curCws.map((c) => ({ id: c.id as string, code: c.code as string, name: c.name as string }))];
          for (const c of cws) if (!mergedCws.some((m) => m.code === c.code.toUpperCase())) mergedCws.push({ id: undefined as unknown as string, code: c.code, name: c.color });
          const curSizes = cur ? (JSON.parse(cur.sizes_json) as string[]) : [];
          const allSizes = [...new Set([...curSizes, ...(sizes.length ? sizes : curSizes.length ? [] : st.defaultSizes)])];
          const id = saveStyle(ctx, actor, existing?.id ?? null, {
            code: styleCode,
            name: s.name,
            categoryId: cur?.category_id ?? null,
            collection: cur?.collection ?? null,
            sizes: allSizes,
            retailPriceMinor: price,
            rndCostMinor: cur?.rnd_cost_minor ?? 0,
            plannedQty: planned || (cur?.planned_qty ?? 0),
            status: (cur?.status as 'dev' | 'active' | 'archived' | undefined) ?? 'active',
            note: cur?.note ?? null,
            colorways: mergedCws.map((m) => (m.id ? m : { code: m.code, name: m.name })),
          });
          if (!existing) sum.styles++;
          for (const c of cws) skuMap.set(c.sku, { styleId: id, colorCode: c.code.toUpperCase(), styleCode });
        } catch (e) {
          sum.errors.push({ sheet: '-', row: 0, message: `${s.name}: ${e instanceof Error ? e.message : String(e)}` });
        }
      }
      const productBy = (sku: string, size: string, stockCode?: string): string | null => {
        if (stockCode) {
          const p = ctx.db.get<Row>("SELECT id FROM products WHERE store_id = ? AND sku = ? COLLATE NOCASE AND kind <> 'material'", ctx.storeId(), stockCode);
          if (p) return p.id;
        }
        const m = skuMap.get(sku);
        if (m) {
          const p = ctx.db.get<Row>('SELECT id FROM products WHERE store_id = ? AND sku = ?', ctx.storeId(), variantSku(m.styleCode, m.colorCode, size));
          if (p) return p.id;
        }
        const direct = ctx.db.get<Row>("SELECT id FROM products WHERE store_id = ? AND sku = ? COLLATE NOCASE AND kind <> 'material'", ctx.storeId(), `${sku}-${size}`);
        if (direct) return direct.id;
        // SKU = mã mẫu + mã màu, hoặc mã mẫu có đúng một phối màu
        const cw = ctx.db.get<Row>(
          `SELECT cw.id FROM fs_colorways cw JOIN fs_styles s ON s.id = cw.style_id WHERE s.store_id = ? AND cw.active = 1
             AND (s.code || '-' || cw.code = ? OR (s.code = ? AND (SELECT COUNT(*) FROM fs_colorways x WHERE x.style_id = s.id AND x.active = 1) = 1))`,
          ctx.storeId(),
          sku,
          sku,
        );
        if (!cw) return null;
        return (ctx.db.get<Row>('SELECT product_id FROM fs_variants WHERE colorway_id = ? AND size = ?', cw.id, size)?.product_id as string | undefined) ?? null;
      };
      sum.variants = ctx.db.get<Row>('SELECT COUNT(*) AS n FROM fs_variants fv JOIN fs_styles s ON s.id = fv.style_id WHERE s.store_id = ?', ctx.storeId())!.n as number;

      // ---- 2. Vật tư / phụ liệu theo MOQ
      const cai = findOrCreateUnit(ctx, actor, 'Cái');
      for (const r of sec.material) {
        try {
          const name = str(r.get('materialName'));
          const moq = num(r.get('moq'));
          const exist = ctx.db.get<Row>("SELECT id FROM products WHERE store_id = ? AND kind = 'material' AND name = ? COLLATE NOCASE", ctx.storeId(), name);
          const unitId = exist ? (ctx.db.get<Row>('SELECT base_unit_id FROM product_variants WHERE product_id = ?', exist.id)!.base_unit_id as string) : cai;
          saveMaterial(ctx, actor, exist?.id ?? null, { name, unitId, moqMilli: moq ? Math.round(moq * 1000) : null, active: true });
          if (!exist) sum.materials++;
        } catch (e) {
          err(r, e);
        }
      }

      // ---- 3. Định mức: vải chính (vật tư) + cột chi phí / SP
      const met = findOrCreateUnit(ctx, actor, 'Mét');
      const bomByStyle = new Map<string, { colorCode: string; r: SheetRow }[]>();
      for (const r of sec.bom) {
        const m = skuMap.get(str(r.get('sku')).toUpperCase());
        if (!m) continue;
        bomByStyle.set(m.styleId, [...(bomByStyle.get(m.styleId) ?? []), { colorCode: m.colorCode, r }]);
      }
      for (const [styleId, rows] of bomByStyle) {
        try {
          const style = ctx.db.get<Row>('SELECT name FROM fs_styles WHERE id = ?', styleId)!;
          const cws = ctx.db.all<Row>('SELECT id, code FROM fs_colorways WHERE style_id = ?', styleId);
          const keep = getBom(ctx, styleId).filter((l) => l.lineType === 'material' && !N(l.materialName).startsWith('vai chinh'));
          const lines: Parameters<typeof saveBom>[3]['lines'] = keep.map((l) => ({ colorwayId: l.colorwayId, lineType: 'material', materialId: l.materialId, qtyMilli: l.qtyMilli, wasteBp: l.wasteBp, unitCostMinor: l.unitCostMinor, note: l.note }));
          for (const { colorCode, r } of rows) {
            const cwId = cws.find((c) => c.code === colorCode)?.id ?? null;
            const qty = num(r.get('fabricQty'));
            if (qty && qty > 0) {
              const fname = `Vải chính - ${style.name}`;
              const ex = ctx.db.get<Row>("SELECT id FROM products WHERE store_id = ? AND kind = 'material' AND name = ?", ctx.storeId(), fname);
              const mid = ex?.id ?? saveMaterial(ctx, actor, null, { name: fname, unitId: met, moqMilli: null, active: true });
              if (!ex) sum.materials++;
              const price = num(r.get('fabricPrice'));
              lines.push({ colorwayId: cwId, lineType: 'material', materialId: mid, qtyMilli: Math.round(qty * 1000), wasteBp: pctBp(r.get('waste')), unitCostMinor: price && price > 0 ? Math.round(price) : null, note: null });
            }
            for (const name of sec.costHeaders.get(`${r.sheet}:${r.row}`) ?? []) {
              const v = num(r.get(`cost:${name}`));
              if (v && v > 0) lines.push({ colorwayId: cwId, lineType: 'cost', materialId: null, name, qtyMilli: 0, wasteBp: 0, unitCostMinor: Math.round(v), note: null });
            }
          }
          saveBom(ctx, actor, styleId, { lines });
          sum.bomStyles++;
        } catch (e) {
          sum.errors.push({ sheet: rows[0]!.r.sheet, row: rows[0]!.r.row, message: e instanceof Error ? e.message : String(e) });
        }
      }

      // ---- 4. Tồn đầu kỳ thành phẩm (bỏ qua mã đã có giao dịch kho để nhập lại không bị cộng đôi)
      const wh = defaultWarehouseId(ctx);
      const opening: { productUnitId: string; qtyMilli: number; unitCostMinor: number }[] = [];
      for (const r of sec.stock) {
        const qty = num(r.get('opening'));
        if (!qty || qty <= 0) continue;
        const pid = productBy(str(r.get('sku')).toUpperCase(), str(r.get('size')).toUpperCase(), str(r.get('stockCode')));
        if (!pid) {
          err(r, 'Không tìm thấy mã kho');
          continue;
        }
        const v = ctx.db.get<Row>('SELECT v.id, pu.id AS pu, fv.style_id, fv.colorway_id FROM product_variants v JOIN product_units pu ON pu.variant_id = v.id AND pu.is_base = 1 LEFT JOIN fs_variants fv ON fv.product_id = v.product_id WHERE v.product_id = ?', pid)!;
        if (ctx.db.get('SELECT 1 FROM stock_movements WHERE variant_id = ? AND warehouse_id = ? LIMIT 1', v.id, wh)) {
          err(r, 'Mã đã có tồn kho / giao dịch, bỏ qua tồn đầu kỳ');
          continue;
        }
        const cost = num(r.get('cost'));
        const est = v.style_id ? estimateStyle(ctx, v.style_id).find((e) => e.colorwayId === v.colorway_id)?.totalMinor : undefined;
        opening.push({ productUnitId: v.pu, qtyMilli: Math.round(qty) * 1000, unitCostMinor: cost !== null ? Math.round(cost) : (est ?? 0) });
        sum.openingQty += Math.round(qty);
      }
      if (opening.length) {
        const rid = saveReceipt(ctx, actor, null, { supplierId: null, note: 'Tồn đầu kỳ thành phẩm (nhập từ Excel)', items: opening });
        confirmReceipt(ctx, actor, rid);
      }

      // ---- 5. Đơn hàng: gom các dòng cùng mã đơn
      const groups = new Map<string, SheetRow[]>();
      for (const r of sec.order) {
        const no = str(r.get('orderNo'));
        groups.set(no, [...(groups.get(no) ?? []), r]);
      }
      for (const [no, rows] of groups) {
        const h = rows[0]!;
        try {
          ctx.db.tx(() => {
            const type = mapOrderType(str(h.get('orderType')));
            const status = mapStatus(str(h.get('status')));
            const cust = splitCustomer(str(h.get('customer')));
            const items = rows.map((r) => {
              const pid = productBy(str(r.get('sku')).toUpperCase(), str(r.get('size')).toUpperCase());
              if (!pid) throw badRequest(`Không tìm thấy mã ${str(r.get('sku'))} size ${str(r.get('size'))}`);
              const q = Math.round(num(r.get('qty')) ?? 1);
              return { productId: pid, qty: q > 0 ? q : 1, direction: 'out' as const };
            });
            const pay = mapPayment(str(h.get('payment')));
            const res = createOrder(
              ctx,
              actor,
              {
                orderType: type,
                channel: mapChannel(str(h.get('channel'))),
                dropId: type === 'preorder' ? (opts.dropId ?? null) : (opts.dropId ?? null),
                customerName: cust.name,
                customerPhone: cust.phone,
                items,
                discountMinor: 0,
                shipFeeMinor: Math.round(num(h.get('shipFee')) ?? 0),
                shipCostMinor: 0,
                paymentStatus: pay === 'deposit' ? 'unpaid' : pay,
                paidMinor: 0,
                note: [str(h.get('note')), `Mã gốc: ${no}`].filter(Boolean).join(' · '),
                orderedAt: sheetTimeToEpoch(h.get('date'), ctx.tz()),
                confirm: false,
              },
              `import:${no}`,
            );
            const created = ctx.db.get<Row>('SELECT status, created_at FROM fs_orders WHERE id = ?', res.id)!;
            if (created.status !== 'new') return; // đã nhập lần trước
            if (status === 'cancelled') changeStatus(ctx, actor, res.id, { status: 'cancelled', reason: 'Nhập từ Excel: Hủy / Hoàn' });
            else if (status !== 'new') {
              changeStatus(ctx, actor, res.id, { status: 'confirmed' });
              if (status === 'shipping' || status === 'done') changeStatus(ctx, actor, res.id, { status: status === 'done' ? 'done' : 'shipping' });
            }
            sum.orders++;
          });
        } catch (e) {
          err(h, e instanceof AppError ? `${no}: ${e.message}` : e);
        }
      }
      if (opts.commit) ctx.audit(actor, 'fashion.import', 'import', null, sum);
      if (!opts.commit) throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return sum;
}

/** File Excel mẫu (dữ liệu giả) cùng cấu trúc để người dùng điền. */
export async function importTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet('Ton kho');
  a.addRow(['Mã Tồn Kho', 'SKU', 'Sản phẩm', 'Phối màu', 'Size', 'Nhập kho đầu kỳ (SP)', 'Giá vốn']);
  for (const [sku, name, color] of [
    ['DEMO-TEE-WHT', 'Áo thun Demo', 'Trắng'],
    ['DEMO-TEE-BLK', 'Áo thun Demo', 'Đen'],
  ]) {
    for (const size of ['S', 'M', 'L']) a.addRow([`${sku}-${size}`, sku, name, color, size, 10, null]);
  }
  const b = wb.addWorksheet('Dinh muc');
  b.addRow(['SKU', 'Sản phẩm', 'Phối màu', 'MOQ dự kiến (SP)', 'Định mức vải chính (m/SP)', 'Đơn giá vải chính (VNĐ/đv)', 'Hao hụt cắt (%)', 'Công may CM (VNĐ)', 'In lụa (VNĐ)']);
  b.addRow(['DEMO-TEE-WHT', 'Áo thun Demo', 'Trắng', 60, 0.35, 90000, 0.05, 45000, 15000]);
  b.addRow(['DEMO-TEE-BLK', 'Áo thun Demo', 'Đen', 60, 0.35, 95000, 0.05, 45000, 15000]);
  b.addRow([]);
  b.addRow(['STT', 'Tên phụ liệu', 'MOQ đặt mua (cái)', 'Đơn giá / cái (VNĐ)']);
  b.addRow([1, 'Nhãn cổ dệt', 500, 1200]);
  b.addRow([2, 'Túi zip đóng gói', 500, 1500]);
  const c = wb.addWorksheet('Gia ban');
  c.addRow(['SKU', 'Sản phẩm', 'Giá bán lẻ RRP (VNĐ)']);
  c.addRow(['DEMO-TEE-WHT', 'Áo thun Demo', 350000]);
  c.addRow(['DEMO-TEE-BLK', 'Áo thun Demo', 350000]);
  const d = wb.addWorksheet('Don hang');
  d.addRow(['Mã Đơn', 'Ngày đặt', 'Loại đơn', 'Tên Khách & SĐT', 'Kênh bán', 'SKU', 'Size', 'SL', 'Phí ship khách trả (VNĐ)', 'Thanh toán', 'Trạng thái đơn', 'Ghi chú']);
  d.addRow(['DEMO-0001', '2027-03-01', 'Thường', 'Khách Mẫu — 0900000001', 'Instagram', 'DEMO-TEE-WHT', 'M', 1, 30000, 'COD', 'Mới', '']);
  d.addRow(['DEMO-0001', '2027-03-01', 'Thường', 'Khách Mẫu — 0900000001', 'Instagram', 'DEMO-TEE-BLK', 'L', 1, 30000, 'COD', 'Mới', '']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Lượng vật tư dự kiến cho n SP (tiện cho giao diện). */
export const plannedMaterial = (qtyMilli: number, wasteBp: number, n: number) => withWaste(qtyMilli, wasteBp) * n;
