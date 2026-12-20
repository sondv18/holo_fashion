// SPDX-License-Identifier: GPL-3.0-or-later
// Nhập Excel: giờ ghi trong file là giờ cửa hàng, không phải UTC (trước đây đơn đặt 23:30 bị đẩy sang 6:30 sáng hôm sau).
import { describe, expect, it } from 'vitest';
import { businessDate, formatDateTime } from '@fashion/shared';
import { sheetTimeToEpoch } from '../apps/server/src/application/fashion/importer.ts';

const TZ = 'Asia/Ho_Chi_Minh';

describe('nhập Excel: ngày giờ theo múi giờ cửa hàng', () => {
  it('ô ngày giờ (Date của ExcelJS) giữ đúng giờ ghi trong file', () => {
    const cell = new Date(Date.UTC(2026, 11, 20, 23, 30)); // file ghi 20/12/2026 23:30
    const at = sheetTimeToEpoch(cell, TZ)!;
    expect(businessDate(at, TZ)).toBe('20261220');
    expect(formatDateTime(at, TZ)).toContain('23:30');
  });
  it('số ngày kiểu Excel (serial) cũng vậy', () => {
    const serial = 46376 + 0.25; // 20/12/2026 06:00
    const at = sheetTimeToEpoch(serial, TZ)!;
    expect(businessDate(at, TZ)).toBe('20261220');
    expect(formatDateTime(at, TZ)).toContain('06:00');
  });
  it('chuỗi chỉ có ngày → 10:00 sáng giờ cửa hàng', () => {
    for (const s of ['2026-12-20', '20/12/2026']) {
      const at = sheetTimeToEpoch(s, TZ)!;
      expect(businessDate(at, TZ)).toBe('20261220');
      expect(formatDateTime(at, TZ)).toContain('10:00');
    }
    expect(sheetTimeToEpoch('không phải ngày', TZ)).toBeUndefined();
    expect(sheetTimeToEpoch(null, TZ)).toBeUndefined();
  });
});
