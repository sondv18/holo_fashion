// SPDX-License-Identifier: GPL-3.0-or-later
// Màn "Hôm nay" — trang chủ: việc cần làm trong ngày của shop online.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Printer } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { t } from '../../lib/i18n.ts';
import { useApp } from '../../lib/store.ts';
import { d, dt, money } from '../../lib/format.ts';
import { ORDER_STATUS_COLOR, PAYMENT_COLOR, channelLabel, orderStatusLabel, orderTypeLabel, paymentLabel } from '../../lib/fashion.ts';
import { Badge, Button, Card, Checkbox, Loading, PageHeader, Stat, Table, type Column } from '../../components/ui.tsx';
import { OnboardingChecklist } from '../../onboarding/index.ts';
import { NewOrderButton, OrderDetail, printPacking } from '../../components/OrderDialogs.tsx';

export default function Today() {
  const can = useApp((s) => s.can);
  const canOrders = can('orders.manage');
  const r = useQuery({ queryKey: ['today'], queryFn: () => api.get<any>('/fashion/today'), refetchInterval: 60_000, enabled: can('fashion.read') });
  const [open, setOpen] = useState<string | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  if (!can('fashion.read')) {
    return (
      <div>
        <PageHeader title={t('Hôm nay')} />
        <p className="text-slate-500">{t('Tài khoản này chưa được xem số liệu thời trang.')}</p>
      </div>
    );
  }
  // Đang tải: vẫn vẽ khung data-tour để bấm ❓ lúc này hướng dẫn không bỏ bước (bộ đếm "Bước x/y" không đổi).
  if (!r.data)
    return (
      <div className="space-y-4">
        <PageHeader title={t('Hôm nay')} />
        <OnboardingChecklist />
        <div data-tour="today-stats" className="min-h-24 rounded-xl border border-slate-200 bg-white">
          <Loading />
        </div>
        <div data-tour="today-pack" className="min-h-24 rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  const x = r.data;
  const s = x.sales;
  const cols: Column<any>[] = [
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
          <div className="text-xs text-slate-500">
            {orderTypeLabel(o.orderType)} · {channelLabel(o.channel)}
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
  const packCols: Column<any>[] = [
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
    ...cols.slice(0, 3),
    { key: 'at', header: t('Chốt lúc'), render: (o) => <span className="text-xs">{dt(o.confirmedAt)}</span> },
  ];
  const packIds = pick.size ? [...pick] : x.toPack.map((o: any) => o.id);
  return (
    <div className="space-y-4">
      <PageHeader title={t('Hôm nay · {d}', { d: d(Date.now()) })} actions={canOrders ? <span data-tour="today-new-order"><NewOrderButton onSaved={setOpen} /></span> : undefined} />
      <OnboardingChecklist />
      <div data-tour="today-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('Đơn mới hôm nay')} value={x.ordersToday.length} sub={t('{n} đơn chốt, {u} sản phẩm', { n: s.orders, u: s.units })} />
        <Stat label={t('Doanh thu hàng')} value={money(s.revenueMinor)} sub={t('Không tính phí ship, đơn tặng')} />
        {can('reports.view') && (
          <Stat
            label={t('Lãi gộp')}
            value={money(s.grossProfitMinor)}
            tone={s.grossProfitMinor < 0 ? 'red' : 'green'}
            sub={t('Giá vốn {c} · hàng tặng {g}', { c: money(s.cogsMinor), g: money(s.giftCostMinor) })}
          />
        )}
        <Stat label={t('COD chưa về')} value={money(x.codPendingMinor)} sub={t('{n} đơn', { n: x.codPending.length })} tone={x.codPending.length ? 'red' : undefined} />
      </div>
      {x.preorder.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {x.preorder.map((p: any) => (
            <Link key={p.id} to={`/drops/${p.id}`} className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-700">
              {t('Pre-order {code}: còn {r}/{s} suất', { code: p.code, r: p.remaining, s: p.slots })}
            </Link>
          ))}
        </div>
      )}
      <div data-tour="today-pack">
      <Card
        title={t('Cần đóng gói ({n})', { n: x.toPack.length })}
        actions={
          x.toPack.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => printPacking(packIds)}>
              <Printer size={16} /> {pick.size ? t('In phiếu {n} đơn đã chọn', { n: pick.size }) : t('In phiếu tất cả')}
            </Button>
          )
        }
      >
        <Table rows={x.toPack} columns={packCols} rowKey={(o: any) => o.id} onRow={(o: any) => setOpen(o.id)} empty={t('Không có đơn chờ đóng gói')} />
      </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={t('Đang giao ({n})', { n: x.shipping.length })}>
          <Table
            rows={x.shipping}
            columns={[cols[0]!, cols[1]!, { key: 'tr', header: t('Vận đơn'), render: (o: any) => <span className="text-xs">{[o.carrier, o.trackingNo].filter(Boolean).join(' ') || '—'}</span> }, cols[3]!]}
            rowKey={(o: any) => o.id}
            onRow={(o: any) => setOpen(o.id)}
            empty={t('Không có đơn đang giao')}
          />
        </Card>
        <Card title={t('COD chưa về ({n})', { n: x.codPending.length })}>
          <Table
            rows={x.codPending}
            columns={[cols[0]!, cols[1]!, { key: 'due', header: t('Còn phải thu'), align: 'right', render: (o: any) => <span className="tabular">{money(o.totalMinor - o.paidMinor)}</span> }, { key: 'st', header: t('Trạng thái'), render: (o: any) => <Badge color={ORDER_STATUS_COLOR[o.status]}>{orderStatusLabel(o.status)}</Badge> }]}
            rowKey={(o: any) => o.id}
            onRow={(o: any) => setOpen(o.id)}
            empty={t('Không có COD tồn')}
          />
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title={t('Đơn đặt hôm nay ({n})', { n: x.ordersToday.length })}>
            <Table rows={x.ordersToday} columns={cols} rowKey={(o: any) => o.id} onRow={(o: any) => setOpen(o.id)} empty={t('Chưa có đơn hôm nay')} />
          </Card>
        </div>
        <Card title={t('Mã sắp hết (≤ {n})', { n: x.lowStockQty })}>
          {x.lowStock.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {x.lowStock.map((p: any) => (
                <li key={p.productId} className="flex items-center justify-between py-1.5">
                  <span>
                    <span className="font-mono text-xs">{p.sku}</span>
                    <span className="block text-xs text-slate-500">{p.name}</span>
                  </span>
                  <Badge color={p.qty <= 0 ? 'red' : 'amber'}>{p.qty}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t('Không có mã nào sắp hết')}</p>
          )}
        </Card>
      </div>
      {open && <OrderDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
