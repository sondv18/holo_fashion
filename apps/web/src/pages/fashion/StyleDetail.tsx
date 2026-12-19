// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết một mẫu: mã kho màu × size, 6 bước, tech pack (phiên bản + file), bảng thông số POM, định mức BOM & giá vốn dự tính.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Factory, Paperclip, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { STEP_STATUSES } from '@fashion/shared';
import { api, errMsg, request } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { dt, money } from '../../lib/format.ts';
import { parseDec, pct, stepStatusLabel, styleStatusLabel } from '../../lib/fashion.ts';
import { Badge, Button, Card, Checkbox, Input, Loading, MoneyInput, PageHeader, Select, Table, Tabs, Textarea, cx } from '../../components/ui.tsx';
import { confirmDialog } from '../../components/dialogs.tsx';
import { StyleForm } from './Styles.tsx';
import { NewBatch } from './Batches.tsx';

type Tab = 'variants' | 'steps' | 'tech' | 'pom' | 'bom';

export default function StyleDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const can = useApp((s) => s.can);
  const [tab, setTab] = useState<Tab>('variants');
  const [edit, setEdit] = useState(false);
  const [batch, setBatch] = useState(false);
  const s = useQuery({ queryKey: ['style', id], queryFn: () => api.get<any>(`/fashion/styles/${id}`) });
  if (!s.data) return <Loading />;
  const x = s.data;
  return (
    <div>
      <PageHeader
        title={`${x.code} · ${x.name}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => nav('/styles')}>
              <ArrowLeft size={16} /> {t('Danh sách')}
            </Button>
            {can('production.manage') && (
              <Button data-tour="style-new-batch" variant="secondary" onClick={() => setBatch(true)}>
                <Factory size={16} /> {t('Tạo lô gia công')}
              </Button>
            )}
            {can('fashion.write') && (
              <Button onClick={() => setEdit(true)}>
                <Pencil size={16} /> {t('Sửa mẫu')}
              </Button>
            )}
          </>
        }
      >
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          <Badge color={x.status === 'active' ? 'green' : x.status === 'dev' ? 'amber' : 'slate'}>{styleStatusLabel(x.status)}</Badge>
          {x.collection && <span>{x.collection}</span>}
          <span>{t('Giá bán {p}', { p: money(x.retailPriceMinor) })}</span>
          <span>{t('Dự kiến {n} cái', { n: x.plannedQty })}</span>
          {can('reports.view') && <span>{t('R&D {a} · đã phân bổ {b}', { a: money(x.rndCostMinor), b: money(x.rndAmortizedMinor) })}</span>}
        </div>
      </PageHeader>
      <div data-tour="style-tabs">
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { value: 'variants', label: t('Mã kho ({n})', { n: x.variants.filter((v: any) => v.active).length }) },
          { value: 'steps', label: t('Tiến độ 6 bước') },
          { value: 'tech', label: t('Tech pack') },
          { value: 'pom', label: t('Thông số (POM)') },
          { value: 'bom', label: t('Định mức & giá vốn') },
        ]}
      />
      </div>
      <div className="mt-4">
        {tab === 'variants' && <Variants x={x} />}
        {tab === 'steps' && <Steps x={x} />}
        {tab === 'tech' && <TechPack x={x} />}
        {tab === 'pom' && <Pom x={x} />}
        {tab === 'bom' && <Bom x={x} />}
      </div>
      {edit && <StyleForm style={x} onClose={() => setEdit(false)} />}
      {batch && <NewBatch styleId={x.id} onClose={() => setBatch(false)} onSaved={(bid) => nav(`/batches/${bid}`)} />}
    </div>
  );
}

function Variants({ x }: { x: any }) {
  const can = useApp((s) => s.can);
  return (
    <Table
      rows={x.variants}
      rowKey={(v: any) => v.productId}
      empty={t('Chưa có mã kho')}
      columns={[
        {
          key: 'sku',
          header: t('Mã kho'),
          primary: true,
          render: (v: any) => (
            <span className={cx('font-mono', !v.active && 'text-slate-400 line-through')}>
              {v.sku}
            </span>
          ),
        },
        { key: 'c', header: t('Màu'), render: (v: any) => v.colorwayName },
        { key: 's', header: t('Size'), render: (v: any) => v.size },
        { key: 'q', header: t('Tồn'), align: 'right', render: (v: any) => <span className={v.qtyOnHand <= 0 ? 'text-red-600' : ''}>{v.qtyOnHand}</span> },
        { key: 'p', header: t('Giá bán'), align: 'right', render: (v: any) => <span className="tabular">{money(v.retailPriceMinor)}</span> },
        ...(can('reports.view') ? [{ key: 'cost', header: t('Giá vốn BQ'), align: 'right' as const, render: (v: any) => <span className="tabular">{money(v.avgCostMinor)}</span> }] : []),
      ]}
    />
  );
}

function Steps({ x }: { x: any }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const save = async (step: number, status: string, note: string | null) => {
    try {
      await api.put(`/fashion/styles/${x.id}/steps/${step}`, { status, note: note || null });
      void qc.invalidateQueries({ queryKey: ['style', x.id] });
      void qc.invalidateQueries({ queryKey: ['styles'] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <ol className="space-y-2">
      {x.steps.map((st: any) => (
        <li key={st.step} className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold', st.status === 'done' ? 'bg-green-600 text-white' : st.status === 'doing' ? 'bg-amber-400 text-white' : 'bg-slate-200 text-slate-600')}>{st.step}</span>
          <div className="min-w-48 flex-1">
            <div className="font-semibold">{t(st.name)}</div>
            {st.updatedAt && (
              <div className="text-xs text-slate-500">
                {dt(st.updatedAt)} · {st.updatedBy}
              </div>
            )}
            <Input
              className="mt-1 h-8 text-sm"
              placeholder={t('Ghi chú bước này…')}
              defaultValue={st.note ?? ''}
              disabled={!can('fashion.write')}
              onBlur={(e) => {
                if ((e.target.value || null) !== (st.note || null)) void save(st.step, st.status, e.target.value);
              }}
            />
          </div>
          <Select className="w-36" value={st.status} disabled={!can('fashion.write')} onChange={(e) => void save(st.step, e.target.value, st.note)} aria-label={t('Trạng thái')}>
            {STEP_STATUSES.map((v) => (
              <option key={v} value={v}>
                {stepStatusLabel(v)}
              </option>
            ))}
          </Select>
        </li>
      ))}
    </ol>
  );
}

function TechPack({ x }: { x: any }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const [ver, setVer] = useState({ version: '', note: '' });
  const [verId, setVerId] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['style', x.id] });
  const addVersion = async () => {
    try {
      await api.post(`/fashion/styles/${x.id}/versions`, { version: ver.version, note: ver.note || null });
      setVer({ version: '', note: '' });
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const upload = async (file: File) => {
    setBusy(true);
    try {
      const qs = new URLSearchParams({ fileName: file.name, mime: file.type || 'application/octet-stream', ...(verId ? { versionId: verId } : {}) });
      await request('POST', `/fashion/styles/${x.id}/files?${qs}`, { raw: file });
      toast(t('Đã đính kèm {f}', { f: file.name }));
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const del = async (f: any) => {
    if (!(await confirmDialog(t('Xóa file?'), f.fileName, t('Xóa'), true))) return;
    try {
      await api.del(`/fashion/files/${f.id}`);
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const groups = [...x.versions.map((v: any) => ({ ...v, files: x.files.filter((f: any) => f.versionId === v.id) })), { id: null, version: t('Chưa gắn phiên bản'), files: x.files.filter((f: any) => !f.versionId) }];
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        {groups
          .filter((g) => g.id || g.files.length)
          .map((g) => (
            <Card key={g.id ?? 'none'} title={g.version}>
              {g.note && <p className="mb-2 text-sm text-slate-600">{g.note}</p>}
              {g.createdAt && (
                <p className="mb-2 text-xs text-slate-500">
                  {dt(g.createdAt)} · {g.createdBy}
                </p>
              )}
              {g.files.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {g.files.map((f: any) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 py-1.5">
                      <a className="flex items-center gap-2 text-brand-700 hover:underline" href={`/api/v1/fashion/files/${f.id}`} target="_blank" rel="noreferrer">
                        <Paperclip size={14} /> {f.fileName}
                      </a>
                      <span className="flex items-center gap-2 text-xs text-slate-500">
                        {Math.ceil(f.sizeBytes / 1024)} KB
                        {can('fashion.write') && (
                          <button type="button" className="p-1 hover:text-red-600" onClick={() => void del(f)} aria-label={t('Xóa file')}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400">{t('Chưa có file')}</p>
              )}
            </Card>
          ))}
      </div>
      {can('fashion.write') && (
        <div className="space-y-4">
          <Card title={t('Thêm phiên bản tech pack')}>
            <div className="space-y-2">
              <Input placeholder={t('VD: V1.0')} value={ver.version} onChange={(e) => setVer({ ...ver, version: e.target.value })} />
              <Textarea rows={2} placeholder={t('Thay đổi so với bản trước…')} value={ver.note} onChange={(e) => setVer({ ...ver, note: e.target.value })} />
              <Button size="sm" disabled={!ver.version.trim()} onClick={() => void addVersion()}>
                <Plus size={14} /> {t('Thêm phiên bản')}
              </Button>
            </div>
          </Card>
          <Card title={t('Đính kèm file')}>
            <div className="space-y-2">
              <Select value={verId} onChange={(e) => setVerId(e.target.value)} aria-label={t('Phiên bản')}>
                <option value="">{t('— Không gắn phiên bản —')}</option>
                {x.versions.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.version}
                  </option>
                ))}
              </Select>
              <label className={cx('flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 p-4 text-sm hover:bg-slate-50', busy && 'opacity-50')}>
                <Upload size={16} /> {t('Chọn file (PDF, ảnh, Excel, AI…, tối đa 10 MB)')}
                <input
                  type="file"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void upload(f);
                  }}
                />
              </label>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

interface PomRow {
  code: string;
  name: string;
  tol: string;
  isKey: boolean;
  method: string;
  values: Record<string, string>;
}

function Pom({ x }: { x: any }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const sizes: string[] = x.sizes;
  const [rows, setRows] = useState<PomRow[]>(() =>
    x.pom.map((p: any) => ({ code: p.code, name: p.name, tol: String(p.tolCm), isKey: p.isKey, method: p.method ?? '', values: Object.fromEntries(sizes.map((s) => [s, p.values[s] === undefined || p.values[s] === null ? '' : String(p.values[s])])) })),
  );
  const [dirty, setDirty] = useState(false);
  const upd = (i: number, p: Partial<PomRow>) => {
    setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
    setDirty(true);
  };
  const save = async () => {
    try {
      await api.put(`/fashion/styles/${x.id}/pom`, {
        points: rows.map((r) => ({ code: r.code.trim(), name: r.name.trim(), tolCm: parseDec(r.tol) ?? 0, isKey: r.isKey, method: r.method || null, values: Object.fromEntries(sizes.map((s) => [s, parseDec(r.values[s] ?? '')])) })),
      });
      toast(t('Đã lưu bảng thông số'));
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ['style', x.id] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const ro = !can('fashion.write');
  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">{t('Đơn vị cm. Điểm đo then chốt được đối chiếu khi nghiệm thu lô (QC) theo dung sai ±.')}</p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="p-2">{t('Mã')}</th>
              <th className="p-2">{t('Điểm đo')}</th>
              {sizes.map((s) => (
                <th key={s} className="p-2 text-right">
                  {s}
                </th>
              ))}
              <th className="p-2 text-right">{t('Dung sai ±')}</th>
              <th className="p-2">{t('Then chốt')}</th>
              <th className="p-2">{t('Cách đo')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="p-1">
                  <Input className="h-8 w-16" value={r.code} disabled={ro} onChange={(e) => upd(i, { code: e.target.value })} />
                </td>
                <td className="p-1">
                  <Input className="h-8 min-w-40" value={r.name} disabled={ro} onChange={(e) => upd(i, { name: e.target.value })} />
                </td>
                {sizes.map((s) => (
                  <td key={s} className="p-1">
                    <Input className="h-8 w-16 text-right" inputMode="decimal" value={r.values[s] ?? ''} disabled={ro} onChange={(e) => upd(i, { values: { ...r.values, [s]: e.target.value } })} />
                  </td>
                ))}
                <td className="p-1">
                  <Input className="h-8 w-16 text-right" inputMode="decimal" value={r.tol} disabled={ro} onChange={(e) => upd(i, { tol: e.target.value })} />
                </td>
                <td className="p-1 text-center">
                  <Checkbox checked={r.isKey} disabled={ro} onChange={(v) => upd(i, { isKey: v })} label="" />
                </td>
                <td className="p-1">
                  <Input className="h-8 min-w-40" value={r.method} disabled={ro} onChange={(e) => upd(i, { method: e.target.value })} />
                </td>
                <td className="p-1">
                  {!ro && (
                    <button
                      type="button"
                      className="p-1 text-slate-400 hover:text-red-600"
                      aria-label={t('Xóa dòng')}
                      onClick={() => {
                        setRows(rows.filter((_, k) => k !== i));
                        setDirty(true);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!ro && (
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setRows([...rows, { code: String.fromCharCode(65 + (rows.length % 26)), name: '', tol: '1', isKey: false, method: '', values: {} }]);
              setDirty(true);
            }}
          >
            <Plus size={14} /> {t('Thêm điểm đo')}
          </Button>
          <Button size="sm" disabled={!dirty || rows.some((r) => !r.code.trim() || !r.name.trim())} onClick={() => void save()}>
            {t('Lưu bảng thông số')}
          </Button>
        </div>
      )}
    </div>
  );
}

interface BomRow {
  colorwayId: string;
  lineType: 'material' | 'cost';
  materialId: string;
  name: string;
  qty: string;
  waste: string;
  unitCostMinor: number | null;
  note: string;
}

function Bom({ x }: { x: any }) {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const materials = useQuery({ queryKey: ['materials', '', false], queryFn: () => api.get<any[]>('/fashion/materials?q=') });
  const [rows, setRows] = useState<BomRow[]>(() =>
    x.bom.map((l: any) => ({ colorwayId: l.colorwayId ?? '', lineType: l.lineType, materialId: l.materialId ?? '', name: l.name ?? '', qty: String(l.qtyMilli / 1000), waste: String(l.wasteBp / 100), unitCostMinor: l.unitCostMinor, note: l.note ?? '' })),
  );
  const [dirty, setDirty] = useState(false);
  const ro = !can('fashion.write');
  const showCost = can('reports.view');
  const upd = (i: number, p: Partial<BomRow>) => {
    setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
    setDirty(true);
  };
  const add = (lineType: 'material' | 'cost') => {
    setRows([...rows, { colorwayId: '', lineType, materialId: '', name: '', qty: '1', waste: '0', unitCostMinor: null, note: '' }]);
    setDirty(true);
  };
  const save = async () => {
    try {
      await api.put(`/fashion/styles/${x.id}/bom`, {
        lines: rows.map((r) => ({
          colorwayId: r.colorwayId || null,
          lineType: r.lineType,
          materialId: r.lineType === 'material' ? r.materialId || null : null,
          name: r.name || null,
          qtyMilli: Math.round((parseDec(r.qty) ?? 0) * 1000),
          wasteBp: Math.round((parseDec(r.waste) ?? 0) * 100),
          unitCostMinor: r.unitCostMinor,
          note: r.note || null,
        })),
      });
      toast(t('Đã lưu định mức'));
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ['style', x.id] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const matOf = (id: string) => materials.data?.find((m) => m.id === id);
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="p-2">{t('Loại')}</th>
              <th className="p-2">{t('Vật tư / khoản chi phí')}</th>
              <th className="p-2">{t('Áp cho màu')}</th>
              <th className="p-2 text-right">{t('Định mức / cái')}</th>
              <th className="p-2 text-right">{t('Hao hụt %')}</th>
              {showCost && <th className="p-2 text-right">{t('Đơn giá')}</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const m = matOf(r.materialId);
              return (
                <tr key={i} className="border-t border-slate-100">
                  <td className="p-2 text-xs">{r.lineType === 'material' ? t('Vật tư') : t('Chi phí')}</td>
                  <td className="p-1">
                    {r.lineType === 'material' ? (
                      <Select className="h-8 min-w-48" value={r.materialId} disabled={ro} onChange={(e) => upd(i, { materialId: e.target.value })}>
                        <option value="">{t('— Chọn vật tư —')}</option>
                        {(materials.data ?? []).map((mm) => (
                          <option key={mm.id} value={mm.id}>
                            {mm.name} ({mm.unitName})
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input className="h-8 min-w-48" placeholder={t('VD: Công may, in, wash')} value={r.name} disabled={ro} onChange={(e) => upd(i, { name: e.target.value })} />
                    )}
                  </td>
                  <td className="p-1">
                    <Select className="h-8 w-32" value={r.colorwayId} disabled={ro} onChange={(e) => upd(i, { colorwayId: e.target.value })}>
                      <option value="">{t('Mọi màu')}</option>
                      {x.colorways
                        .filter((c: any) => c.active)
                        .map((c: any) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </Select>
                  </td>
                  <td className="p-1">
                    {r.lineType === 'material' ? (
                      <div className="flex items-center justify-end gap-1">
                        <Input className="h-8 w-20 text-right" inputMode="decimal" value={r.qty} disabled={ro} onChange={(e) => upd(i, { qty: e.target.value })} />
                        <span className="w-10 text-xs text-slate-500">{m?.unitName ?? ''}</span>
                      </div>
                    ) : (
                      <span className="block pr-11 text-right text-slate-400">—</span>
                    )}
                  </td>
                  <td className="p-1">
                    {r.lineType === 'material' ? (
                      <Input className="ml-auto h-8 w-16 text-right" inputMode="decimal" value={r.waste} disabled={ro} onChange={(e) => upd(i, { waste: e.target.value })} />
                    ) : (
                      <span className="block pr-3 text-right text-slate-400">—</span>
                    )}
                  </td>
                  {showCost && (
                    <td className="p-1">
                      <MoneyInput className="ml-auto h-8 w-28 text-right" value={r.unitCostMinor} placeholder={m ? money(m.avgCostMinor) : ''} disabled={ro} onChange={(v) => upd(i, { unitCostMinor: v })} />
                    </td>
                  )}
                  <td className="p-1">
                    {!ro && (
                      <button
                        type="button"
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label={t('Xóa dòng')}
                        onClick={() => {
                          setRows(rows.filter((_, k) => k !== i));
                          setDirty(true);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="p-4 text-center text-slate-400">
                  {t('Chưa có định mức')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!ro && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => add('material')}>
            <Plus size={14} /> {t('Thêm vật tư')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => add('cost')}>
            <Plus size={14} /> {t('Thêm chi phí')}
          </Button>
          <Button size="sm" disabled={!dirty || rows.some((r) => r.lineType === 'material' && !r.materialId)} onClick={() => void save()}>
            {t('Lưu định mức')}
          </Button>
          <Link to="/materials" className="ml-auto self-center text-sm text-brand-700 hover:underline">
            {t('Quản lý vật tư →')}
          </Link>
        </div>
      )}
      {showCost && (
        <Card title={t('Giá vốn dự tính / cái (theo định mức đã lưu)')}>
          <Table
            rows={x.estimate}
            rowKey={(e: any) => e.colorwayId}
            columns={[
              { key: 'c', header: t('Màu'), primary: true, render: (e: any) => e.colorwayName },
              { key: 'm', header: t('Vật tư'), align: 'right', render: (e: any) => money(e.materialMinor) },
              { key: 'o', header: t('Chi phí'), align: 'right', render: (e: any) => money(e.costMinor) },
              { key: 'v', header: t('VAT đầu vào'), align: 'right', render: (e: any) => money(e.vatMinor) },
              { key: 'r', header: t('R&D phân bổ'), align: 'right', render: (e: any) => money(e.rndMinor) },
              { key: 't', header: t('Tổng / cái'), align: 'right', render: (e: any) => <b className="tabular">{money(e.totalMinor)}</b> },
              {
                key: 'mg',
                header: t('Biên lãi gộp'),
                align: 'right',
                render: (e: any) => (x.retailPriceMinor > 0 ? pct(Math.round(((x.retailPriceMinor - e.totalMinor) / x.retailPriceMinor) * 10000)) : '—'),
              },
            ]}
          />
          <p className="mt-2 text-xs text-slate-500">
            {t('Đơn giá để trống thì lấy giá vốn bình quân của vật tư. Lượng dùng = định mức × (1 + hao hụt %).')}
          </p>
        </Card>
      )}
    </div>
  );
}
