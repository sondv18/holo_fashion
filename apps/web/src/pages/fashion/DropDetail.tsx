// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết drop: thông số, mẫu & giá bán, chi phí (ngân sách / thực chi), bảng định giá theo kênh, dự báo P&L, số thực tế.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { DROP_COST_GROUPS, DROP_STATUSES } from '@fashion/shared';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { money } from '../../lib/format.ts';
import { costGroupLabel, dropStatusLabel, parseDec, pct } from '../../lib/fashion.ts';
import { Badge, Button, Card, Field, Input, Loading, MoneyInput, PageHeader, Select, Stat, Table, Textarea, cx } from '../../components/ui.tsx';
import { DROP_COLOR } from './Drops.tsx';

const pctStr = (bp: number) => String(bp / 100);
const toBp = (s: string) => Math.round((parseDec(s) ?? 0) * 100);

function formOf(x: any) {
  return {
    code: x.code,
    name: x.name,
    launchDate: x.launchDate ?? '',
    status: x.status,
    note: x.note ?? '',
    preorderSlots: x.preorderSlots,
    preorderDiscount: pctStr(x.preorderDiscountBp),
    sellThrough: pctStr(x.sellThroughBp),
    salesTax: pctStr(x.salesTaxBp),
    returnReserve: pctStr(x.returnReserveBp),
    platformFee: pctStr(x.platformFeeBp),
    shipSupportMinor: x.shipSupportMinor,
    styles: x.styles.map((s: any) => ({ styleId: s.styleId, code: s.code, name: s.name, retailPriceMinor: s.retailPriceMinor, plannedQty: s.plannedQty })),
    costs: x.costs.map((c: any) => ({ ...c })),
  };
}

export default function DropDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const q = useQuery({ queryKey: ['drop', id], queryFn: () => api.get<any>(`/fashion/drops/${id}`) });
  const styles = useQuery({ queryKey: ['styles', '', ''], queryFn: () => api.get<any[]>('/fashion/styles?q=&status=') });
  const [f, setF] = useState<ReturnType<typeof formOf> | null>(null);
  const [dirty, setDirty] = useState(false);
  const [addStyle, setAddStyle] = useState('');
  useEffect(() => {
    if (q.data && !dirty) setF(formOf(q.data));
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q.data || !f) return <Loading />;
  const x = q.data;
  const ro = !can('drops.manage');
  const showCost = can('reports.view');
  const set = (p: Partial<typeof f>) => {
    setF({ ...f, ...p });
    setDirty(true);
  };
  const save = async () => {
    try {
      await api.put(`/fashion/drops/${id}`, {
        code: f.code.trim().toUpperCase(),
        name: f.name,
        launchDate: f.launchDate || null,
        status: f.status,
        note: f.note || null,
        preorderSlots: f.preorderSlots,
        preorderDiscountBp: toBp(f.preorderDiscount),
        sellThroughBp: toBp(f.sellThrough),
        salesTaxBp: toBp(f.salesTax),
        returnReserveBp: toBp(f.returnReserve),
        platformFeeBp: toBp(f.platformFee),
        shipSupportMinor: f.shipSupportMinor,
        styles: f.styles.map((s: any) => ({ styleId: s.styleId, retailPriceMinor: s.retailPriceMinor, plannedQty: s.plannedQty })),
        costs: f.costs.map((c: any) => ({ group: c.group, name: c.name, budgetMinor: c.budgetMinor, actualMinor: c.actualMinor, spentOn: c.spentOn || null, note: c.note || null })),
      });
      toast(t('Đã lưu drop'));
      setDirty(false);
      await qc.invalidateQueries({ queryKey: ['drop', id] });
      void qc.invalidateQueries({ queryKey: ['drops'] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const p = x.plan;
  const a = x.actual;
  const pctInput = (label: string, key: 'preorderDiscount' | 'sellThrough' | 'salesTax' | 'returnReserve' | 'platformFee', hint?: string) => (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-1">
        <Input inputMode="decimal" className="text-right" value={f[key]} disabled={ro} onChange={(e) => set({ [key]: e.target.value } as Partial<typeof f>)} />
        <span className="text-sm text-slate-500">%</span>
      </div>
    </Field>
  );
  return (
    <div className="space-y-4">
      <PageHeader
        title={`${x.code} · ${x.name}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => nav('/drops')}>
              <ArrowLeft size={16} /> {t('Danh sách')}
            </Button>
            <Button variant="secondary" onClick={() => nav(`/orders`)}>
              {t('Đơn online')}
            </Button>
            {!ro && (
              <Button disabled={!dirty} onClick={() => void save()}>
                {t('Lưu & tính lại')}
              </Button>
            )}
          </>
        }
      >
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          <Badge color={DROP_COLOR[x.status]}>{dropStatusLabel(x.status)}</Badge>
          {x.preorderSlots > 0 && <span>{t('Pre-order: đã nhận {u}/{s}, còn {r} suất', { u: x.preorderUsed, s: x.preorderSlots, r: x.preorderRemaining })}</span>}
          {dirty && <span className="text-amber-700">{t('Có thay đổi chưa lưu — số liệu bên dưới là theo bản đã lưu.')}</span>}
        </div>
      </PageHeader>

      <Card title={t('Thông số drop')}>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label={t('Tên drop')}>
            <Input value={f.name} disabled={ro} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label={t('Ngày mở bán')}>
            <Input type="date" value={f.launchDate} disabled={ro} onChange={(e) => set({ launchDate: e.target.value })} />
          </Field>
          <Field label={t('Trạng thái')}>
            <Select value={f.status} disabled={ro} onChange={(e) => set({ status: e.target.value })}>
              {DROP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {dropStatusLabel(s)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('Số suất pre-order')}>
            <Input type="number" min={0} value={f.preorderSlots} disabled={ro} onChange={(e) => set({ preorderSlots: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          {pctInput(t('Giảm giá pre-order'), 'preorderDiscount')}
          {pctInput(t('Tỷ lệ bán hết dự kiến'), 'sellThrough', t('Dùng để phân bổ chi phí lên mỗi SP bán ra'))}
          {pctInput(t('Thuế khoán trên doanh thu'), 'salesTax')}
          {pctInput(t('Dự phòng đổi trả'), 'returnReserve')}
          {pctInput(t('Phí sàn (Shopee, TikTok)'), 'platformFee')}
          <Field label={t('Hỗ trợ ship / đơn')}>
            <MoneyInput value={f.shipSupportMinor} disabled={ro} onChange={(v) => set({ shipSupportMinor: v ?? 0 })} />
          </Field>
          <Field label={t('Ghi chú')} className="md:col-span-2">
            <Textarea rows={1} value={f.note} disabled={ro} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </Card>

      <div data-tour="drop-pricing">
      <Card title={t('Mẫu trong drop & định giá')}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-2 text-left">{t('Mẫu')}</th>
                <th className="p-2 text-right">{t('Giá bán')}</th>
                <th className="p-2 text-right">{t('SL dự kiến')}</th>
                {showCost && (
                  <>
                    <th className="p-2 text-right">{t('Giá vốn / cái')}</th>
                    <th className="p-2 text-right">{t('Markup')}</th>
                    <th className="p-2 text-right">{t('Biên gộp')}</th>
                    <th className="p-2 text-right">{t('Phân bổ CP / cái')}</th>
                    <th className="p-2 text-right">{t('Lãi ròng · bán thẳng')}</th>
                    <th className="p-2 text-right">{t('· pre-order')}</th>
                    <th className="p-2 text-right">{t('· qua sàn')}</th>
                    <th className="p-2 text-right">{t('Hòa vốn (cái)')}</th>
                  </>
                )}
                <th />
              </tr>
            </thead>
            <tbody>
              {f.styles.map((s: any, i: number) => {
                const r = x.styles.find((y: any) => y.styleId === s.styleId);
                return (
                  <tr key={s.styleId} className="border-t border-slate-100">
                    <td className="p-2">
                      <Link to={`/styles/${s.styleId}`} className="font-semibold text-brand-700 hover:underline">
                        {s.code}
                      </Link>
                      <div className="text-xs text-slate-500">{s.name}</div>
                    </td>
                    <td className="p-1">
                      <MoneyInput className="ml-auto h-8 w-28 text-right" value={s.retailPriceMinor} disabled={ro} onChange={(v) => set({ styles: f.styles.map((y: any, k: number) => (k === i ? { ...y, retailPriceMinor: v ?? 0 } : y)) })} />
                    </td>
                    <td className="p-1">
                      <Input type="number" min={0} className="ml-auto h-8 w-20 text-right" value={s.plannedQty} disabled={ro} onChange={(e) => set({ styles: f.styles.map((y: any, k: number) => (k === i ? { ...y, plannedQty: Math.max(0, Number(e.target.value) || 0) } : y)) })} />
                    </td>
                    {showCost &&
                      (r ? (
                        <>
                          <td className="p-2 text-right tabular" title={r.cogsActualMinor !== null ? t('Theo giá vốn thực') : t('Theo định mức dự tính')}>
                            {money(r.cogsMinor)}
                            {r.cogsActualMinor === null && <span className="text-xs text-slate-400"> *</span>}
                          </td>
                          <td className="p-2 text-right">{(r.markupX100 / 100).toFixed(2)}×</td>
                          <td className="p-2 text-right">{pct(r.grossMarginBp)}</td>
                          <td className="p-2 text-right tabular">{money(r.allocMinor)}</td>
                          <td className={cx('p-2 text-right tabular', r.netDirectMinor < 0 && 'text-red-600')}>
                            {money(r.netDirectMinor)} <span className="text-xs text-slate-500">({pct(r.netMarginBp)})</span>
                          </td>
                          <td className={cx('p-2 text-right tabular', r.netPreorderMinor < 0 && 'text-red-600')}>{money(r.netPreorderMinor)}</td>
                          <td className={cx('p-2 text-right tabular', r.netPlatformMinor < 0 && 'text-red-600')}>{money(r.netPlatformMinor)}</td>
                          <td className="p-2 text-right">{r.breakevenQty ?? '—'}</td>
                        </>
                      ) : (
                        <td colSpan={8} className="p-2 text-xs text-slate-400">
                          {t('Lưu để tính')}
                        </td>
                      ))}
                    <td className="p-1">
                      {!ro && (
                        <button type="button" className="p-1 text-slate-400 hover:text-red-600" aria-label={t('Bỏ mẫu')} onClick={() => set({ styles: f.styles.filter((_: any, k: number) => k !== i) })}>
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!ro && (
          <div className="mt-3 flex gap-2">
            <Select className="max-w-xs" value={addStyle} onChange={(e) => setAddStyle(e.target.value)} aria-label={t('Thêm mẫu')}>
              <option value="">{t('— Thêm mẫu vào drop —')}</option>
              {(styles.data ?? [])
                .filter((s) => !f.styles.some((y: any) => y.styleId === s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
            </Select>
            <Button
              size="sm"
              variant="secondary"
              disabled={!addStyle}
              onClick={() => {
                const s = styles.data!.find((y) => y.id === addStyle)!;
                set({ styles: [...f.styles, { styleId: s.id, code: s.code, name: s.name, retailPriceMinor: s.retailPriceMinor, plannedQty: 0 }] });
                setAddStyle('');
              }}
            >
              <Plus size={14} /> {t('Thêm')}
            </Button>
          </div>
        )}
        {showCost && <p className="mt-2 text-xs text-slate-500">{x.styles.some((s: any) => s.cogsActualMinor === null) && <>{t('* Giá vốn theo định mức dự tính (chưa có lô nhận hàng).')} </>}{t('Lãi ròng đã trừ giá vốn, chi phí phân bổ, thuế, dự phòng, ship hỗ trợ; qua sàn trừ thêm phí sàn.')}</p>}
      </Card>
      </div>

      {showCost && (
        <Card title={t('Chi phí drop: ngân sách & thực chi')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="p-2 text-left">{t('Nhóm')}</th>
                  <th className="p-2 text-left">{t('Khoản chi')}</th>
                  <th className="p-2 text-right">{t('Ngân sách')}</th>
                  <th className="p-2 text-right">{t('Thực chi')}</th>
                  <th className="p-2 text-right">{t('Chênh lệch')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {f.costs.map((c: any, i: number) => {
                  const upd = (pp: any) => set({ costs: f.costs.map((y: any, k: number) => (k === i ? { ...y, ...pp } : y)) });
                  const diff = c.actualMinor === null || c.actualMinor === undefined ? null : c.actualMinor - c.budgetMinor;
                  return (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="p-1">
                        <Select className="h-8 w-40" value={c.group} disabled={ro} onChange={(e) => upd({ group: e.target.value })}>
                          {DROP_COST_GROUPS.map((g) => (
                            <option key={g} value={g}>
                              {costGroupLabel(g)}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-1">
                        <Input className="h-8 min-w-48" value={c.name} disabled={ro} onChange={(e) => upd({ name: e.target.value })} />
                      </td>
                      <td className="p-1">
                        <MoneyInput className="ml-auto h-8 w-32 text-right" value={c.budgetMinor} disabled={ro} onChange={(v) => upd({ budgetMinor: v ?? 0 })} />
                      </td>
                      <td className="p-1">
                        <MoneyInput className="ml-auto h-8 w-32 text-right" value={c.actualMinor ?? null} placeholder={t('chưa chi')} disabled={ro} onChange={(v) => upd({ actualMinor: v })} />
                      </td>
                      <td className={cx('p-2 text-right tabular', diff !== null && diff > 0 && 'text-red-600')}>{diff === null ? '—' : money(diff)}</td>
                      <td className="p-1">
                        {!ro && (
                          <button type="button" className="p-1 text-slate-400 hover:text-red-600" aria-label={t('Xóa dòng')} onClick={() => set({ costs: f.costs.filter((_: any, k: number) => k !== i) })}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold">
                  <td className="p-2" colSpan={2}>
                    {t('Tổng (bản đã lưu)')}
                  </td>
                  <td className="p-2 text-right tabular">{money(x.budgetTotalMinor)}</td>
                  <td className="p-2 text-right tabular">{money(x.actualTotalMinor)}</td>
                  <td className="p-2 text-right text-xs font-normal text-slate-500">{t('Dùng để tính: {v}', { v: money(x.appliedTotalMinor) })}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          {!ro && (
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => set({ costs: [...f.costs, { group: 'campaign', name: '', budgetMinor: 0, actualMinor: null }] })}>
              <Plus size={14} /> {t('Thêm khoản chi')}
            </Button>
          )}
          <p className="mt-2 text-xs text-slate-500">{t('Khoản đã có thực chi thì dùng số thực chi, chưa có thì dùng ngân sách. Phân bổ: {v} / SP bán ra.', { v: money(x.allocPerUnitMinor) })}</p>
        </Card>
      )}

      {showCost && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div data-tour="drop-forecast">
          <Card title={t('Dự báo kết quả drop')}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt>{t('Vốn sản xuất')}</dt>
              <dd className="text-right tabular">{money(p.productionMinor)}</dd>
              <dt>{t('Chi phí drop')}</dt>
              <dd className="text-right tabular">{money(p.costsMinor)}</dd>
              <dt className="font-semibold">{t('Tổng tiền chi ra')}</dt>
              <dd className="text-right font-semibold tabular">{money(p.cashOutMinor)}</dd>
              <dt>{t('Doanh thu gộp (theo tỷ lệ bán hết)')}</dt>
              <dd className="text-right tabular">{money(p.grossRevenueMinor)}</dd>
              <dt>{t('Giảm giá pre-order')}</dt>
              <dd className="text-right tabular">-{money(p.preorderDiscountMinor)}</dd>
              <dt>{t('Thuế, dự phòng, ship')}</dt>
              <dd className="text-right tabular">-{money(p.variableMinor)}</dd>
              <dt>{t('Doanh thu thuần')}</dt>
              <dd className="text-right tabular">{money(p.netRevenueMinor)}</dd>
              <dt className="font-semibold">{t('Lãi ròng')}</dt>
              <dd className={cx('text-right font-semibold tabular', p.netProfitMinor < 0 ? 'text-red-600' : 'text-green-700')}>{money(p.netProfitMinor)}</dd>
              <dt>{t('Biên lãi ròng · ROI')}</dt>
              <dd className="text-right">
                {pct(p.netMarginBp)} · {pct(p.roiBp)}
              </dd>
              <dt>{t('Hòa vốn')}</dt>
              <dd className="text-right">{p.breakevenQty === null ? '—' : t('{n} cái ({p} sản lượng)', { n: p.breakevenQty, p: pct(p.breakevenBp) })}</dd>
            </dl>
          </Card>
          </div>
          <Card title={t('Thực tế đến nay')}>
            <div className="grid grid-cols-2 gap-3">
              <Stat label={t('Đã sản xuất')} value={a.producedQty} sub={money(a.productionCostMinor)} />
              <Stat label={t('Đã bán (đơn đã chốt)')} value={a.unitsSold} sub={t('{n} đơn · tặng {g}', { n: a.orders, g: a.unitsGift })} />
              <Stat label={t('Doanh thu hàng')} value={money(a.revenueMinor)} sub={t('Đã thu {v}', { v: money(a.collectedMinor) })} />
              <Stat label={t('Lãi gộp')} value={money(a.grossProfitMinor)} tone={a.grossProfitMinor < 0 ? 'red' : 'green'} sub={t('Phí sàn {v}', { v: money(a.platformFeeMinor) })} />
              <Stat label={t('Tỷ lệ bán hết')} value={pct(a.sellThroughBp)} />
            </div>
          </Card>
        </div>
      )}
      {!showCost && (
        <Table
          rows={x.styles}
          rowKey={(s: any) => s.styleId}
          columns={[
            { key: 'c', header: t('Mẫu'), primary: true, render: (s: any) => s.code },
            { key: 'p', header: t('Giá bán'), align: 'right', render: (s: any) => money(s.retailPriceMinor) },
            { key: 'pre', header: t('Giá pre-order'), align: 'right', render: (s: any) => money(s.preorderPriceMinor) },
          ]}
        />
      )}
    </div>
  );
}
