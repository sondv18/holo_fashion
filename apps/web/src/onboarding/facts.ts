// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ kiện cho checklist người mới, đọc từ API có sẵn (chỉ GET, không sửa server).
// Mỗi dữ kiện đọc riêng: lỗi/thiếu quyền => undefined (coi như chưa biết, việc đó chưa đánh dấu).
import { apiGet } from './adapter.ts';
import type { Facts, Viewer } from './types.ts';

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

const nonEmpty = (x: unknown): boolean | undefined => (Array.isArray(x) ? x.length > 0 : undefined);

export async function loadFacts(v: Viewer): Promise<Facts> {
  const has = (p: string) => v.permissions.includes(p);
  const read = has('fashion.read');
  const [settings, styles, batches, drops, orders] = await Promise.all([
    safe(() => apiGet<{ phone?: string | null; address?: string | null }>('/settings')),
    read ? safe(() => apiGet<unknown[]>('/fashion/styles?q=&status=')) : undefined,
    read ? safe(() => apiGet<unknown[]>('/fashion/batches?status=received')) : undefined,
    read ? safe(() => apiGet<unknown[]>('/fashion/drops')) : undefined,
    has('orders.manage') ? safe(() => apiGet<{ total: number }>('/fashion/orders?limit=1')) : undefined,
  ]);
  return {
    storeInfo: settings ? !!(settings.phone?.trim() || settings.address?.trim()) : undefined,
    hasStyle: nonEmpty(styles),
    hasReceivedBatch: nonEmpty(batches),
    hasDrop: nonEmpty(drops),
    hasOrder: orders ? orders.total > 0 : undefined,
  };
}
