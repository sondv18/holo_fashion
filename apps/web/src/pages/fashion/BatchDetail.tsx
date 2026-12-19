// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết lô gia công: công đoạn, chi phí, vật tư dự kiến / tồn, nhận hàng + QC (đạt/lỗi, đo theo POM).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, PackageCheck, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { STEP_STATUSES, withinTolerance } from '@fashion/shared';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { d, money } from '../../lib/format.ts';
import { batchStatusLabel, parseDec, pct, qtyNum, stepStatusLabel } from '../../lib/fashion.ts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Loading, Modal, MoneyInput, PageHeader, Select, Stat, Table, Textarea, cx } from '../../components/ui.tsx';
import { confirmDialog } from '../../components/dialogs.tsx';
import { BATCH_COLOR } from './Batches.tsx';

export default function BatchDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const b = useQuery({ queryKey: ['batch', id], queryFn: () => api.get<any>(`/fashion/batches/${id}`) });
  const [receiving, setReceiving] = useState(false);
  const [costs, setCosts] = useState<any[] | null>(null);
  if (!b.data) return <Loading />;
  const x = b.data;
  const open = x.status === 'draft' || x.status === 'in_progress';
  const manage = can('production.manage') && open;
  const showCost = can('reports.view');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['batch', id] });
    void qc.invalidateQueries({ queryKey: ['batches'] });
  };
  const call = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const shortage = x.materials.filter((m: any) => m.plannedQtyMilli > m.stockMilli);
  const plannedMat = x.materials.reduce((a: number, m: any) => a + Math.round((m.plannedQtyMilli * m.unitCostMinor) / 1000), 0);
  const plannedCost = x.costs.reduce((a: number, c: any) => a + c.amountMinor, 0);
  return (
    <div className="space-y-4">
      <PageHeader
        title={`${x.batchNo} · ${x.styleCode}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => nav('/batches')}>
              <ArrowLeft size={16} /> {t('Danh sách')}
            </Button>
            {manage && x.status === 'draft' && <Button variant="secondary" onClick={() => void call(() => api.post(`/fashion/batches/${id}/start`), t('Đã bắt đầu gia công'))}>{t('Bắt đầu gia công')}</Button>}
            {manage && (
              <Button
                variant="danger"
                onClick={() =>
                  void confirmDialog(t('Hủy lô?'), t('Lô bị hủy không nhận hàng được nữa.'), t('Hủy lô'), true).then((y) => {
                    if (y) void call(() => api.post(`/fashion/batches/${id}/cancel`), t('Đã hủy lô'));
                  })
                }
              >
                {t('Hủy lô')}
              </Button>
            )}
            {manage && can('inventory.receive') && (
              <Button data-tour="batch-receive" onClick={() => setReceiving(true)}>
                <PackageCheck size={16} /> {t('Nhận hàng & QC')}
              </Button>
            )}
          </>
        }
      >
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          <Badge color={BATCH_COLOR[x.status]}>{batchStatusLabel(x.status)}</Badge>
          <span>{x.styleName}</span>
          <span>{t('Xưởng: {f}', { f: x.factoryName ?? '—' })}</span>
          {x.dropName && <span>{t('Drop: {d}', { d: x.dropName })}</span>}
          {x.dueDate && <span>{t('Hạn giao {d}', { d: x.dueDate })}</span>}
          {x.receivedAt && <span>{t('Nhận ngày {d}', { d: d(x.receivedAt) })}</span>}
        </div>
      </PageHeader>

      {x.status === 'received' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t('Đạt / lỗi')} value={`${x.qtyPassed} / ${x.qtyDefect}`} sub={t('Đặt {n} cái', { n: x.qtyPlanned })} />
          {showCost && <Stat label={t('Giá vốn thực / cái')} value={money(x.unitCostMinor)} />}
          {showCost && <Stat label={t('Tổng giá vốn lô')} value={money(x.totalCostMinor)} sub={t('Vật tư {m} · chi phí {c} · VAT {v} · R&D {r}', { m: money(x.materialCostMinor), c: money(x.extraCostMinor), v: money(x.vatMinor), r: money(x.rndAllocMinor) })} />}
          <Stat label={t('Điểm đo ngoài dung sai')} value={x.qcOutCount ?? 0} tone={x.qcOutCount ? 'red' : 'green'} />
        </div>
      )}
      {x.qcNote && <Alert>{x.qcNote}</Alert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div data-tour="batch-stages">
        <Card title={t('Công đoạn')}>
          <ol className="space-y-2">
            {x.stages.map((s: any) => (
              <li key={s.seq} className="flex items-center gap-2">
                <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', s.status === 'done' ? 'bg-green-600' : s.status === 'doing' ? 'bg-amber-400' : 'bg-slate-300')} />
                <span className="min-w-0 flex-1 text-sm">
                  {s.name}
                  {s.doneAt && <span className="block text-xs text-slate-500">{d(s.doneAt)}</span>}
                </span>
                <Select className="h-8 w-32 text-xs" value={s.status} disabled={!manage} onChange={(e) => void call(() => api.put(`/fashion/batches/${id}/stages/${s.seq}`, { status: e.target.value, note: s.note }))} aria-label={s.name}>
                  {STEP_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {stepStatusLabel(v)}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ol>
        </Card>
        </div>
        <div className="lg:col-span-2">
          <Card title={t('Số lượng theo màu – size')}>
            <Table
              rows={x.lines}
              rowKey={(l: any) => l.productId}
              columns={[
                { key: 'sku', header: t('Mã kho'), primary: true, render: (l: any) => <span className="font-mono">{l.sku}</span> },
                { key: 'p', header: t('Đặt'), align: 'right', render: (l: any) => l.qtyPlanned },
                { key: 'ok', header: t('Đạt'), align: 'right', render: (l: any) => l.qtyPassed ?? '—' },
                { key: 'bad', header: t('Lỗi'), align: 'right', render: (l: any) => l.qtyDefect ?? '—' },
                ...(showCost ? [{ key: 'est', header: t('Dự tính / cái'), align: 'right' as const, render: (l: any) => money(l.estUnitCostMinor) }] : []),
                ...(showCost && x.status === 'received' ? [{ key: 'act', header: t('Thực / cái'), align: 'right' as const, render: (l: any) => (l.qtyPassed ? money(Math.round(l.costAllocMinor / l.qtyPassed)) : '—') }] : []),
              ]}
            />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title={t('Vật tư cần cho lô')}
          actions={
            manage && (
              <Button size="sm" variant="secondary" onClick={() => void call(() => api.post(`/fashion/batches/${id}/replan`), t('Đã tính lại theo định mức'))}>
                <RefreshCw size={14} /> {t('Tính lại theo định mức')}
              </Button>
            )
          }
        >
          {open && shortage.length > 0 && <Alert kind="warn">{t('Thiếu {n} vật tư so với tồn kho — nhập thêm trước khi nhận hàng.', { n: shortage.length })}</Alert>}
          <Table
            rows={x.materials}
            rowKey={(m: any) => m.materialId}
            empty={t('Mẫu chưa có định mức vật tư')}
            columns={[
              { key: 'n', header: t('Vật tư'), primary: true, render: (m: any) => m.name },
              { key: 'p', header: t('Dự kiến'), align: 'right', render: (m: any) => `${qtyNum(m.plannedQtyMilli)} ${m.unitName}` },
              ...(x.status === 'received'
                ? [{ key: 'a', header: t('Thực dùng'), align: 'right' as const, render: (m: any) => (m.actualQtyMilli === null ? '—' : qtyNum(m.actualQtyMilli)) }]
                : [{ key: 's', header: t('Tồn'), align: 'right' as const, render: (m: any) => <span className={m.plannedQtyMilli > m.stockMilli ? 'font-semibold text-red-600' : ''}>{qtyNum(m.stockMilli)}</span> }]),
              ...(showCost ? [{ key: 'u', header: t('Đơn giá'), align: 'right' as const, render: (m: any) => money(m.unitCostMinor) }] : []),
            ]}
          />
          {showCost && open && <p className="mt-2 text-right text-sm text-slate-600">{t('Tiền vật tư dự kiến: {m}', { m: money(plannedMat) })}</p>}
        </Card>
        {showCost && (
          <Card
            title={t('Chi phí gia công & khác')}
            actions={
              manage &&
              !costs && (
                <Button size="sm" variant="secondary" onClick={() => setCosts(x.costs.map((c: any) => ({ ...c })))}>
                  {t('Sửa')}
                </Button>
              )
            }
          >
            {costs ? (
              <div className="space-y-2">
                {costs.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input className="h-8 flex-1" value={c.name} onChange={(e) => setCosts(costs.map((x2, k) => (k === i ? { ...x2, name: e.target.value } : x2)))} />
                    <MoneyInput className="h-8 w-32 text-right" value={c.amountMinor} onChange={(v) => setCosts(costs.map((x2, k) => (k === i ? { ...x2, amountMinor: v ?? 0 } : x2)))} />
                    <Checkbox checked={c.vatApplies} onChange={(v) => setCosts(costs.map((x2, k) => (k === i ? { ...x2, vatApplies: v } : x2)))} label={t('VAT')} />
                    <button type="button" className="p-1 text-slate-400 hover:text-red-600" aria-label={t('Xóa dòng')} onClick={() => setCosts(costs.filter((_, k) => k !== i))}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setCosts([...costs, { name: '', amountMinor: 0, vatApplies: true }])}>
                    <Plus size={14} /> {t('Thêm dòng')}
                  </Button>
                  <Button
                    size="sm"
                    disabled={costs.some((c) => !c.name.trim())}
                    onClick={() =>
                      void call(() => api.patch(`/fashion/batches/${id}`, { costs }), t('Đã lưu chi phí')).then(() => setCosts(null))
                    }
                  >
                    {t('Lưu')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setCosts(null)}>
                    {t('Bỏ')}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 text-sm">
                  {x.costs.map((c: any, i: number) => (
                    <li key={i} className="flex justify-between py-1.5">
                      <span>
                        {c.name} {!c.vatApplies && <span className="text-xs text-slate-400">{t('(không VAT)')}</span>}
                      </span>
                      <span className="tabular">{money(c.amountMinor)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 space-y-0.5 text-right text-sm text-slate-600">
                  <div>{t('Tổng chi phí: {c}', { c: money(plannedCost) })}</div>
                  <div>{t('VAT đầu vào tính vào giá vốn: {v}', { v: pct(x.vatBp) })}</div>
                  <div>{t('R&D phân bổ vào lô: {r}', { r: money(x.rndAllocMinor) })}</div>
                </div>
              </>
            )}
          </Card>
        )}
      </div>
      {x.note && <Card title={t('Ghi chú')}>{x.note}</Card>}
      {receiving && <ReceiveDialog x={x} onClose={() => setReceiving(false)} onDone={refresh} />}
    </div>
  );
}

function ReceiveDialog({ x, onClose, onDone }: { x: any; onClose: () => void; onDone: () => void }) {
  const [lines, setLines] = useState<Record<string, { passed: number; defect: number }>>(() => Object.fromEntries(x.lines.map((l: any) => [l.productId, { passed: l.qtyPlanned, defect: 0 }])));
  const [mats, setMats] = useState<Record<string, string>>(() => Object.fromEntries(x.materials.map((m: any) => [m.materialId, String(m.plannedQtyMilli / 1000)])));
  const keyPoints = x.pom.filter((p: any) => p.isKey);
  const sizes: string[] = [...new Set<string>(x.lines.map((l: any) => l.size))];
  const [meas, setMeas] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const totalPassed = Object.values(lines).reduce((a, l) => a + l.passed, 0);
  const submit = async () => {
    setBusy(true);
    try {
      const measures = Object.entries(meas)
        .map(([k, v]) => {
          const [pointId, size] = k.split('|');
          const n = parseDec(v);
          return n === null ? null : { pointId: pointId!, size: size!, measuredCm: n };
        })
        .filter((m): m is { pointId: string; size: string; measuredCm: number } => !!m);
      const r = await api.post<any>(`/fashion/batches/${x.id}/receive`, {
        lines: Object.entries(lines).map(([productId, l]) => ({ productId, ...l })),
        materials: Object.entries(mats).map(([materialId, v]) => ({ materialId, actualQtyMilli: Math.round((parseDec(v) ?? 0) * 1000) })),
        measures,
        qcNote: note || null,
      });
      setResult(r);
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  if (result)
    return (
      <Modal open size="sm" onClose={onClose} title={t('Đã nhận hàng')} footer={<Button onClick={onClose}>{t('Đóng')}</Button>}>
        <div className="space-y-1 text-sm">
          <div>{t('Nhập kho {n} cái đạt, {m} cái lỗi.', { n: result.qtyPassed, m: result.qtyDefect })}</div>
          <div>{t('Tổng giá vốn lô: {v}', { v: money(result.totalMinor) })}</div>
          <div className="text-base font-semibold">{t('Giá vốn thực / cái: {v}', { v: money(result.unitCostMinor) })}</div>
          {result.qcOutCount > 0 && <Alert kind="warn">{t('{n} điểm đo ngoài dung sai.', { n: result.qcOutCount })}</Alert>}
        </div>
      </Modal>
    );
  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={t('Nhận hàng & QC · {no}', { no: x.batchNo })}
      footer={
        <Button onClick={() => void submit()} loading={busy} disabled={totalPassed <= 0}>
          {t('Nhận {n} cái vào kho', { n: totalPassed })}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-600">{t('Khi xác nhận: trừ vật tư thực dùng khỏi kho, cộng thành phẩm đạt vào kho, tính giá vốn thực / cái. Hàng lỗi không nhập kho.')}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-1 text-sm font-semibold">{t('Thành phẩm')}</div>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="text-left">{t('Mã kho')}</th>
                <th>{t('Đặt')}</th>
                <th>{t('Đạt')}</th>
                <th>{t('Lỗi')}</th>
              </tr>
            </thead>
            <tbody>
              {x.lines.map((l: any) => (
                <tr key={l.productId}>
                  <td className="py-1 font-mono text-xs">{l.sku}</td>
                  <td className="text-center">{l.qtyPlanned}</td>
                  <td>
                    <Input type="number" min={0} className="h-8 w-20 text-right" value={lines[l.productId]!.passed} onChange={(e) => setLines({ ...lines, [l.productId]: { ...lines[l.productId]!, passed: Math.max(0, Number(e.target.value) || 0) } })} />
                  </td>
                  <td>
                    <Input type="number" min={0} className="h-8 w-16 text-right" value={lines[l.productId]!.defect} onChange={(e) => setLines({ ...lines, [l.productId]: { ...lines[l.productId]!, defect: Math.max(0, Number(e.target.value) || 0) } })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="mb-1 text-sm font-semibold">{t('Vật tư thực dùng')}</div>
          {x.materials.map((m: any) => (
            <div key={m.materialId} className="mb-1 flex items-center gap-2 text-sm">
              <span className="flex-1">
                {m.name}
                <span className={cx('block text-xs', m.plannedQtyMilli > m.stockMilli ? 'text-red-600' : 'text-slate-500')}>{t('Tồn {q} {u}', { q: qtyNum(m.stockMilli), u: m.unitName })}</span>
              </span>
              <Input className="h-8 w-24 text-right" inputMode="decimal" value={mats[m.materialId]} onChange={(e) => setMats({ ...mats, [m.materialId]: e.target.value })} />
              <span className="w-10 text-xs text-slate-500">{m.unitName}</span>
            </div>
          ))}
        </div>
      </div>
      {keyPoints.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-sm font-semibold">{t('Đo kiểm điểm then chốt (cm) — để trống nếu không đo')}</div>
          <div className="overflow-x-auto">
            <table className="text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="p-1 text-left">{t('Điểm đo')}</th>
                  {sizes.map((s) => (
                    <th key={s} className="p-1">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {keyPoints.map((p: any) => (
                  <tr key={p.id}>
                    <td className="p-1 pr-3">
                      {p.code} · {p.name} <span className="text-xs text-slate-500">±{p.tolCm}</span>
                    </td>
                    {sizes.map((s) => {
                      const k = `${p.id}|${s}`;
                      const v = parseDec(meas[k] ?? '');
                      const spec = p.values[s];
                      const bad = v !== null && spec !== undefined && spec !== null && !withinTolerance(v, spec, p.tolCm);
                      return (
                        <td key={s} className="p-1">
                          <Input className={cx('h-8 w-20 text-right', bad && 'border-red-500 bg-red-50')} inputMode="decimal" placeholder={spec ?? ''} value={meas[k] ?? ''} onChange={(e) => setMeas({ ...meas, [k]: e.target.value })} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Field label={t('Ghi chú QC')} className="mt-3">
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
