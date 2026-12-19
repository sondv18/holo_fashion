// SPDX-License-Identifier: GPL-3.0-or-later
// Đơn online: lọc theo trạng thái / kênh / loại / thanh toán / drop, mở chi tiết, in phiếu đóng gói hàng loạt.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { CHANNELS, ORDER_STATUSES, ORDER_TYPES, PAYMENT_STATUSES } from '@fashion/shared';
import { api } from '../../lib/api.ts';
import { t } from '../../lib/i18n.ts';
import { dt, money } from '../../lib/format.ts';
import { ORDER_STATUS_COLOR, PAYMENT_COLOR, channelLabel, orderStatusLabel, orderTypeLabel, paymentLabel } from '../../lib/fashion.ts';
import { Badge, Button, Checkbox, Input, PageHeader, Pager, Select, Table, type Column } from '../../components/ui.tsx';
import { NewOrderButton, OrderDetail, printPacking } from '../../components/OrderDialogs.tsx';

const LIMIT = 50;

export default function Orders() {
  const [f, setF] = useState({ q: '', status: '', channel: '', type: '', payment: '', dropId: '', from: '', to: '' });
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const drops = useQuery({ queryKey: ['drops'], queryFn: () => api.get<any[]>('/fashion/drops') });
  const qs = new URLSearchParams(Object.entries({ ...f, limit: String(LIMIT), offset: String(offset) }).filter(([, v]) => v !== '')).toString();
  const list = useQuery({ queryKey: ['orders', qs], queryFn: () => api.get<{ total: number; items: any[] }>(`/fashion/orders?${qs}`) });
  const set = (patch: Partial<typeof f>) => {
    setF({ ...f, ...patch });
    setOffset(0);
  };
  const cols: Column<any>[] = [
    {
      key: 'sel',
      header: '',
      render: (o) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={pick.has(o.id)}
            onChange={(v) => {
              const n = new Set(pick);
              if (v) n.add(o.id);
              else n.delete(o.id);
              setPick(n);
            }}
            label=""
          />
        </span>
      ),
    },
    {
      key: 'no',
      header: t('Đơn'),
      primary: true,
      render: (o) => (
        <div>
          <div className="font-semibold">
            {o.orderNo}
            {o.preorderNo ? <span className="ml-1 text-xs text-brand-700">#{String(o.preorderNo).padStart(2, '0')}</span> : null}
          </div>
          <div className="text-xs text-slate-500">{dt(o.orderedAt)}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('Loại · kênh'),
      render: (o) => (
        <div className="text-xs">
          <div>{orderTypeLabel(o.orderType)}</div>
          <div className="text-slate-500">
            {channelLabel(o.channel)}
            {o.dropName ? ` · ${o.dropName}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'c',
      header: t('Khách'),
      render: (o) => (
        <div>
          <div>{o.customerName}</div>
          <div className="text-xs text-slate-500">{o.customerPhone}</div>
        </div>
      ),
    },
    { key: 'items', header: t('Hàng'), render: (o) => <span className="text-xs">{o.itemsText}</span> },
    { key: 'total', header: t('Thu khách'), align: 'right', render: (o) => <span className="tabular">{money(o.totalMinor)}</span> },
    {
      key: 'st',
      header: t('Trạng thái'),
      render: (o) => (
        <span className="flex flex-wrap gap-1">
          <Badge color={ORDER_STATUS_COLOR[o.status]}>{orderStatusLabel(o.status)}</Badge>
          <Badge color={PAYMENT_COLOR[o.paymentStatus]}>{paymentLabel(o.paymentStatus)}</Badge>
        </span>
      ),
    },
  ];
  return (
    <div>
      <PageHeader
        title={t('Đơn online')}
        actions={
          <>
            {pick.size > 0 && (
              <Button variant="secondary" onClick={() => printPacking([...pick])}>
                <Printer size={16} /> {t('In phiếu {n} đơn', { n: pick.size })}
              </Button>
            )}
            <span data-tour="orders-new">
              <NewOrderButton onSaved={setOpen} />
            </span>
          </>
        }
      />
      <div data-tour="orders-filter" className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        <Input className="col-span-2" placeholder={t('Tìm số đơn, tên, SĐT, vận đơn…')} value={f.q} onChange={(e) => set({ q: e.target.value })} />
        <Select value={f.status} onChange={(e) => set({ status: e.target.value })} aria-label={t('Trạng thái')}>
          <option value="">{t('Mọi trạng thái')}</option>
          {ORDER_STATUSES.map((x) => (
            <option key={x} value={x}>
              {orderStatusLabel(x)}
            </option>
          ))}
        </Select>
        <Select value={f.channel} onChange={(e) => set({ channel: e.target.value })} aria-label={t('Kênh bán')}>
          <option value="">{t('Mọi kênh')}</option>
          {CHANNELS.map((x) => (
            <option key={x} value={x}>
              {channelLabel(x)}
            </option>
          ))}
        </Select>
        <Select value={f.type} onChange={(e) => set({ type: e.target.value })} aria-label={t('Loại đơn')}>
          <option value="">{t('Mọi loại đơn')}</option>
          {ORDER_TYPES.map((x) => (
            <option key={x} value={x}>
              {orderTypeLabel(x)}
            </option>
          ))}
        </Select>
        <Select value={f.payment} onChange={(e) => set({ payment: e.target.value })} aria-label={t('Thanh toán')}>
          <option value="">{t('Mọi thanh toán')}</option>
          {PAYMENT_STATUSES.map((x) => (
            <option key={x} value={x}>
              {paymentLabel(x)}
            </option>
          ))}
        </Select>
        <Select value={f.dropId} onChange={(e) => set({ dropId: e.target.value })} aria-label={t('Drop')}>
          <option value="">{t('Mọi drop')}</option>
          {(drops.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.code}
            </option>
          ))}
        </Select>
        <div className="col-span-2 flex items-center gap-1 md:col-span-1 xl:col-span-1">
          <Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label={t('Từ ngày')} />
        </div>
      </div>
      <div data-tour="orders-list">
        <Table rows={list.data?.items ?? []} columns={cols} rowKey={(o) => o.id} onRow={(o) => setOpen(o.id)} empty={t('Chưa có đơn nào')} />
      </div>
      <Pager total={list.data?.total ?? 0} limit={LIMIT} offset={offset} onChange={setOffset} />
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
