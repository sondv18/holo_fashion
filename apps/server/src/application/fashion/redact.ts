// SPDX-License-Identifier: GPL-3.0-or-later
// Giá vốn, lãi, chi phí, R&D chỉ dành cho người có quyền xem báo cáo (reports.view). Giao diện đã ẩn các cột này với
// nhân viên; API cũng phải bỏ chúng khỏi dữ liệu trả về, không thì nhân viên vẫn đọc được qua trình duyệt.
// Giữ lại phí ship shop chịu (shipCostMinor): nhân viên nhập/sửa nó trong form đơn hàng.
const COST_KEY = /cost|cogs|profit|rnd|margin|markup|breakeven|roi|invest/i;
const KEEP = new Set(['shipCostMinor']);

export function redactCosts<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => redactCosts(x)) as T;
  if (v === null || typeof v !== 'object' || v instanceof Date || Buffer.isBuffer(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (COST_KEY.test(k) && !KEEP.has(k)) {
      // danh sách (vd. costs của lô / drop) thành mảng rỗng để giao diện vẫn duyệt được; số liệu thì bỏ hẳn
      if (Array.isArray(x)) out[k] = [];
      continue;
    }
    out[k] = redactCosts(x);
  }
  return out as T;
}
