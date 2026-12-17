// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để dùng thử (chọn trong wizard): một thương hiệu giả, mã có tiền tố "DEMO".
// Chạy đủ luồng: vật tư → mẫu + định mức → lô gia công đã nhận → drop → vài đơn online.
import type { Row } from '../db/database.ts';
import type { AppContext } from '../core/context.ts';
import { loadActor } from './auth.ts';
import { saveCategory } from './catalog.ts';
import { confirmReceipt, saveReceipt } from './inventory.ts';
import { saveCustomer, saveSupplier } from './partners.ts';
import { listMaterials, saveBom, saveMaterial, savePom, saveStyle, setStyleStep, styleVariants } from './fashion/styles.ts';
import { createBatch, receiveBatch, setBatchStage } from './fashion/production.ts';
import { saveDrop } from './fashion/drops.ts';
import { changeStatus, createOrder } from './fashion/orders.ts';

export function seedSampleData(ctx: AppContext, adminId: string): void {
  const actor = loadActor(ctx, adminId, 'seed')!;
  const unit = (name: string) => ctx.db.get<Row>('SELECT id FROM units WHERE name = ?', name)!.id as string;
  const tops = saveCategory(ctx, actor, null, { name: 'Áo', active: true });
  const bottoms = saveCategory(ctx, actor, null, { name: 'Quần', active: true });

  const factory = saveSupplier(ctx, actor, null, { name: 'Xưởng may Mẫu', phone: '0900000000', address: null, note: 'Dữ liệu mẫu', active: true });
  const fabricShop = saveSupplier(ctx, actor, null, { name: 'Đại lý vải Mẫu', phone: '0900000001', address: null, note: 'Dữ liệu mẫu', active: true });
  saveCustomer(ctx, actor, null, { name: 'Khách Mẫu A', phone: '0911111111', groupId: null, creditLimitMinor: 0, address: null, taxCode: null, note: 'Dữ liệu mẫu', active: true });

  // Vật tư
  const M = (sku: string, name: string, u: string, moq: number) => saveMaterial(ctx, actor, null, { sku, name, unitId: unit(u), moqMilli: moq * 1000, active: true });
  const mat = {
    cotton: M('DEMO-VAI01', 'Vải cotton 250gsm (mẫu)', 'Mét', 100),
    rib: M('DEMO-VAI02', 'Bo cổ rib (mẫu)', 'Mét', 20),
    kaki: M('DEMO-VAI03', 'Vải kaki (mẫu)', 'Mét', 100),
    label: M('DEMO-PL01', 'Nhãn dệt cổ (mẫu)', 'Cái', 500),
    tag: M('DEMO-PL02', 'Thẻ treo (mẫu)', 'Cái', 500),
    bag: M('DEMO-PL03', 'Túi zip đóng gói (mẫu)', 'Cái', 200),
  };
  const mats = listMaterials(ctx, { includeInactive: true });
  const pu = (id: string) => mats.find((m) => m.id === id)!.productUnitId;
  const rid = saveReceipt(ctx, actor, null, {
    supplierId: fabricShop,
    note: 'Mua vật tư theo MOQ (dữ liệu mẫu)',
    items: [
      { productUnitId: pu(mat.cotton), qtyMilli: 120_000, unitCostMinor: 85_000 },
      { productUnitId: pu(mat.rib), qtyMilli: 20_000, unitCostMinor: 40_000 },
      { productUnitId: pu(mat.kaki), qtyMilli: 100_000, unitCostMinor: 95_000 },
      { productUnitId: pu(mat.label), qtyMilli: 500_000, unitCostMinor: 1_200 },
      { productUnitId: pu(mat.tag), qtyMilli: 500_000, unitCostMinor: 800 },
      { productUnitId: pu(mat.bag), qtyMilli: 200_000, unitCostMinor: 1_500 },
    ],
  });
  confirmReceipt(ctx, actor, rid);

  // Mẫu áo thun
  const tee = saveStyle(ctx, actor, null, {
    code: 'DEMOTEE',
    name: 'Áo thun basic (mẫu)',
    categoryId: tops,
    collection: 'DEMO-SS',
    sizes: ['S', 'M', 'L'],
    retailPriceMinor: 390_000,
    rndCostMinor: 3_000_000,
    plannedQty: 120,
    status: 'active',
    note: null,
    colorways: [
      { code: 'BLK', name: 'Đen' },
      { code: 'WHT', name: 'Trắng' },
    ],
  });
  saveBom(ctx, actor, tee, {
    lines: [
      { lineType: 'material', materialId: mat.cotton, qtyMilli: 900, wasteBp: 500, unitCostMinor: null },
      { lineType: 'material', materialId: mat.rib, qtyMilli: 100, wasteBp: 0, unitCostMinor: null },
      { lineType: 'material', materialId: mat.label, qtyMilli: 1000, wasteBp: 0, unitCostMinor: null },
      { lineType: 'material', materialId: mat.tag, qtyMilli: 1000, wasteBp: 0, unitCostMinor: null },
      { lineType: 'material', materialId: mat.bag, qtyMilli: 1000, wasteBp: 0, unitCostMinor: null },
      { lineType: 'cost', name: 'Công cắt may', qtyMilli: 1000, wasteBp: 0, unitCostMinor: 35_000 },
      { lineType: 'cost', name: 'In lụa 1 màu', qtyMilli: 1000, wasteBp: 0, unitCostMinor: 15_000 },
    ],
  });
  savePom(ctx, actor, tee, {
    points: [
      { code: 'A', name: 'Dài áo từ đỉnh vai', tolCm: 1, isKey: true, method: null, values: { S: 68, M: 70, L: 72 } },
      { code: 'B', name: 'Ngang ngực (đo 1/2)', tolCm: 1, isKey: true, method: 'Dưới nách 2 cm', values: { S: 52, M: 54, L: 56 } },
      { code: 'C', name: 'Dài tay', tolCm: 0.5, isKey: false, method: null, values: { S: 21, M: 22, L: 23 } },
    ],
  });
  for (const step of [1, 2, 3, 4]) setStyleStep(ctx, actor, tee, step, { status: 'done', note: null });
  setStyleStep(ctx, actor, tee, 5, { status: 'doing', note: null });

  // Mẫu quần (đang phát triển)
  const pants = saveStyle(ctx, actor, null, {
    code: 'DEMOPANT',
    name: 'Quần kaki ống suông (mẫu)',
    categoryId: bottoms,
    collection: 'DEMO-SS',
    sizes: ['S', 'M', 'L', 'XL'],
    retailPriceMinor: 590_000,
    rndCostMinor: 4_000_000,
    plannedQty: 80,
    status: 'dev',
    note: null,
    colorways: [{ code: 'BEI', name: 'Be' }],
  });
  saveBom(ctx, actor, pants, {
    lines: [
      { lineType: 'material', materialId: mat.kaki, qtyMilli: 1300, wasteBp: 800, unitCostMinor: null },
      { lineType: 'material', materialId: mat.label, qtyMilli: 1000, wasteBp: 0, unitCostMinor: null },
      { lineType: 'cost', name: 'Công cắt may', qtyMilli: 1000, wasteBp: 0, unitCostMinor: 70_000 },
      { lineType: 'cost', name: 'Wash', qtyMilli: 1000, wasteBp: 0, unitCostMinor: 20_000 },
    ],
  });
  setStyleStep(ctx, actor, pants, 1, { status: 'done', note: null });
  setStyleStep(ctx, actor, pants, 2, { status: 'doing', note: null });

  // Drop + lô gia công đã nhận hàng
  const drop = saveDrop(ctx, actor, null, {
    code: 'DEMO-D1',
    name: 'Drop mẫu 01',
    launchDate: null,
    status: 'selling',
    preorderSlots: 30,
    preorderDiscountBp: 1000,
    sellThroughBp: 8500,
    salesTaxBp: 150,
    returnReserveBp: 300,
    shipSupportMinor: 0,
    platformFeeBp: 1400,
    note: 'Dữ liệu mẫu',
    styles: [{ styleId: tee, retailPriceMinor: 390_000, plannedQty: 120 }],
    costs: [
      { group: 'campaign', name: 'Chụp ảnh lookbook', budgetMinor: 5_000_000, actualMinor: 4_500_000, spentOn: null, note: null },
      { group: 'ads', name: 'Quảng cáo mạng xã hội', budgetMinor: 6_000_000, actualMinor: null, spentOn: null, note: null },
      { group: 'seeding', name: 'Tặng KOL', budgetMinor: 2_000_000, actualMinor: null, spentOn: null, note: null },
    ],
  });
  const vs = styleVariants(ctx, tee);
  const qty: Record<string, number> = { S: 8, M: 12, L: 10 };
  const batch = createBatch(ctx, actor, { styleId: tee, dropId: drop, factoryId: factory, dueDate: null, note: 'Lô mẫu', lines: vs.map((v) => ({ productId: v.productId as string, qty: qty[v.size as string]! })) });
  for (const st of ctx.db.all<{ seq: number }>('SELECT seq FROM fs_batch_stages WHERE batch_id = ?', batch)) setBatchStage(ctx, actor, batch, st.seq, { status: 'done' });
  receiveBatch(ctx, actor, batch, {
    lines: vs.map((v) => ({ productId: v.productId as string, passed: qty[v.size as string]! - (v.size === 'M' ? 1 : 0), defect: v.size === 'M' ? 1 : 0 })),
    qcNote: 'Lỗi đường may 2 cái size M',
  });
  createBatch(ctx, actor, { styleId: pants, dropId: null, factoryId: factory, dueDate: null, note: 'Lô thử mẫu', lines: styleVariants(ctx, pants).map((v) => ({ productId: v.productId as string, qty: 5 })) });

  // Vài đơn online
  const sku = (s: string) => vs.find((v) => v.sku === s)!.productId as string;
  const base = { dropId: drop, customerId: null, refOrderId: null, discountMinor: 0, shipCostMinor: 0, paidMinor: 0, carrier: null, trackingNo: null, note: null };
  const o1 = createOrder(ctx, actor, { ...base, orderType: 'preorder', channel: 'instagram', customerName: 'Khách Mẫu A', customerPhone: '0911111111', shipAddress: 'Hà Nội', items: [{ productId: sku('DEMOTEE-BLK-M'), qty: 1, direction: 'out' }], shipFeeMinor: 30_000, paymentStatus: 'paid', confirm: true }, 'seed:1');
  createOrder(ctx, actor, { ...base, orderType: 'normal', channel: 'facebook', customerName: 'Khách Mẫu B', customerPhone: '0922222222', shipAddress: 'TP. Hồ Chí Minh', items: [{ productId: sku('DEMOTEE-WHT-L'), qty: 2, direction: 'out' }], shipFeeMinor: 30_000, paymentStatus: 'cod', confirm: true }, 'seed:2');
  const o3 = createOrder(ctx, actor, { ...base, orderType: 'normal', channel: 'shopee', customerName: 'Khách Mẫu C', customerPhone: null, shipAddress: 'Đà Nẵng', items: [{ productId: sku('DEMOTEE-BLK-S'), qty: 1, direction: 'out' }], shipFeeMinor: 0, paymentStatus: 'cod', confirm: true }, 'seed:3');
  changeStatus(ctx, actor, o3.id, { status: 'shipping', reason: null, carrier: 'GHN', trackingNo: 'DEMO123' });
  createOrder(ctx, actor, { ...base, orderType: 'gift', channel: 'direct', customerName: 'KOL Mẫu', customerPhone: null, shipAddress: null, items: [{ productId: sku('DEMOTEE-WHT-M'), qty: 1, direction: 'out' }], shipFeeMinor: 0, paymentStatus: 'paid', confirm: true }, 'seed:4');
  createOrder(ctx, actor, { ...base, orderType: 'normal', channel: 'zalo', customerName: 'Khách Mẫu D', customerPhone: '0933333333', shipAddress: 'Hải Phòng', items: [{ productId: sku('DEMOTEE-BLK-L'), qty: 1, direction: 'out' }], shipFeeMinor: 25_000, paymentStatus: 'unpaid', confirm: false }, 'seed:5');
  void o1;
}
