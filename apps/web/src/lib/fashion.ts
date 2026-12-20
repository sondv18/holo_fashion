// SPDX-License-Identifier: GPL-3.0-or-later
// Nhãn hiển thị cho nghiệp vụ thời trang (dịch lúc render, không ở cấp module).
import {
  BATCH_STATUS_LABEL,
  CHANNEL_LABEL,
  DROP_COST_GROUP_LABEL,
  DROP_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_TYPE_LABEL,
  PAYMENT_STATUS_LABEL,
  STEP_STATUS_LABEL,
  STYLE_STATUS_LABEL,
} from '@fashion/shared';
import { t } from './i18n.ts';

const pick = (m: Record<string, string>) => (k: string | null | undefined) => (k ? t(m[k] ?? k) : '');
export const orderStatusLabel = pick(ORDER_STATUS_LABEL);
export const orderTypeLabel = pick(ORDER_TYPE_LABEL);
export const channelLabel = pick(CHANNEL_LABEL);
export const paymentLabel = pick(PAYMENT_STATUS_LABEL);
export const batchStatusLabel = pick(BATCH_STATUS_LABEL);
export const dropStatusLabel = pick(DROP_STATUS_LABEL);
export const costGroupLabel = pick(DROP_COST_GROUP_LABEL);
export const stepStatusLabel = pick(STEP_STATUS_LABEL);
export const styleStatusLabel = pick(STYLE_STATUS_LABEL);

export const ORDER_STATUS_COLOR: Record<string, 'slate' | 'green' | 'red' | 'amber' | 'blue'> = {
  new: 'amber',
  confirmed: 'blue',
  shipping: 'blue',
  done: 'green',
  cancelled: 'red',
};
export const PAYMENT_COLOR: Record<string, 'slate' | 'green' | 'red' | 'amber' | 'blue'> = { unpaid: 'red', deposit: 'amber', paid: 'green', cod: 'slate' };

/** % từ basis points, 1 chữ số thập phân. */
export const pct = (bp: number | null | undefined) => (bp === null || bp === undefined ? '—' : `${(bp / 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, signDisplay: 'negative' })}%`);
/** Số lượng (đơn vị cơ sở milli) dạng số thường. */
export const qtyNum = (milli: number) => ((milli || 0) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3, signDisplay: 'negative' });
/** Chuỗi số người dùng gõ ("0,35" hoặc "0.35") → số. */
export function parseDec(s: string): number | null {
  const v = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
