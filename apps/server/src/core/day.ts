// SPDX-License-Identifier: GPL-3.0-or-later
/** 'YYYYMMDD' theo giờ máy (giờ Việt Nam trên máy cửa hàng), không theo UTC: trước 7:00 sáng không lệch về hôm qua. */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
