// SPDX-License-Identifier: GPL-3.0-or-later
// Hộp thoại tạo / sửa đơn online và xem chi tiết đơn (dùng ở màn Đơn online và Hôm nay).
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { CHANNELS, ORDER_TRANSITIONS, ORDER_TYPES, PAYMENT_STATUSES, PLATFORM_CHANNELS, percentOf, type OrderStatus } from '@fashion/shared';
import { api, errMsg, newIdemKey } from '../lib/api.ts';
import { toast, useApp } from '../lib/store.ts';
import { t } from '../lib/i18n.ts';
import { dt, money } from '../lib/format.ts';
import { printUrl } from '../lib/print.ts';
import { ORDER_STATUS_COLOR, PAYMENT_COLOR, channelLabel, orderStatusLabel, orderTypeLabel, paymentLabel } from '../lib/fashion.ts';
import { Badge, Button, Checkbox, Field, Input, Modal, MoneyInput, Select, Textarea, cx } from './ui.tsx';
import { confirmDialog } from './dialogs.tsx';

interface Line {
  productId: string;
  sku: string;
  name: string;
  priceMinor: number;
  stock: number;
  qty: number;
  unitPriceMinor: number | null;
  direction: 'out' | 'in';
}

export function printPacking(ids: string[]) {
  if (ids.length) void printUrl(`/print/packing?ids=${ids.join(',')}`);
}

function ProductPicker({ onPick }: { onPick: (p: any) => void }) {
  const [q, setQ] = useState('');
  const res = useQuery({ queryKey: ['sellable', q], queryFn: () => api.get<any[]>(`/fashion/sellable?q=${encodeURIComponent(q)}`), enabled: q.trim().length >= 1 });
  return (
    <div className="relative">
      <Input placeholder={t('Gõ mã kho hoặc tên mẫu để thêm…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim() && (res.data?.length ?? 0) > 0 && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {res.data!.map((p) => (
            <button
              key={p.productId}
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100"
              onClick={() => {
                onPick(p);
                setQ('');
              }}
            >
              <span>
                <span className="font-mono text-xs">{p.sku}</span> · {p.name}
              </span>
              <span className={cx('shrink-0 text-xs', p.qty <= 0 ? 'text-red-600' : 'text-slate-500')}>
                {t('Tồn {n}', { n: p.qty })} · {money(p.priceMinor)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderEditor({ order, onClose, onSaved }: { order?: any | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const qc = useQueryClient();
  const drops = useQuery({ queryKey: ['drops'], queryFn: () => api.get<any[]>('/fashion/drops') });
  const [idem] = useState(newIdemKey);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => ({
    orderType: order?.orderType ?? 'normal',
    channel: order?.channel ?? 'instagram',
    dropId: order?.dropId ?? '',
    customerName: order?.customerName ?? '',
    customerPhone: order?.customerPhone ?? '',
    shipAddress: order?.shipAddress ?? '',
    discountMinor: order?.discountMinor ?? 0,
    shipFeeMinor: order?.shipFeeMinor ?? 0,
    shipCostMinor: order?.shipCostMinor ?? 0,
    paymentStatus: order?.paymentStatus ?? 'unpaid',
    paidMinor: order?.paidMinor ?? 0,
    carrier: order?.carrier ?? '',
    trackingNo: order?.trackingNo ?? '',
    note: order?.note ?? '',
    confirm: false,
  }));
  const [lines, setLines] = useState<Line[]>(
    () =>
      order?.items?.map((i: any) => ({
        productId: i.productId,
        sku: i.sku,
        name: i.name,
        priceMinor: i.listPriceMinor,
        stock: 0,
        qty: i.qty,
        unitPriceMinor: order.orderType === 'normal' && i.unitPriceMinor !== i.listPriceMinor ? i.unitPriceMinor : null,
        direction: i.direction,
      })) ?? [],
  );
  const openDrops = (drops.data ?? []).filter((d) => d.status !== 'closed' || d.id === f.dropId);
  const drop = (drops.data ?? []).find((d) => d.id === f.dropId);
  useEffect(() => {
    if (f.orderType === 'preorder' && !f.dropId) {
      const d = openDrops.find((x) => x.preorderSlots > 0);
      if (d) setF((v) => ({ ...v, dropId: d.id }));
    }
  }, [f.orderType, drops.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const dropDetail = useQuery({ queryKey: ['drop', f.dropId], queryFn: () => api.get<any>(`/fashion/drops/${f.dropId}`), enabled: !!f.dropId });
  const unitOf = (l: Line) => {
    if (l.direction === 'in' || f.orderType === 'gift') return 0;
    if (f.orderType === 'preorder') return l.priceMinor - percentOf(l.priceMinor, dropDetail.data?.preorderDiscountBp ?? 0);
    if (f.orderType === 'exchange') return l.unitPriceMinor ?? 0;
    return l.unitPriceMinor ?? l.priceMinor;
  };
  const subtotal = lines.reduce((a, l) => a + (l.direction === 'out' ? unitOf(l) * l.qty : 0), 0);
  const total = Math.max(0, subtotal - f.discountMinor) + f.shipFeeMinor;
  const fee = PLATFORM_CHANNELS.includes(f.channel) ? percentOf(Math.max(0, subtotal - f.discountMinor), drop ? (dropDetail.data?.platformFeeBp ?? 0) : 1400) : 0;
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const valid = f.customerName.trim() && lines.length > 0 && (f.orderType !== 'preorder' || f.dropId);

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        ...f,
        dropId: f.dropId || null,
        customerPhone: f.customerPhone || null,
        shipAddress: f.shipAddress || null,
        carrier: f.carrier || null,
        trackingNo: f.trackingNo || null,
        note: f.note || null,
        items: lines.map((l) => ({ productId: l.productId, qty: l.qty, direction: l.direction, unitPriceMinor: f.orderType === 'normal' || f.orderType === 'exchange' ? l.unitPriceMinor : null })),
      };
      let id = order?.id as string | undefined;
      if (id) await api.put(`/fashion/orders/${id}`, body);
      else id = (await api.post<any>('/fashion/orders', body, { headers: { 'Idempotency-Key': idem } })).id;
      toast(t('Đã lưu đơn'));
      void qc.invalidateQueries({ queryKey: ['orders'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
      void qc.invalidateQueries({ queryKey: ['order'] });
      onSaved?.(id!);
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={order ? t('Sửa đơn {no}', { no: order.orderNo }) : t('Đơn mới')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Checkbox checked={f.confirm} onChange={(v) => set({ confirm: v })} label={t('Chốt đơn ngay (trừ kho)')} />
          <Button onClick={() => void save()} loading={busy} disabled={!valid}>
            {t('Lưu đơn')}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 md:grid-cols-4">
        <Field label={t('Loại đơn')}>
          <Select value={f.orderType} onChange={(e) => set({ orderType: e.target.value })} disabled={!!order && (order.orderType === 'preorder')}>
            {ORDER_TYPES.map((x) => (
              <option key={x} value={x}>
                {orderTypeLabel(x)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Kênh bán')}>
          <Select value={f.channel} onChange={(e) => set({ channel: e.target.value })}>
            {CHANNELS.map((x) => (
              <option key={x} value={x}>
                {channelLabel(x)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={f.orderType === 'preorder' ? t('Drop *') : t('Drop')}>
          <Select value={f.dropId} onChange={(e) => set({ dropId: e.target.value })} disabled={!!order && order.orderType === 'preorder'}>
            <option value="">{t('— Không —')}</option>
            {openDrops.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name}
                {d.preorderSlots ? ` (${t('còn {n} suất', { n: d.preorderSlots - d.preorderUsed })})` : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Thanh toán')}>
          <Select value={f.paymentStatus} onChange={(e) => set({ paymentStatus: e.target.value })}>
            {PAYMENT_STATUSES.map((x) => (
              <option key={x} value={x}>
                {paymentLabel(x)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Tên khách *')}>
          <Input value={f.customerName} onChange={(e) => set({ customerName: e.target.value })} />
        </Field>
        <Field label={t('Số điện thoại')}>
          <Input value={f.customerPhone} onChange={(e) => set({ customerPhone: e.target.value })} />
        </Field>
        <Field label={t('Địa chỉ giao')} className="md:col-span-2">
          <Input value={f.shipAddress} onChange={(e) => set({ shipAddress: e.target.value })} />
        </Field>
      </div>

      <div className="mt-4">
        <ProductPicker
          onPick={(p) =>
            setLines((ls) => {
              const i = ls.findIndex((l) => l.productId === p.productId && l.direction === 'out');
              if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l));
              return [...ls, { productId: p.productId, sku: p.sku, name: p.name, priceMinor: p.priceMinor, stock: p.qty, qty: 1, unitPriceMinor: null, direction: 'out' }];
            })
          }
        />
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="py-1">{t('Mã kho')}</th>
              <th>{t('SL')}</th>
              <th className="text-right">{t('Đơn giá')}</th>
              <th className="text-right">{t('Thành tiền')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1.5">
                  <div className="font-mono text-xs">{l.sku}</div>
                  <div className="text-xs text-slate-500">{l.name}</div>
                  {f.orderType === 'exchange' && (
                    <Select className="mt-1 h-8 w-44 text-xs" value={l.direction} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, direction: e.target.value as 'out' | 'in' } : x)))}>
                      <option value="out">{t('Gửi cho khách')}</option>
                      <option value="in">{t('Khách trả lại')}</option>
                    </Select>
                  )}
                </td>
                <td>
                  <Input type="number" min={1} className="h-8 w-20" value={l.qty} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} />
                </td>
                <td className="text-right">
                  {f.orderType === 'normal' && l.direction === 'out' ? (
                    <MoneyInput className="h-8 w-32 text-right" value={l.unitPriceMinor ?? l.priceMinor} onChange={(v) => setLines(lines.map((x, k) => (k === i ? { ...x, unitPriceMinor: v === l.priceMinor ? null : v } : x)))} />
                  ) : (
                    <span className="tabular">{money(unitOf(l))}</span>
                  )}
                </td>
                <td className="tabular text-right">{l.direction === 'in' ? <span className="text-xs text-slate-500">{t('nhập lại kho')}</span> : money(unitOf(l) * l.qty)}</td>
                <td className="text-right">
                  <button type="button" className="p-1 text-slate-400 hover:text-red-600" onClick={() => setLines(lines.filter((_, k) => k !== i))} aria-label={t('Xóa dòng')}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {!lines.length && (
              <tr>
                <td colSpan={5} className="py-4 text-center text-slate-400">
                  {t('Chưa có hàng trong đơn')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-4">
        <Field label={t('Giảm giá thêm')}>
          <MoneyInput value={f.discountMinor} onChange={(v) => set({ discountMinor: v ?? 0 })} />
        </Field>
        <Field label={t('Phí ship khách trả')}>
          <MoneyInput value={f.shipFeeMinor} onChange={(v) => set({ shipFeeMinor: v ?? 0 })} />
        </Field>
        <Field label={t('Ship shop chịu')} hint={t('Chi phí, không tính vào tiền thu khách')}>
          <MoneyInput value={f.shipCostMinor} onChange={(v) => set({ shipCostMinor: v ?? 0 })} />
        </Field>
        {f.paymentStatus === 'deposit' ? (
          <Field label={t('Tiền cọc')}>
            <MoneyInput value={f.paidMinor} onChange={(v) => set({ paidMinor: v ?? 0 })} />
          </Field>
        ) : (
          <div />
        )}
        <Field label={t('Đơn vị vận chuyển')}>
          <Input value={f.carrier} onChange={(e) => set({ carrier: e.target.value })} />
        </Field>
        <Field label={t('Mã vận đơn')}>
          <Input value={f.trackingNo} onChange={(e) => set({ trackingNo: e.target.value })} />
        </Field>
        <Field label={t('Ghi chú / tư vấn size')} className="md:col-span-2">
          <Textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm">
        <span>
          {t('Tiền hàng')}: <b className="tabular">{money(subtotal)}</b>
        </span>
        {fee > 0 && (
          <span className="text-slate-500">
            {t('Phí sàn (ước tính)')}: <span className="tabular">{money(fee)}</span>
          </span>
        )}
        <span className="text-base">
          {t('Tổng thu khách')}: <b className="tabular">{money(total)}</b>
        </span>
      </div>
    </Modal>
  );
}

export function OrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const o = useQuery({ queryKey: ['order', id], queryFn: () => api.get<any>(`/fashion/orders/${id}`) });
  const [edit, setEdit] = useState(false);
  const [ship, setShip] = useState<{ carrier: string; trackingNo: string } | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['order', id] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
    void qc.invalidateQueries({ queryKey: ['today'] });
  };
  const go = async (status: OrderStatus, extra: Record<string, unknown> = {}) => {
    try {
      let reason: string | null = null;
      if (status === 'cancelled') {
        if (o.data.status !== 'new') {
          reason = window.prompt(t('Lý do hủy / hoàn đơn (bắt buộc):'))?.trim() || null;
          if (!reason) return;
        } else if (!(await confirmDialog(t('Hủy đơn?'), t('Đơn sẽ chuyển sang Hủy / Hoàn.'), t('Hủy đơn'), true))) return;
      }
      await api.post(`/fashion/orders/${id}/status`, { status, reason, ...extra });
      toast(t('Đã chuyển sang "{s}"', { s: orderStatusLabel(status) }));
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const pay = async (paymentStatus: string) => {
    try {
      await api.post(`/fashion/orders/${id}/payment`, { paymentStatus });
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const d = o.data;
  const items = useMemo(() => d?.items ?? [], [d]);
  if (!d) return null;
  const next = ORDER_TRANSITIONS[d.status as OrderStatus];
  return (
    <>
      <Modal
        open
        size="lg"
        onClose={onClose}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {d.orderNo} <Badge color={ORDER_STATUS_COLOR[d.status]}>{orderStatusLabel(d.status)}</Badge>
            <Badge color={PAYMENT_COLOR[d.paymentStatus]}>{paymentLabel(d.paymentStatus)}</Badge>
          </span>
        }
        footer={
          <div data-tour="order-actions" className="flex w-full flex-wrap gap-2">
            {d.status === 'new' && (
              <Button variant="secondary" onClick={() => setEdit(true)}>
                {t('Sửa')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => printPacking([d.id])}>
              <Printer size={16} /> {t('In phiếu đóng gói')}
            </Button>
            <div className="ml-auto flex flex-wrap gap-2">
              {next.includes('confirmed') && <Button onClick={() => void go('confirmed')}>{t('Chốt đơn')}</Button>}
              {next.includes('shipping') && <Button onClick={() => setShip({ carrier: d.carrier ?? '', trackingNo: d.trackingNo ?? '' })}>{t('Giao đi')}</Button>}
              {next.includes('done') && (
                <Button variant="secondary" onClick={() => void go('done')}>
                  {t('Thành công')}
                </Button>
              )}
              {next.includes('cancelled') && (d.status === 'new' || can('orders.cancel')) && (
                <Button variant="danger" onClick={() => void go('cancelled')}>
                  {d.status === 'new' ? t('Hủy đơn') : t('Hủy / hoàn')}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="grid gap-2 text-sm md:grid-cols-2">
          <div>
            <div className="font-semibold">{d.customerName}</div>
            <div>{d.customerPhone}</div>
            <div className="text-slate-600">{d.shipAddress}</div>
          </div>
          <div className="space-y-0.5 md:text-right">
            <div>
              {orderTypeLabel(d.orderType)} · {channelLabel(d.channel)}
              {d.dropName ? ` · ${d.dropName}` : ''}
            </div>
            {d.preorderNo && (
              <div className="font-semibold text-brand-700">
                {t('Suất pre-order #{n}/{m}', { n: String(d.preorderNo).padStart(2, '0'), m: d.preorderSlots })}
              </div>
            )}
            <div className="text-slate-500">{t('Đặt lúc {at}', { at: dt(d.orderedAt) })}</div>
            {d.trackingNo && <div>{t('Vận đơn: {c} {no}', { c: d.carrier ?? '', no: d.trackingNo })}</div>}
          </div>
        </div>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {items.map((i: any) => (
              <tr key={i.id} className="border-t border-slate-100">
                <td className="py-1.5">
                  <span className="font-mono text-xs">{i.sku}</span>
                  {i.direction === 'in' && <Badge color="amber">{t('Khách trả lại')}</Badge>}
                  <div className="text-xs text-slate-500">{i.name}</div>
                </td>
                <td className="text-right">×{i.qty}</td>
                <td className="tabular text-right">{money(i.unitPriceMinor)}</td>
                <td className="tabular text-right">{money(i.lineTotalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 space-y-0.5 text-right text-sm">
          <div>
            {t('Tiền hàng')}: <span className="tabular">{money(d.subtotalMinor)}</span>
          </div>
          {d.discountMinor > 0 && (
            <div>
              {t('Giảm giá')}: <span className="tabular">-{money(d.discountMinor)}</span>
            </div>
          )}
          <div>
            {t('Phí ship khách trả')}: <span className="tabular">{money(d.shipFeeMinor)}</span>
          </div>
          <div className="text-base font-semibold">
            {t('Tổng thu khách')}: <span className="tabular">{money(d.totalMinor)}</span>
          </div>
          <div className="text-slate-500">
            {t('Đã thu')}: <span className="tabular">{money(d.paidMinor)}</span>
          </div>
          {d.status !== 'new' && d.status !== 'cancelled' && can('reports.view') && (
            <div className="text-slate-500">
              {t('Giá vốn {c} · phí sàn {f} · ship shop chịu {s}', { c: money(d.cogsMinor), f: money(d.platformFeeMinor), s: money(d.shipCostMinor) })}
            </div>
          )}
        </div>
        {d.note && <div className="mt-2 rounded bg-slate-50 p-2 text-sm">{d.note}</div>}
        {d.cancelReason && <div className="mt-2 text-sm text-red-700">{t('Lý do hủy: {r}', { r: d.cancelReason })}</div>}
        {d.status !== 'cancelled' && d.paymentStatus !== 'paid' && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
            <span className="text-slate-500">{t('Thanh toán:')}</span>
            <Button size="sm" variant="secondary" onClick={() => void pay('paid')}>
              {d.paymentStatus === 'cod' ? t('Đã nhận tiền COD') : t('Đã thanh toán đủ')}
            </Button>
            {d.paymentStatus !== 'cod' && (
              <Button size="sm" variant="secondary" onClick={() => void pay('cod')}>
                {t('Chuyển sang COD')}
              </Button>
            )}
          </div>
        )}
      </Modal>
      {edit && <OrderEditor order={d} onClose={() => setEdit(false)} />}
      {ship && (
        <Modal
          open
          size="sm"
          onClose={() => setShip(null)}
          title={t('Giao đi')}
          footer={
            <Button
              onClick={() => {
                void go('shipping', { carrier: ship.carrier || null, trackingNo: ship.trackingNo || null });
                setShip(null);
              }}
            >
              {t('Xác nhận đang giao')}
            </Button>
          }
        >
          <div className="space-y-3">
            <Field label={t('Đơn vị vận chuyển')}>
              <Input value={ship.carrier} onChange={(e) => setShip({ ...ship, carrier: e.target.value })} />
            </Field>
            <Field label={t('Mã vận đơn')}>
              <Input value={ship.trackingNo} onChange={(e) => setShip({ ...ship, trackingNo: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}

export function NewOrderButton({ onSaved }: { onSaved?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} /> {t('Đơn mới')}
      </Button>
      {open && <OrderEditor onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}
