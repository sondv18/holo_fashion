// SPDX-License-Identifier: GPL-3.0-or-later
// Tiền / số lượng bằng 0 không được hiện "-0 ₫" / "-0" (vd. lãi = -0 sau khi làm tròn, chênh lệch kiểm kê -0).
import { describe, expect, it } from 'vitest';
import { formatMoney, formatNumber, formatQty } from '@fashion/shared';

describe('định dạng số 0 không mang dấu âm', () => {
  it('tiền', () => {
    expect(formatMoney(-0)).toBe('0 ₫');
    expect(formatMoney(Math.round(-0.4))).toBe('0 ₫');
    expect(formatMoney(-0.4)).toBe('0 ₫');
    expect(formatMoney(-1500)).toBe('-1.500 ₫');
  });
  it('số và số lượng', () => {
    expect(formatNumber(-0)).toBe('0');
    expect(formatQty(-0)).toBe('0');
    expect(formatQty(-1500)).toBe('-1,5');
    expect(formatQty(2000)).toBe('2');
  });
});

describe('phần trăm (biên lãi, tỷ lệ bán hết) không hiện "-0%"', async () => {
  const { pct, qtyNum } = await import('../apps/web/src/lib/fashion.ts');
  it('làm tròn về 0', () => {
    expect(pct(-3)).toBe('0%');
    expect(pct(-0)).toBe('0%');
    expect(pct(-1250)).toBe('-12,5%');
    expect(qtyNum(-0)).toBe('0');
    expect(qtyNum(-0.4)).toBe('0');
  });
});
