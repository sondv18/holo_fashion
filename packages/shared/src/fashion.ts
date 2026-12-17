// SPDX-License-Identifier: GPL-3.0-or-later
// Nghiệp vụ thời trang: mẫu, định mức, lô gia công, drop, đơn online.
// Hàm tính toán ở đây là hàm thuần (không đụng DB) để máy chủ và giao diện tính giống nhau, và để test dễ.
import { z } from 'zod';
import { lineGross, percentOf } from './money.ts';

const id = z.string().min(1).max(64);
const money = z.number().int().min(0).max(1e13);
const bp = z.number().int().min(0).max(10000);
const text = (max = 255) => z.string().trim().max(max);
const optText = (max = 255) => z.string().trim().max(max).optional().nullable();
const code = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Mã chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang, gạch dưới');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ---------------- Danh mục cố định
/** 6 bước phát triển một mẫu (theo thứ tự). */
export const STYLE_STEPS = ['Ý tưởng', 'Tech pack & 2D/3D', 'Rập & mẫu thử', 'Giá vốn & giá bán', 'Marketing', 'Mở bán & đơn hàng'] as const;
export const STEP_STATUSES = ['todo', 'doing', 'done'] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];
export const STEP_STATUS_LABEL: Record<StepStatus, string> = { todo: 'Chưa làm', doing: 'Đang làm', done: 'Xong' };

export const STYLE_STATUSES = ['dev', 'active', 'archived'] as const;
export const STYLE_STATUS_LABEL: Record<(typeof STYLE_STATUSES)[number], string> = { dev: 'Đang phát triển', active: 'Đang bán', archived: 'Ngừng' };

/** Công đoạn mặc định của lô gia công (sửa được trong Cài đặt). */
export const DEFAULT_BATCH_STAGES = ['Cắt & may thô', 'In', 'Wash / hoàn thiện', 'Gắn nhãn & đóng gói'];
export const BATCH_STATUSES = ['draft', 'in_progress', 'received', 'cancelled'] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];
export const BATCH_STATUS_LABEL: Record<BatchStatus, string> = { draft: 'Nháp', in_progress: 'Đang gia công', received: 'Đã nhận hàng', cancelled: 'Đã hủy' };

export const DROP_STATUSES = ['planning', 'selling', 'closed'] as const;
export const DROP_STATUS_LABEL: Record<(typeof DROP_STATUSES)[number], string> = { planning: 'Đang chuẩn bị', selling: 'Đang bán', closed: 'Đã đóng' };
export const DROP_COST_GROUPS = ['campaign', 'seeding', 'ads', 'ops', 'other'] as const;
export const DROP_COST_GROUP_LABEL: Record<(typeof DROP_COST_GROUPS)[number], string> = {
  campaign: 'Campaign / hình ảnh',
  seeding: 'Seeding / quà tặng',
  ads: 'Quảng cáo',
  ops: 'Vận hành cố định',
  other: 'Khác',
};

export const ORDER_TYPES = ['preorder', 'normal', 'gift', 'exchange'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];
export const ORDER_TYPE_LABEL: Record<OrderType, string> = { preorder: 'Pre-order', normal: 'Thường', gift: 'Tặng (seeding)', exchange: 'Đổi size' };
export const CHANNELS = ['instagram', 'facebook', 'zalo', 'shopee', 'tiktok', 'website', 'direct', 'other'] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABEL: Record<Channel, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  zalo: 'Zalo',
  shopee: 'Shopee',
  tiktok: 'TikTok Shop',
  website: 'Website',
  direct: 'Trực tiếp',
  other: 'Khác',
};
/** Kênh sàn TMĐT: tính phí sàn. */
export const PLATFORM_CHANNELS: Channel[] = ['shopee', 'tiktok'];
export const PAYMENT_STATUSES = ['unpaid', 'deposit', 'paid', 'cod'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { unpaid: 'Chưa thanh toán', deposit: 'Đã cọc', paid: 'Đã thanh toán đủ', cod: 'COD' };
export const ORDER_STATUSES = ['new', 'confirmed', 'shipping', 'done', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { new: 'Mới', confirmed: 'Đã chốt', shipping: 'Đang giao', done: 'Thành công', cancelled: 'Hủy / Hoàn' };
/** Trạng thái đã trừ kho. */
export const STOCK_OUT_STATUSES: OrderStatus[] = ['confirmed', 'shipping', 'done'];
/** Chuyển trạng thái hợp lệ. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'done', 'cancelled'],
  shipping: ['done', 'cancelled'],
  done: ['cancelled'],
  cancelled: [],
};

// ---------------- Input
export const FashionSettingsInput = z.object({
  inputVatBp: bp,
  vatInCost: z.boolean(),
  lowStockQty: z.number().int().min(0).max(100000),
  platformFeeBp: bp,
  defaultSizes: z.array(text(10).min(1)).min(1).max(12),
  batchStages: z.array(text(60).min(1)).min(1).max(12),
});
export type FashionSettings = z.infer<typeof FashionSettingsInput>;
export const DEFAULT_FASHION_SETTINGS: FashionSettings = {
  inputVatBp: 800,
  vatInCost: true,
  lowStockQty: 5,
  platformFeeBp: 1400,
  defaultSizes: ['S', 'M', 'L'],
  batchStages: DEFAULT_BATCH_STAGES,
};

export const StyleInput = z.object({
  code,
  name: text(200).min(1),
  categoryId: id.nullable().optional(),
  collection: optText(80),
  sizes: z.array(text(10).min(1)).min(1).max(12),
  retailPriceMinor: money,
  rndCostMinor: money.default(0),
  plannedQty: z.number().int().min(0).max(1_000_000).default(0),
  status: z.enum(STYLE_STATUSES).default('dev'),
  note: optText(2000),
  colorways: z
    .array(z.object({ id: id.optional(), code, name: text(60).min(1) }))
    .min(1)
    .max(30),
});
export type StyleInput = z.infer<typeof StyleInput>;

export const StyleStepInput = z.object({ status: z.enum(STEP_STATUSES), note: optText(1000) });
export const TechVersionInput = z.object({ version: text(30).min(1), note: optText(1000) });
export const AttachmentInput = z.object({
  versionId: id.nullable().optional(),
  fileName: text(200).min(1),
  mime: text(100).default('application/octet-stream'),
});
export const PomInput = z.object({
  points: z
    .array(
      z.object({
        code: text(10).min(1),
        name: text(120).min(1),
        tolCm: z.number().min(0).max(100),
        isKey: z.boolean().default(false),
        method: optText(300),
        values: z.record(z.string(), z.number().min(0).max(1000).nullable()),
      }),
    )
    .max(60),
});
export type PomInput = z.infer<typeof PomInput>;

export const BomLineInput = z.object({
  colorwayId: id.nullable().optional(),
  lineType: z.enum(['material', 'cost']),
  materialId: id.nullable().optional(),
  name: optText(120),
  qtyMilli: z.number().int().min(0).max(1e9).default(0),
  wasteBp: bp.default(0),
  /** material: đơn giá dự toán / đơn vị (null = dùng giá vốn bình quân hiện tại); cost: số tiền / 1 SP. */
  unitCostMinor: money.nullable().optional(),
  note: optText(300),
});
export const BomInput = z.object({ lines: z.array(BomLineInput).max(80) });
export type BomInput = z.infer<typeof BomInput>;

export const MaterialInput = z.object({
  sku: z.string().trim().max(40).optional().nullable(),
  name: text(200).min(1),
  unitId: id,
  moqMilli: z.number().int().min(0).max(1e12).nullable().optional(),
  active: z.boolean().default(true),
});

export const DropInput = z.object({
  code,
  name: text(120).min(1),
  launchDate: isoDate.nullable().optional(),
  status: z.enum(DROP_STATUSES).default('planning'),
  preorderSlots: z.number().int().min(0).max(100000).default(0),
  preorderDiscountBp: bp.default(0),
  sellThroughBp: bp.default(8500),
  salesTaxBp: bp.default(150),
  returnReserveBp: bp.default(300),
  shipSupportMinor: money.default(0),
  platformFeeBp: bp.default(1400),
  note: optText(2000),
  styles: z.array(z.object({ styleId: id, retailPriceMinor: money, plannedQty: z.number().int().min(0).max(1_000_000) })).max(100).default([]),
  costs: z
    .array(
      z.object({
        group: z.enum(DROP_COST_GROUPS),
        name: text(200).min(1),
        budgetMinor: money,
        actualMinor: money.nullable().optional(),
        spentOn: optText(40),
        note: optText(300),
      }),
    )
    .max(200)
    .default([]),
});
export type DropInput = z.infer<typeof DropInput>;

export const BatchCreateInput = z.object({
  styleId: id,
  dropId: id.nullable().optional(),
  factoryId: id.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  note: optText(1000),
  /** Số lượng đặt theo từng mã (productId = mã kho màu-size). */
  lines: z.array(z.object({ productId: id, qty: z.number().int().min(0).max(1_000_000) })).min(1).max(400),
});
export const BatchPatchInput = z.object({
  factoryId: id.nullable().optional(),
  dropId: id.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  note: optText(1000),
  vatBp: bp.optional(),
  rndAllocMinor: money.optional(),
  costs: z.array(z.object({ name: text(120).min(1), amountMinor: money, vatApplies: z.boolean().default(true) })).max(40).optional(),
  materials: z.array(z.object({ materialId: id, plannedQtyMilli: z.number().int().min(0).max(1e12) })).max(80).optional(),
  lines: z.array(z.object({ productId: id, qty: z.number().int().min(0).max(1_000_000) })).max(400).optional(),
});
export const BatchStageInput = z.object({ status: z.enum(STEP_STATUSES), note: optText(500) });
export const BatchReceiveInput = z.object({
  lines: z.array(z.object({ productId: id, passed: z.number().int().min(0).max(1_000_000), defect: z.number().int().min(0).max(1_000_000) })).min(1),
  /** Lượng vật tư thực dùng; bỏ trống = theo dự kiến của lô. */
  materials: z.array(z.object({ materialId: id, actualQtyMilli: z.number().int().min(0).max(1e12) })).max(80).optional(),
  measures: z.array(z.object({ pointId: id, size: text(10).min(1), measuredCm: z.number().min(0).max(1000) })).max(2000).optional(),
  qcNote: optText(1000),
});

export const OrderItemInput = z.object({
  productId: id,
  qty: z.number().int().min(1).max(10000),
  /** Chỉ đơn thường: giá bán khác giá niêm yết. */
  unitPriceMinor: money.nullable().optional(),
  /** Đơn đổi size: 'in' = hàng khách gửi trả lại. */
  direction: z.enum(['out', 'in']).default('out'),
});
export const OrderInput = z.object({
  orderType: z.enum(ORDER_TYPES),
  channel: z.enum(CHANNELS),
  dropId: id.nullable().optional(),
  customerId: id.nullable().optional(),
  customerName: text(120).min(1),
  customerPhone: optText(30),
  shipAddress: optText(500),
  refOrderId: id.nullable().optional(),
  items: z.array(OrderItemInput).min(1).max(100),
  discountMinor: money.default(0),
  shipFeeMinor: money.default(0),
  shipCostMinor: money.default(0),
  paymentStatus: z.enum(PAYMENT_STATUSES).default('unpaid'),
  paidMinor: money.default(0),
  carrier: optText(60),
  trackingNo: optText(60),
  note: optText(1000),
  orderedAt: z.number().int().positive().optional(),
  /** Tạo xong chốt luôn (trừ kho). */
  confirm: z.boolean().default(false),
});
export type OrderInput = z.infer<typeof OrderInput>;
export const OrderStatusInput = z.object({
  status: z.enum(ORDER_STATUSES),
  reason: optText(300),
  carrier: optText(60),
  trackingNo: optText(60),
});
export const OrderPaymentInput = z.object({ paymentStatus: z.enum(PAYMENT_STATUSES), paidMinor: money.optional() });

// ---------------- Tính toán
/** Lượng thực dùng sau hao hụt = qty × (1 + hao hụt), làm tròn tới 1/1000 đơn vị. */
export function withWaste(qtyMilli: number, wasteBp: number): number {
  return Math.round((qtyMilli * (10000 + wasteBp)) / 10000);
}

export interface CostLine {
  lineType: 'material' | 'cost';
  qtyMilli: number;
  wasteBp: number;
  /** material: đơn giá / đơn vị cơ sở; cost: số tiền / SP. */
  unitCostMinor: number;
}

export interface UnitCostBreakdown {
  materialMinor: number;
  costMinor: number;
  rndMinor: number;
  vatMinor: number;
  totalMinor: number;
}

/**
 * Giá vốn dự toán 1 SP theo định mức:
 * vật tư = Σ lượng × (1+hao hụt) × đơn giá; chi phí khác = Σ tiền/SP; R&D = chi phí R&D / sản lượng;
 * VAT đầu vào (nếu tính vào giá vốn) = % × (vật tư + chi phí khác), không tính trên R&D.
 */
export function bomUnitCost(lines: CostLine[], opts: { rndCostMinor: number; plannedQty: number; vatBp: number; vatInCost: boolean }): UnitCostBreakdown {
  let materialMinor = 0;
  let costMinor = 0;
  for (const l of lines) {
    if (l.lineType === 'material') materialMinor += lineGross(withWaste(l.qtyMilli, l.wasteBp), l.unitCostMinor);
    else costMinor += l.unitCostMinor;
  }
  const rndMinor = opts.plannedQty > 0 ? Math.round(opts.rndCostMinor / opts.plannedQty) : 0;
  const vatMinor = opts.vatInCost ? percentOf(materialMinor + costMinor, opts.vatBp) : 0;
  return { materialMinor, costMinor, rndMinor, vatMinor, totalMinor: materialMinor + costMinor + rndMinor + vatMinor };
}

/** Chia tổng tiền theo trọng số, phần dư làm tròn dồn cho dòng có phần lẻ lớn nhất. Tổng luôn đúng bằng total. */
export function allocate(total: number, weights: number[]): number[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (!weights.length) return [];
  if (sumW <= 0) {
    const eq = weights.map(() => 1);
    return allocate(total, eq);
  }
  const raw = weights.map((w) => (total * w) / sumW);
  const out = raw.map((r) => Math.floor(r));
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0 && order.length; k = (k + 1) % order.length, rest--) out[order[k]!.i]! += 1;
  return out;
}

export interface DropParams {
  sellThroughBp: number;
  preorderDiscountBp: number;
  salesTaxBp: number;
  returnReserveBp: number;
  shipSupportMinor: number;
  platformFeeBp: number;
  preorderSlots: number;
}

export interface PricingInput {
  priceMinor: number;
  cogsMinor: number;
  plannedQty: number;
}

export interface PricingRow {
  targetQty: number;
  allocMinor: number;
  fullCostMinor: number;
  markupX100: number;
  grossMarginBp: number;
  preorderPriceMinor: number;
  netDirectMinor: number;
  netMarginBp: number;
  netPreorderMinor: number;
  netPlatformMinor: number;
  breakevenQty: number | null;
}

const bpOf = (part: number, base: number) => (base > 0 ? Math.round((part * 10000) / base) : 0);

/**
 * Định giá theo drop: chi phí MKT + cố định phân bổ trên mỗi SP bán ra = tổng chi phí drop / (tổng sản lượng × tỷ lệ bán hết).
 * LN ròng/SP = giá − giá vốn − phân bổ − ship hỗ trợ − giá × (thuế + dự phòng hoàn) (− phí sàn với kênh sàn).
 * Hòa vốn mã = (SL × giá vốn + SL mục tiêu × phân bổ) / (giá × (1 − thuế − dự phòng) − ship), làm tròn lên.
 */
export function dropPricing(items: PricingInput[], totalCostMinor: number, p: DropParams): { allocMinor: number; rows: PricingRow[] } {
  const target = items.map((it) => Math.round((it.plannedQty * p.sellThroughBp) / 10000));
  const totalTarget = target.reduce((a, b) => a + b, 0);
  const allocMinor = totalTarget > 0 ? Math.round(totalCostMinor / totalTarget) : 0;
  const rows = items.map((it, i) => {
    const P = it.priceMinor;
    const C = it.cogsMinor;
    const pre = P - percentOf(P, p.preorderDiscountBp);
    const varPct = p.salesTaxBp + p.returnReserveBp;
    const netDirect = P - C - allocMinor - p.shipSupportMinor - percentOf(P, varPct);
    const netPre = pre - C - allocMinor - p.shipSupportMinor - percentOf(pre, varPct);
    const netPlat = P - C - allocMinor - p.shipSupportMinor - percentOf(P, varPct + p.platformFeeBp);
    const contrib = P - percentOf(P, varPct) - p.shipSupportMinor;
    const need = it.plannedQty * C + target[i]! * allocMinor;
    return {
      targetQty: target[i]!,
      allocMinor,
      fullCostMinor: C + allocMinor + p.shipSupportMinor,
      markupX100: C > 0 ? Math.round((P * 100) / C) : 0,
      grossMarginBp: bpOf(P - C, P),
      preorderPriceMinor: pre,
      netDirectMinor: netDirect,
      netMarginBp: bpOf(netDirect, P),
      netPreorderMinor: netPre,
      netPlatformMinor: netPlat,
      breakevenQty: contrib > 0 ? Math.ceil(need / contrib) : null,
    };
  });
  return { allocMinor, rows };
}

export interface DropPlan {
  productionMinor: number;
  costsMinor: number;
  cashOutMinor: number;
  grossRevenueMinor: number;
  preorderDiscountMinor: number;
  netRevenueMinor: number;
  variableMinor: number;
  netProfitMinor: number;
  netMarginBp: number;
  roiBp: number;
  breakevenQty: number | null;
  breakevenBp: number;
}

/** Dự báo P&L cả drop (tiền mặt): vốn sản xuất + chi phí; doanh thu theo tỷ lệ bán hết; trừ giảm giá pre-order, thuế, dự phòng, ship. */
export function dropPlan(items: PricingInput[], totalCostMinor: number, p: DropParams): DropPlan {
  const productionMinor = items.reduce((a, it) => a + it.plannedQty * it.cogsMinor, 0);
  const cashOutMinor = productionMinor + totalCostMinor;
  const target = items.map((it) => Math.round((it.plannedQty * p.sellThroughBp) / 10000));
  const totalQty = items.reduce((a, it) => a + it.plannedQty, 0);
  const totalTarget = target.reduce((a, b) => a + b, 0);
  const grossRevenueMinor = items.reduce((a, it, i) => a + target[i]! * it.priceMinor, 0);
  const avgPrice = items.length ? Math.round(items.reduce((a, it) => a + it.priceMinor, 0) / items.length) : 0;
  const preorderDiscountMinor = percentOf(Math.min(p.preorderSlots, totalTarget) * avgPrice, p.preorderDiscountBp);
  const netRevenueMinor = grossRevenueMinor - preorderDiscountMinor;
  const variableMinor = netRevenueMinor > 0 ? percentOf(netRevenueMinor, p.salesTaxBp + p.returnReserveBp) + totalTarget * p.shipSupportMinor : 0;
  const netProfitMinor = netRevenueMinor - variableMinor - cashOutMinor;
  const contrib = avgPrice - percentOf(avgPrice, p.salesTaxBp + p.returnReserveBp) - p.shipSupportMinor;
  const breakevenQty = contrib > 0 ? Math.ceil(cashOutMinor / contrib) : null;
  return {
    productionMinor,
    costsMinor: totalCostMinor,
    cashOutMinor,
    grossRevenueMinor,
    preorderDiscountMinor,
    netRevenueMinor,
    variableMinor,
    netProfitMinor,
    netMarginBp: bpOf(netProfitMinor, netRevenueMinor),
    roiBp: bpOf(netProfitMinor, cashOutMinor),
    breakevenQty,
    breakevenBp: breakevenQty !== null ? bpOf(breakevenQty, totalQty) : 0,
  };
}

/** Kiểm tra số đo QC so với thông số POM: |đo − chuẩn| ≤ dung sai. */
export function withinTolerance(measured: number, spec: number, tol: number): boolean {
  return Math.abs(measured - spec) <= tol + 1e-9;
}

/** Mã kho của một biến thể: <mã mẫu>-<mã màu>-<size>. */
export function variantSku(styleCode: string, colorCode: string, size: string): string {
  return `${styleCode}-${colorCode}-${size}`.toUpperCase().replace(/\s+/g, '');
}
