// SPDX-License-Identifier: GPL-3.0-or-later
// Test nghiệp vụ HOLO Fashion. Tên test bắt đầu bằng mã quy tắc BR-xx trong docs/02-dac-ta.md.
// Dữ liệu hoàn toàn giả (thương hiệu "Demo"), không dùng dữ liệu thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { allocate, bomUnitCost, dropPlan, dropPricing, withinTolerance } from '@fashion/shared';
import { Client, makeEnv, unitIdOf, type TestEnv } from './helpers.ts';

let env: TestEnv;
let c: Client;
const ids: Record<string, string> = {};

async function stockOf(productId: string): Promise<number> {
  const s = await c.ok<any>('GET', `/products/${productId}`);
  return s.qtyOnHandMilli / 1000;
}
async function avgOf(productId: string): Promise<number> {
  return (await c.ok<any>('GET', `/products/${productId}`)).avgCostMinor;
}
async function materialQty(id: string): Promise<number> {
  const m = (await c.ok<any[]>('GET', '/fashion/materials')).find((x) => x.id === id);
  return m.qtyMilli;
}
const sku = (style: any, s: string) => style.variants.find((v: any) => v.sku === s).productId as string;
const order = (body: any) => c.ok<any>('POST', '/fashion/orders', { channel: 'instagram', customerName: 'Khách Demo', discountMinor: 0, shipFeeMinor: 0, ...body });

beforeAll(async () => {
  env = await makeEnv();
  c = await Client.login(env);
  // Vật tư
  ids.fabric = (await c.ok<any>('POST', '/fashion/materials', { name: 'Vải cotton demo', unitId: await unitIdOf(c, 'Mét'), moqMilli: 100_000 })).id;
  ids.label = (await c.ok<any>('POST', '/fashion/materials', { name: 'Nhãn cổ demo', unitId: await unitIdOf(c, 'Cái'), moqMilli: 500_000 })).id;
  const mats = await c.ok<any[]>('GET', '/fashion/materials');
  const pu = (id: string) => mats.find((m) => m.id === id).productUnitId;
  const r = await c.ok<any>('POST', '/inventory/receipts', {
    items: [
      { productUnitId: pu(ids.fabric), qtyMilli: 100_000, unitCostMinor: 80_000 },
      { productUnitId: pu(ids.label), qtyMilli: 500_000, unitCostMinor: 1_000 },
    ],
  });
  await c.ok('POST', `/inventory/receipts/${r.id}/confirm`);
  // Mẫu
  ids.style = (
    await c.ok<any>('POST', '/fashion/styles', {
      code: 'tee01',
      name: 'Áo thun Demo',
      sizes: ['S', 'M', 'L'],
      retailPriceMinor: 350_000,
      rndCostMinor: 600_000,
      plannedQty: 40,
      status: 'active',
      colorways: [
        { code: 'WHT', name: 'Trắng' },
        { code: 'BLK', name: 'Đen' },
      ],
    })
  ).id;
  await c.ok('PUT', `/fashion/styles/${ids.style}/bom`, {
    lines: [
      { lineType: 'material', materialId: ids.fabric, qtyMilli: 500, wasteBp: 500, unitCostMinor: null },
      { lineType: 'material', materialId: ids.label, qtyMilli: 1000, wasteBp: 0, unitCostMinor: 1000 },
      { lineType: 'cost', name: 'Công may CM', unitCostMinor: 50_000 },
    ],
  });
});
afterAll(async () => env?.close());

describe('Hàm tính thuần', () => {
  it('BR-05 giá vốn dự toán = vật tư×(1+hao hụt) + chi phí + R&D/sản lượng + VAT', () => {
    const b = bomUnitCost(
      [
        { lineType: 'material', qtyMilli: 350, wasteBp: 600, unitCostMinor: 100_000 },
        { lineType: 'cost', qtyMilli: 0, wasteBp: 0, unitCostMinor: 160_000 },
      ],
      { rndCostMinor: 2_600_000, plannedQty: 400, vatBp: 800, vatInCost: true },
    );
    expect(b.materialMinor).toBe(37_100); // 0.371 m × 100.000
    expect(b.rndMinor).toBe(6_500);
    expect(b.vatMinor).toBe(15_768); // 8% × 197.100
    expect(b.totalMinor).toBe(37_100 + 160_000 + 6_500 + 15_768);
    expect(bomUnitCost([], { rndCostMinor: 1000, plannedQty: 0, vatBp: 800, vatInCost: false }).totalMinor).toBe(0);
  });
  it('BR-09 phân bổ tổng tiền theo trọng số không lệch đồng nào', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1000, [0, 0])).toEqual([500, 500]);
    const a = allocate(4_617_601, [10, 19, 10]);
    expect(a.reduce((x, y) => x + y, 0)).toBe(4_617_601);
  });
  it('BR-15 định giá drop: phân bổ MKT/SP, LN ròng theo kênh, hòa vốn', () => {
    const p = { sellThroughBp: 8500, preorderDiscountBp: 1000, salesTaxBp: 150, returnReserveBp: 300, shipSupportMinor: 15_000, platformFeeBp: 1400, preorderSlots: 50 };
    const { allocMinor, rows } = dropPricing([{ priceMinor: 500_000, cogsMinor: 200_000, plannedQty: 100 }], 8_500_000, p);
    expect(allocMinor).toBe(100_000); // 8,5tr / 85 SP
    const r = rows[0]!;
    expect(r.markupX100).toBe(250);
    expect(r.grossMarginBp).toBe(6000);
    expect(r.preorderPriceMinor).toBe(450_000);
    expect(r.netDirectMinor).toBe(500_000 - 200_000 - 100_000 - 15_000 - 22_500);
    expect(r.netPlatformMinor).toBe(r.netDirectMinor - 70_000);
    // (100×200k + 85×100k) / (500k×95,5% − 15k) = 28,5tr / 462,5k → 62
    expect(r.breakevenQty).toBe(62);
    const plan = dropPlan([{ priceMinor: 500_000, cogsMinor: 200_000, plannedQty: 100 }], 8_500_000, p);
    expect(plan.cashOutMinor).toBe(28_500_000);
    expect(plan.grossRevenueMinor).toBe(42_500_000);
    expect(plan.preorderDiscountMinor).toBe(2_500_000);
  });
  it('BR-11 QC: số đo trong dung sai ±', () => {
    expect(withinTolerance(63, 62, 1)).toBe(true);
    expect(withinTolerance(63.1, 62, 1)).toBe(false);
  });
});

describe('Mẫu, biến thể, định mức', () => {
  it('Màu/size sinh từ mẫu không xóa riêng được (PRODUCT_IN_STYLE), vẫn còn trong mẫu', async () => {
    const r = await c.req('DELETE', `/products/${sku(await c.ok<any>('GET', `/fashion/styles/${ids.style}`), 'TEE01-WHT-S')}`);
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('PRODUCT_IN_STYLE');
    expect((await c.ok<any>('GET', `/fashion/styles/${ids.style}`)).variants).toHaveLength(6);
  });
  it('BR-01 mẫu sinh mã kho theo màu × size: <mã mẫu>-<mã màu>-<size>', async () => {
    const s = await c.ok<any>('GET', `/fashion/styles/${ids.style}`);
    expect(s.code).toBe('TEE01');
    expect(s.variants.map((v: any) => v.sku)).toEqual(['TEE01-WHT-S', 'TEE01-WHT-M', 'TEE01-WHT-L', 'TEE01-BLK-S', 'TEE01-BLK-M', 'TEE01-BLK-L']);
    expect(s.steps).toHaveLength(6);
    expect(s.variants[0].retailPriceMinor).toBe(350_000);
    // mã kho bán được ở quầy (tìm theo mã vạch = mã kho)
    const lk = await c.ok<any>('GET', '/products/lookup?barcode=TEE01-BLK-L').catch(() => null);
    if (lk) expect(lk.product.sku).toBe('TEE01-BLK-L');
  });
  it('BR-02 bỏ size thì mã kho size đó ngừng bán, thêm lại thì bán lại', async () => {
    const s = await c.ok<any>('GET', `/fashion/styles/${ids.style}`);
    const body = { code: s.code, name: s.name, sizes: ['S', 'M'], retailPriceMinor: 350_000, rndCostMinor: 600_000, plannedQty: 40, status: 'active', colorways: s.colorways };
    await c.ok('PUT', `/fashion/styles/${ids.style}`, body);
    let v = (await c.ok<any>('GET', `/fashion/styles/${ids.style}`)).variants.find((x: any) => x.sku === 'TEE01-WHT-L');
    expect(v.active).toBe(false);
    await c.ok('PUT', `/fashion/styles/${ids.style}`, { ...body, sizes: ['S', 'M', 'L'] });
    v = (await c.ok<any>('GET', `/fashion/styles/${ids.style}`)).variants.find((x: any) => x.sku === 'TEE01-WHT-L');
    expect(v.active).toBe(true);
  });
  it('BR-05 giá vốn dự toán theo định mức (đơn giá vật tư trống = giá vốn bình quân)', async () => {
    const s = await c.ok<any>('GET', `/fashion/styles/${ids.style}`);
    const e = s.estimate[0];
    // vải 0,5m × 1,05 × 80.000 = 42.000; nhãn 1.000; công may 50.000; R&D 600.000/40 = 15.000; VAT 8% × 93.000 = 7.440
    expect(e.materialMinor).toBe(43_000);
    expect(e.costMinor).toBe(50_000);
    expect(e.rndMinor).toBe(15_000);
    expect(e.vatMinor).toBe(7_440);
    expect(e.totalMinor).toBe(115_440);
  });
  it('BR-03 bảng POM: điểm đo, dung sai, số đo từng size', async () => {
    const pom = await c.ok<any[]>('PUT', `/fashion/styles/${ids.style}/pom`, {
      points: [
        { code: 'A', name: 'Dài áo từ HPS', tolCm: 1, isKey: true, values: { S: 62, M: 64, L: 66 } },
        { code: 'B', name: '1/2 rộng ngực', tolCm: 1, isKey: true, values: { S: 50, M: 52, L: 54 } },
      ],
    });
    expect(pom).toHaveLength(2);
    expect(pom[0].values.M).toBe(64);
    ids.pomA = pom[0].id;
  });
  it('BR-04 tech pack: phiên bản + file đính kèm, tải lại đúng nội dung', async () => {
    const v = await c.ok<any>('POST', `/fashion/styles/${ids.style}/versions`, { version: 'v1.0', note: 'Bản gửi xưởng' });
    const up = await c.req('POST', `/fashion/styles/${ids.style}/files?fileName=techpack.pdf&mime=application/pdf&versionId=${v.id}`, Buffer.from('%PDF-1.4 demo'), {
      'content-type': 'application/octet-stream',
    });
    expect(up.statusCode).toBe(200);
    const f = await c.get(`/fashion/files/${up.json().id}`);
    expect(f.body).toBe('%PDF-1.4 demo');
    const bad = await c.req('POST', `/fashion/styles/${ids.style}/files?fileName=virus.exe`, Buffer.from('MZ'), { 'content-type': 'application/octet-stream' });
    expect(bad.statusCode).toBe(422);
  });
});

describe('Lô sản xuất', () => {
  it('BR-08 tạo lô: vật tư và chi phí dự kiến theo định mức × số lượng', async () => {
    const s = await c.ok<any>('GET', `/fashion/styles/${ids.style}`);
    ids.wS = sku(s, 'TEE01-WHT-S');
    ids.wM = sku(s, 'TEE01-WHT-M');
    ids.bL = sku(s, 'TEE01-BLK-L');
    const sup = await c.ok<any>('POST', '/suppliers', { name: 'Xưởng may Demo', active: true });
    ids.batch = (
      await c.ok<any>('POST', '/fashion/batches', {
        styleId: ids.style,
        factoryId: sup.id,
        lines: [
          { productId: ids.wS, qty: 10 },
          { productId: ids.wM, qty: 20 },
          { productId: ids.bL, qty: 10 },
        ],
      })
    ).id;
    const b = await c.ok<any>('GET', `/fashion/batches/${ids.batch}`);
    expect(b.batchNo).toMatch(/^LSX-/);
    expect(b.qtyPlanned).toBe(40);
    expect(b.materials.find((m: any) => m.materialId === ids.fabric).plannedQtyMilli).toBe(21_000);
    expect(b.materials.find((m: any) => m.materialId === ids.label).plannedQtyMilli).toBe(40_000);
    expect(b.costs).toEqual([{ name: 'Công may CM', amountMinor: 2_000_000, vatApplies: true }]);
    // R&D theo tỷ lệ: 600.000 × 40 cái ÷ 40 dự kiến (không vượt phần chưa phân bổ)
    expect(b.rndAllocMinor).toBe(600_000);
    expect(b.stages.length).toBeGreaterThanOrEqual(1);
    await c.ok('PUT', `/fashion/batches/${ids.batch}/stages/1`, { status: 'done' });
    expect((await c.ok<any>('GET', `/fashion/batches/${ids.batch}`)).status).toBe('in_progress');
  });
  it('BR-09 nhận lô: trừ vật tư, cộng thành phẩm đạt QC, giá vốn thật / SP', async () => {
    const r = await c.ok<any>('POST', `/fashion/batches/${ids.batch}/receive`, {
      lines: [
        { productId: ids.wS, passed: 10, defect: 0 },
        { productId: ids.wM, passed: 19, defect: 1 },
        { productId: ids.bL, passed: 10, defect: 0 },
      ],
      measures: [
        { pointId: ids.pomA, size: 'M', measuredCm: 64.5 },
        { pointId: ids.pomA, size: 'S', measuredCm: 60 },
      ],
    });
    // vật tư 21m × 80.000 + 40 × 1.000 = 1.720.000; công 2.000.000; VAT 8% × 3.720.000 = 297.600; R&D 600.000
    expect(r.materialMinor).toBe(1_720_000);
    expect(r.vatMinor).toBe(297_600);
    expect(r.totalMinor).toBe(4_617_600);
    expect(r.qtyPassed).toBe(39);
    expect(r.unitCostMinor).toBe(118_400);
    expect(r.qcOutCount).toBe(1);
    expect(await materialQty(ids.fabric)).toBe(79_000);
    expect(await materialQty(ids.label)).toBe(460_000);
    expect(await stockOf(ids.wM)).toBe(19);
    expect(await avgOf(ids.wM)).toBe(118_400);
    const s = await c.ok<any>('GET', `/fashion/styles/${ids.style}`);
    expect(s.rndAmortizedMinor).toBe(600_000);
    // lô đã nhận thì khóa
    const again = await c.post(`/fashion/batches/${ids.batch}/receive`, { lines: [{ productId: ids.wS, passed: 1, defect: 0 }] });
    expect(again.statusCode).toBe(409);
  });
  it('BR-10 thiếu vật tư thì không nhận được lô, kho không đổi', async () => {
    const b = await c.ok<any>('POST', '/fashion/batches', { styleId: ids.style, lines: [{ productId: ids.bL, qty: 200 }] });
    const r = await c.post(`/fashion/batches/${b.id}/receive`, { lines: [{ productId: ids.bL, passed: 200, defect: 0 }] });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('MATERIAL_SHORTAGE');
    expect(await materialQty(ids.fabric)).toBe(79_000);
    expect(await stockOf(ids.bL)).toBe(10);
    // R&D đã phân bổ hết ở lô trước thì lô sau không nhận thêm
    expect((await c.ok<any>('GET', `/fashion/batches/${b.id}`)).rndAllocMinor).toBe(0);
    await c.ok('POST', `/fashion/batches/${b.id}/cancel`);
  });
  it('BR-08 R&D chia theo tỷ lệ số lượng lô ÷ số lượng dự kiến, không vượt phần còn lại', async () => {
    const st = await c.ok<any>('POST', '/fashion/styles', { code: 'RND01', name: 'Mẫu R&D demo', sizes: ['M'], retailPriceMinor: 300_000, rndCostMinor: 1_000_000, plannedQty: 100, colorways: [{ code: 'BLK', name: 'Đen' }] });
    const s = await c.ok<any>('GET', `/fashion/styles/${st.id}`);
    const pid = s.variants[0].productId;
    const b1 = await c.ok<any>('POST', '/fashion/batches', { styleId: st.id, lines: [{ productId: pid, qty: 30 }] });
    expect((await c.ok<any>('GET', `/fashion/batches/${b1.id}`)).rndAllocMinor).toBe(300_000);
    const b2 = await c.ok<any>('POST', '/fashion/batches', { styleId: st.id, lines: [{ productId: pid, qty: 150 }] });
    expect((await c.ok<any>('GET', `/fashion/batches/${b2.id}`)).rndAllocMinor).toBe(1_000_000);
    // nhận lô 2 trước (gánh hết R&D) thì lô 1 nhận sau không còn R&D để tính
    await c.ok('POST', `/fashion/batches/${b2.id}/replan`);
    const r2 = await c.ok<any>('POST', `/fashion/batches/${b2.id}/receive`, { lines: [{ productId: pid, passed: 150, defect: 0 }] });
    expect(r2.rndMinor).toBe(1_000_000);
    const r1 = await c.ok<any>('POST', `/fashion/batches/${b1.id}/receive`, { lines: [{ productId: pid, passed: 30, defect: 0 }] });
    expect(r1.rndMinor).toBe(0);
    expect((await c.ok<any>('GET', `/fashion/styles/${st.id}`)).rndAmortizedMinor).toBe(1_000_000);
  });
});

describe('Đơn hàng online', () => {
  it('BR-20 đơn mới chưa trừ kho; chốt đơn trừ kho theo giá vốn bình quân', async () => {
    const o = await order({ orderType: 'normal', items: [{ productId: ids.wM, qty: 2 }, { productId: ids.bL, qty: 1 }], shipFeeMinor: 30_000, paymentStatus: 'unpaid' });
    expect(o.orderNo).toMatch(/^DH-/);
    expect(await stockOf(ids.wM)).toBe(19);
    const d = await c.ok<any>('POST', `/fashion/orders/${o.id}/status`, { status: 'confirmed' });
    expect(d.subtotalMinor).toBe(1_050_000);
    expect(d.totalMinor).toBe(1_080_000);
    expect(d.cogsMinor).toBe(3 * 118_400);
    expect(await stockOf(ids.wM)).toBe(17);
    expect(await stockOf(ids.bL)).toBe(9);
    ids.normal = o.id;
  });
  it('BR-21 hủy / hoàn đơn đã chốt: phải có lý do, cộng lại kho đúng giá vốn', async () => {
    const no = await c.post(`/fashion/orders/${ids.normal}/status`, { status: 'cancelled' });
    expect(no.statusCode).toBe(422);
    await c.ok('POST', `/fashion/orders/${ids.normal}/status`, { status: 'shipping' });
    await c.ok('POST', `/fashion/orders/${ids.normal}/status`, { status: 'done' });
    const d = await c.ok<any>('POST', `/fashion/orders/${ids.normal}/status`, { status: 'cancelled', reason: 'Khách hoàn hàng' });
    expect(d.status).toBe('cancelled');
    expect(await stockOf(ids.wM)).toBe(19);
    expect(await stockOf(ids.bL)).toBe(10);
    expect(await avgOf(ids.wM)).toBe(118_400);
    const back = await c.post(`/fashion/orders/${ids.normal}/status`, { status: 'confirmed' });
    expect(back.statusCode).toBe(409);
  });
  it('BR-22 không đủ hàng thì không chốt được đơn', async () => {
    const o = await order({ orderType: 'normal', items: [{ productId: ids.bL, qty: 11 }] });
    const r = await c.post(`/fashion/orders/${o.id}/status`, { status: 'confirmed' });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('OUT_OF_STOCK');
    expect(await stockOf(ids.bL)).toBe(10);
    await c.ok('POST', `/fashion/orders/${o.id}/status`, { status: 'cancelled' });
  });
  it('BR-23 pre-order: giảm giá theo drop, suất đánh số, hết suất thì chặn, hủy thì trả suất', async () => {
    ids.drop = (
      await c.ok<any>('POST', '/fashion/drops', {
        code: 'd1',
        name: 'Drop Demo 1',
        preorderSlots: 2,
        preorderDiscountBp: 1000,
        styles: [{ styleId: ids.style, retailPriceMinor: 350_000, plannedQty: 40 }],
        costs: [{ group: 'ads', name: 'Quảng cáo', budgetMinor: 2_000_000, actualMinor: 1_000_000 }],
      })
    ).id;
    const p1 = await order({ orderType: 'preorder', dropId: ids.drop, items: [{ productId: ids.wM, qty: 1 }], confirm: true, paymentStatus: 'paid' });
    const p2 = await order({ orderType: 'preorder', dropId: ids.drop, items: [{ productId: ids.wS, qty: 1 }] });
    const d1 = await c.ok<any>('GET', `/fashion/orders/${p1.id}`);
    expect(d1.preorderNo).toBe(1);
    expect(d1.items[0].unitPriceMinor).toBe(315_000);
    expect(d1.paidMinor).toBe(315_000);
    expect((await c.ok<any>('GET', `/fashion/orders/${p2.id}`)).preorderNo).toBe(2);
    const full = await c.post('/fashion/orders', { orderType: 'preorder', channel: 'facebook', customerName: 'Khách 3', dropId: ids.drop, items: [{ productId: ids.wS, qty: 1 }] });
    expect(full.statusCode).toBe(409);
    expect(full.json().code).toBe('PREORDER_FULL');
    let drop = await c.ok<any>('GET', `/fashion/drops/${ids.drop}`);
    expect(drop.preorderRemaining).toBe(0);
    await c.ok('POST', `/fashion/orders/${p1.id}/status`, { status: 'cancelled', reason: 'Khách đổi ý' });
    drop = await c.ok<any>('GET', `/fashion/drops/${ids.drop}`);
    expect(drop.preorderRemaining).toBe(1);
    const p3 = await order({ orderType: 'preorder', dropId: ids.drop, items: [{ productId: ids.wS, qty: 1 }] });
    expect((await c.ok<any>('GET', `/fashion/orders/${p3.id}`)).preorderNo).toBe(1);
  });
  it('BR-24 đơn tặng (seeding) giá 0 vẫn trừ kho và tính chi phí', async () => {
    const g = await order({ orderType: 'gift', items: [{ productId: ids.wS, qty: 1, unitPriceMinor: 999 }], confirm: true });
    const d = await c.ok<any>('GET', `/fashion/orders/${g.id}`);
    expect(d.totalMinor).toBe(0);
    expect(d.cogsMinor).toBe(118_400);
    expect(await stockOf(ids.wS)).toBe(9);
  });
  it('BR-25 đơn đổi size: xuất size mới, nhập lại size cũ', async () => {
    const e = await order({ orderType: 'exchange', items: [{ productId: ids.bL, qty: 1 }, { productId: ids.wM, qty: 1, direction: 'in' }], confirm: true });
    const d = await c.ok<any>('GET', `/fashion/orders/${e.id}`);
    expect(d.totalMinor).toBe(0);
    expect(await stockOf(ids.bL)).toBe(9);
    expect(await stockOf(ids.wM)).toBe(20);
  });
  it('BR-26 phí sàn cho kênh Shopee / TikTok; cọc phải nhỏ hơn tổng đơn', async () => {
    const o = await order({ orderType: 'normal', channel: 'shopee', items: [{ productId: ids.wS, qty: 1 }] });
    expect((await c.ok<any>('GET', `/fashion/orders/${o.id}`)).platformFeeMinor).toBe(49_000);
    const bad = await c.post('/fashion/orders', { orderType: 'normal', channel: 'zalo', customerName: 'X', items: [{ productId: ids.wS, qty: 1 }], paymentStatus: 'deposit', paidMinor: 350_000 });
    expect(bad.statusCode).toBe(422);
    await c.ok('POST', `/fashion/orders/${o.id}/status`, { status: 'cancelled' });
  });
  it('BR-27 chỉ sửa được đơn Mới; gửi trùng Idempotency-Key không tạo đơn đôi', async () => {
    const key = { 'idempotency-key': 'dup-key-1' };
    const body = { orderType: 'normal', channel: 'zalo', customerName: 'Khách trùng', customerPhone: '0901234567', items: [{ productId: ids.wS, qty: 1 }] };
    const a = await c.ok<any>('POST', '/fashion/orders', body, key);
    const b = await c.ok<any>('POST', '/fashion/orders', body, key);
    expect(a.id).toBe(b.id);
    const upd = await c.ok<any>('PUT', `/fashion/orders/${a.id}`, { ...body, items: [{ productId: ids.wS, qty: 2 }] });
    expect(upd.subtotalMinor).toBe(700_000);
    expect(upd.customerId).toBeTruthy();
    await c.ok('POST', `/fashion/orders/${a.id}/status`, { status: 'confirmed' });
    const locked = await c.put(`/fashion/orders/${a.id}`, body);
    expect(locked.statusCode).toBe(409);
    ids.dup = a.id;
  });
});

describe('Hôm nay & drop', () => {
  it('BR-30 Hôm nay: đơn hôm nay, cần đóng gói, đang giao, COD chưa về, sắp hết, doanh thu & lãi gộp', async () => {
    const cod = await order({ orderType: 'normal', items: [{ productId: ids.bL, qty: 1 }], paymentStatus: 'cod', shipFeeMinor: 20_000, confirm: true });
    await c.ok('POST', `/fashion/orders/${cod.id}/status`, { status: 'shipping', carrier: 'GHN', trackingNo: 'DEMO123' });
    const t = await c.ok<any>('GET', '/fashion/today');
    expect(t.toPack.map((o: any) => o.id)).toContain(ids.dup);
    expect(t.shipping.map((o: any) => o.id)).toContain(cod.id);
    expect(t.codPendingMinor).toBe(370_000);
    expect(t.ordersToday.length).toBeGreaterThanOrEqual(8);
    // Sắp hết (≤ 5): các size chưa sản xuất có tồn 0
    expect(t.lowStock.some((x: any) => x.sku === 'TEE01-BLK-S')).toBe(true);
    // Doanh thu trong ngày = đơn đã chốt, chưa hủy, không tính đơn tặng:
    //   pre-order #2? (chưa chốt) — không; dup 700.000; cod 350.000; đổi size 0
    expect(t.sales.revenueMinor).toBe(1_050_000);
    expect(t.sales.giftCostMinor).toBe(118_400);
    expect(t.sales.grossProfitMinor).toBe(t.sales.revenueMinor - t.sales.cogsMinor - t.sales.giftCostMinor);
    expect(t.preorder[0].remaining).toBe(0);
    // Nhận tiền COD → hết khỏi danh sách
    await c.ok('POST', `/fashion/orders/${cod.id}/payment`, { paymentStatus: 'paid' });
    expect((await c.ok<any>('GET', '/fashion/today')).codPendingMinor).toBe(0);
  });
  it('BR-16 drop: chi phí dự toán vs thực tế, giá vốn thực sau khi nhận lô, số liệu thực tế', async () => {
    const d = await c.ok<any>('GET', `/fashion/drops/${ids.drop}`);
    expect(d.budgetTotalMinor).toBe(2_000_000);
    expect(d.appliedTotalMinor).toBe(1_000_000);
    expect(d.styles[0].cogsActualMinor).toBe(118_400);
    expect(d.styles[0].targetQty).toBe(34);
    expect(d.actual.orders).toBe(0); // đơn pre-order còn lại chưa chốt
  });
  it('BR-31 phiếu đóng gói nhiều đơn', async () => {
    const slips = await c.ok<any[]>('GET', `/fashion/packing?ids=${ids.dup}`);
    expect(slips[0].items[0].sku).toBe('TEE01-WHT-S');
  });
  it('BR-32 nhân viên không hủy được đơn đã chốt, không xem được giá vốn lô', async () => {
    await c.ok('POST', '/admin/users', { username: 'nhanvien', fullName: 'Nhân viên Demo', role: 'cashier', password: 'nhanvien123', active: true });
    const s = await Client.login(env, 'nhanvien', 'nhanvien123');
    expect((await s.get('/fashion/today')).statusCode).toBe(200);
    const r = await s.post(`/fashion/orders/${ids.dup}/status`, { status: 'cancelled', reason: 'thử' });
    expect(r.statusCode).toBe(403);
    expect((await s.post('/fashion/batches', { styleId: ids.style, lines: [{ productId: ids.wS, qty: 1 }] })).statusCode).toBe(403);
  });
  it('BR-33 API không trả giá vốn, lãi, chi phí cho nhân viên (chủ vẫn thấy)', async () => {
    const s = await Client.login(env, 'nhanvien', 'nhanvien123');
    const leak = /"[a-zA-Z]*(cost|cogs|profit|rnd|margin|markup|breakeven|roi)[a-zA-Z]*"\s*:(?!\[\])/gi; // danh sách chi phí còn lại là mảng rỗng
    const keys = (body: string) => [...body.matchAll(leak)].map((m) => m[0]).filter((k) => !k.startsWith('"shipCostMinor"'));
    for (const path of ['/fashion/today', '/fashion/styles?q=&status=', `/fashion/styles/${ids.style}`, '/fashion/materials', '/fashion/batches', `/fashion/batches/${ids.batch}`, '/fashion/drops', `/fashion/drops/${ids.drop}`, `/fashion/orders/${ids.dup}`]) {
      const r = await s.get(path);
      expect(r.statusCode, path).toBe(200);
      expect(keys(r.body), path).toEqual([]);
    }
    const order = (await s.get(`/fashion/orders/${ids.dup}`)).json();
    expect(order).toHaveProperty('shipCostMinor'); // form sửa đơn của nhân viên vẫn giữ phí ship shop chịu
    const own = await c.ok<any>('GET', `/fashion/batches/${ids.batch}`);
    expect(own.unitCostMinor).toBeGreaterThan(0);
    expect((await c.ok<any>('GET', '/fashion/today')).sales).toHaveProperty('grossProfitMinor');
  });
});

describe('Nhập từ Excel', () => {
  async function fakeWorkbook(): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const a = wb.addWorksheet('06_Ton_Kho');
    a.addRow(['DEMO BRAND — TỒN KHO']);
    a.addRow([]);
    a.addRow(['Mã Tồn Kho', 'SKU', 'Sản phẩm', 'Phối màu', 'Size', 'Nhập kho đầu kỳ (SP)', 'Cảnh báo']);
    for (const [s, name, color] of [
      ['DM-SS-01', 'Áo Demo Một', 'Kem'],
      ['DM-SS-03-NVY', 'Quần Demo', 'Navy'],
      ['DM-SS-03-GRY', 'Quần Demo', 'Xám'],
    ]) {
      for (const [size, q] of [
        ['S', 3],
        ['M', 5],
        ['L', 2],
      ] as const)
        a.addRow([`${s}-${size}`, s, name, color, size, q, '']);
    }
    a.addRow(['TỔNG TỒN KHO', null, null, null, null, 30]);
    const b = wb.addWorksheet('02_Dinh_Muc');
    b.addRow(['PHẦN A: GIÁ VỐN']);
    b.addRow(['SKU', 'Sản phẩm', 'Phối màu', 'MOQ dự kiến (SP)', 'Định mức vải chính (m/SP)', 'Đơn giá vải chính (VNĐ/đv)', 'Hao hụt (%)', 'Tiền vải chính (VNĐ)', 'Giá xưởng FOB / Công may CM (VNĐ)', 'Thuế VAT đầu vào (%)', 'TỔNG GIÁ VỐN (VNĐ)']);
    b.addRow(['DM-SS-01', 'Áo Demo Một', 'Kem', 30, 0.4, 50000, 0.05, 21000, 60000, 0.08, 0]);
    b.addRow(['DM-SS-03-NVY', 'Quần Demo', 'Navy', 30, 0.6, 70000, 0.05, 44100, 70000, 0.08, 0]);
    b.addRow(['TỔNG DROP', null, null, 60]);
    b.addRow([]);
    b.addRow(['STT', 'Tên Phụ liệu / Bao bì đặt theo MOQ', 'MOQ đặt mua (cái)', 'Đơn giá chưa VAT / cái (VNĐ)']);
    b.addRow([1, 'Túi zip demo', 300, 1500]);
    b.addRow([null, 'TỔNG PHỤ LIỆU', 300]);
    const p = wb.addWorksheet('04_Gia');
    p.addRow(['SKU', 'Sản phẩm', 'GIÁ BÁN LẺ RRP (VNĐ)']);
    p.addRow(['DM-SS-01', 'Áo Demo Một', 390000]);
    p.addRow(['DM-SS-03-NVY', 'Quần Demo', 450000]);
    const o = wb.addWorksheet('05_Don');
    o.addRow(['Mã Đơn', 'Ngày đặt', 'Loại đơn', 'Tên Khách & SĐT', 'Kênh bán', 'SKU', 'Size', 'SL', 'Phí ship khách trả (VNĐ)', 'Thanh toán', 'Trạng thái đơn', 'Ghi chú']);
    o.addRow(['DM-0001', new Date(Date.UTC(2026, 11, 10)), 'Launch / Thường', 'Khách Demo A — 0900000011', 'Instagram', 'DM-SS-01', 'M', 1, 30000, 'COD', 'Đã chốt', '']);
    o.addRow(['DM-0001', new Date(Date.UTC(2026, 11, 10)), 'Launch / Thường', 'Khách Demo A — 0900000011', 'Instagram', 'DM-SS-03-GRY', 'L', 1, 30000, 'COD', 'Đã chốt', '']);
    o.addRow(['DM-0002', '2026-12-11', 'Seeding Elite', 'KOL Demo — 0900000012', 'Facebook', 'DM-SS-03-NVY', 'S', 1, 0, 'Đã thanh toán đủ', 'Thành công', '']);
    o.addRow(['DM-0003', '2026-12-11', 'Launch / Thường', 'Khách Demo C — 0900000013', 'Zalo', 'DM-SS-01', 'S', 1, 0, 'Chưa thanh toán', 'Hủy / Hoàn', 'mẫu']);
    o.addRow(['DM-0004', '2026-12-12', 'Launch / Thường', 'Khách Demo D', 'Shopee', 'KHONG-CO', 'M', 1, 0, 'COD', 'Mới', '']);
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  const post = (url: string, buf: Buffer) => c.req('POST', url, buf, { 'content-type': 'application/octet-stream' });

  it('BR-40 xem trước không ghi gì; nhập thật tạo mẫu, định mức, vật tư, tồn đầu kỳ, đơn nhiều dòng', async () => {
    const buf = await fakeWorkbook();
    const pv = await post('/fashion/import/preview', buf);
    expect(pv.statusCode).toBe(200);
    expect(pv.json().styles).toBe(2);
    expect((await c.ok<any[]>('GET', '/fashion/styles?q=demo')).some((s) => s.code === 'DM-SS-03')).toBe(false);

    const r = (await post('/fashion/import/commit', buf)).json();
    expect(r.sections.stock).toBe(9);
    expect(r.styles).toBe(2);
    expect(r.openingQty).toBe(30);
    expect(r.orders).toBe(3);
    expect(r.errors).toHaveLength(1); // DM-0004 mã không có
    const styles = await c.ok<any[]>('GET', '/fashion/styles');
    const quan = styles.find((s) => s.code === 'DM-SS-03');
    expect(quan.colorwayCount).toBe(2);
    expect(quan.retailPriceMinor).toBe(450_000);
    const q = await c.ok<any>('GET', `/fashion/styles/${quan.id}`);
    expect(q.variants.map((v: any) => v.sku)).toContain('DM-SS-03-NVY-S');
    expect(q.bom.find((l: any) => l.lineType === 'material').qtyMilli).toBe(600);
    expect(q.bom.find((l: any) => l.lineType === 'cost').unitCostMinor).toBe(70_000);
    const ao = await c.ok<any>('GET', `/fashion/styles/${styles.find((s) => s.code === 'DM-SS-01').id}`);
    expect(ao.variants[0].sku).toBe('DM-SS-01-KEM-S');
    // Tồn: GRY-L 2 − đơn DM-0001 1 = 1; NVY-S 3 − đơn tặng 1 = 2; áo S 3 (đơn hủy không trừ)
    const stock = (s: any, k: string) => s.variants.find((v: any) => v.sku === k).qtyOnHand;
    expect(stock(q, 'DM-SS-03-GRY-L')).toBe(1);
    expect(stock(q, 'DM-SS-03-NVY-S')).toBe(2);
    expect(stock(ao, 'DM-SS-01-KEM-S')).toBe(3);
    expect(stock(ao, 'DM-SS-01-KEM-M')).toBe(4);
    const list = await c.ok<any>('GET', '/fashion/orders?q=Demo A');
    expect(list.items[0].itemCount).toBe(2);
    expect(list.items[0].status).toBe('confirmed');
    expect(list.items[0].paymentStatus).toBe('cod');
    expect((await c.ok<any[]>('GET', '/fashion/materials')).some((m) => m.name === 'Túi zip demo' && m.moqMilli === 300_000)).toBe(true);

    // Nhập lại cùng file: không nhân đôi tồn và đơn
    const again = (await post('/fashion/import/commit', buf)).json();
    expect(again.orders).toBe(0);
    expect(again.openingQty).toBe(0);
    const q2 = await c.ok<any>('GET', `/fashion/styles/${quan.id}`);
    expect(stock(q2, 'DM-SS-03-GRY-L')).toBe(1);
  });
  it('BR-41 file mẫu tải về đọc lại được', async () => {
    const t = await c.get('/fashion/import/template');
    expect(t.statusCode).toBe(200);
    const pv = (await post('/fashion/import/preview', t.rawPayload)).json();
    expect(pv.styles).toBe(1);
    expect(pv.orders).toBe(1);
  });
});
