// SPDX-License-Identifier: GPL-3.0-or-later
// Lô gia công tại xưởng: danh sách + tạo lô (mẫu × số lượng theo màu-size).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { BATCH_STATUSES } from '@fashion/shared';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t, viDates } from '../../lib/i18n.ts';
import { d, money } from '../../lib/format.ts';
import { batchStatusLabel } from '../../lib/fashion.ts';
import { Badge, Button, Field, Input, Modal, PageHeader, Select, Table, Textarea } from '../../components/ui.tsx';

export const BATCH_COLOR: Record<string, 'slate' | 'green' | 'red' | 'amber' | 'blue'> = { draft: 'slate', in_progress: 'amber', received: 'green', cancelled: 'red' };

export function NewBatch({ styleId: initialStyle, onClose, onSaved }: { styleId?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const qc = useQueryClient();
  const styles = useQuery({ queryKey: ['styles', '', ''], queryFn: () => api.get<any[]>('/fashion/styles?q=&status=') });
  const factories = useQuery({ queryKey: ['suppliers', ''], queryFn: () => api.get<any[]>('/suppliers?q=') });
  const drops = useQuery({ queryKey: ['drops'], queryFn: () => api.get<any[]>('/fashion/drops') });
  const [styleId, setStyleId] = useState(initialStyle ?? '');
  const style = useQuery({ queryKey: ['style', styleId], queryFn: () => api.get<any>(`/fashion/styles/${styleId}`), enabled: !!styleId });
  const [f, setF] = useState({ factoryId: '', dropId: '', dueDate: '', note: '' });
  const [qty, setQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const variants = (style.data?.variants ?? []).filter((v: any) => v.active);
  const colorways: any[] = (style.data?.colorways ?? []).filter((c: any) => c.active);
  const sizes: string[] = style.data?.sizes ?? [];
  const total = Object.values(qty).reduce((a, b) => a + b, 0);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.post<any>('/fashion/batches', {
        styleId,
        factoryId: f.factoryId || null,
        dropId: f.dropId || null,
        dueDate: f.dueDate || null,
        note: f.note || null,
        lines: variants.map((v: any) => ({ productId: v.productId, qty: qty[v.productId] ?? 0 })).filter((l: any) => l.qty > 0),
      });
      toast(t('Đã tạo lô gia công'));
      void qc.invalidateQueries({ queryKey: ['batches'] });
      onSaved?.(r.id);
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
      size="lg"
      onClose={onClose}
      title={t('Lô gia công mới')}
      footer={
        <Button onClick={() => void save()} loading={busy} disabled={!styleId || total <= 0}>
          {t('Tạo lô ({n} cái)', { n: total })}
        </Button>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('Mẫu *')}>
          <Select
            value={styleId}
            onChange={(e) => {
              setStyleId(e.target.value);
              setQty({});
            }}
          >
            <option value="">{t('— Chọn mẫu —')}</option>
            {(styles.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Xưởng gia công')}>
          <Select value={f.factoryId} onChange={(e) => setF({ ...f, factoryId: e.target.value })}>
            <option value="">{t('— Chưa chọn —')}</option>
            {(factories.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Thuộc drop')}>
          <Select value={f.dropId} onChange={(e) => setF({ ...f, dropId: e.target.value })}>
            <option value="">{t('— Không —')}</option>
            {(drops.data ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Hạn giao')}>
          <Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
        </Field>
      </div>
      {styleId && (
        <div className="mt-4 overflow-x-auto">
          <table className="text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="p-1 text-left">{t('Màu \\ Size')}</th>
                {sizes.map((s) => (
                  <th key={s} className="p-1">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {colorways.map((c) => (
                <tr key={c.id}>
                  <td className="p-1 pr-3">{c.name}</td>
                  {sizes.map((s) => {
                    const v = variants.find((x: any) => x.colorwayId === c.id && x.size === s);
                    return (
                      <td key={s} className="p-1">
                        {v && <Input type="number" min={0} className="h-8 w-20 text-right" value={qty[v.productId] ?? ''} onChange={(e) => setQty({ ...qty, [v.productId]: Math.max(0, Number(e.target.value) || 0) })} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">{t('Vật tư và chi phí của lô được tính sẵn từ định mức của mẫu; sửa được trong chi tiết lô trước khi nhận hàng.')}</p>
        </div>
      )}
      <Field label={t('Ghi chú')} className="mt-3">
        <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </Field>
    </Modal>
  );
}

export default function Batches() {
  const can = useApp((s) => s.can);
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ['batches', status], queryFn: () => api.get<any[]>(`/fashion/batches?status=${status}`) });
  return (
    <div>
      <PageHeader
        title={t('Lô gia công')}
        actions={
          can('production.manage') && (
            <Button data-tour="batches-add" onClick={() => setCreating(true)}>
              <Plus size={16} /> {t('Lô mới')}
            </Button>
          )
        }
      />
      <Select className="mb-3 w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('Trạng thái')}>
        <option value="">{t('Mọi trạng thái')}</option>
        {BATCH_STATUSES.map((s) => (
          <option key={s} value={s}>
            {batchStatusLabel(s)}
          </option>
        ))}
      </Select>
      <div data-tour="batches-list">
      <Table
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={(r) => nav(`/batches/${r.id}`)}
        empty={t('Chưa có lô gia công')}
        columns={[
          {
            key: 'no',
            header: t('Lô'),
            primary: true,
            render: (r) => (
              <div>
                <div className="font-semibold">{r.batchNo}</div>
                <div className="text-xs text-slate-500">
                  {r.styleCode} · {r.styleName}
                </div>
              </div>
            ),
          },
          { key: 'f', header: t('Xưởng'), render: (r) => r.factoryName ?? '—' },
          { key: 'drop', header: t('Drop'), render: (r) => r.dropName ?? '—' },
          { key: 'due', header: t('Hạn giao'), render: (r) => viDates(r.dueDate ?? '—') },
          { key: 'q', header: t('SL đặt / đạt'), align: 'right', render: (r) => `${r.qtyPlanned} / ${r.qtyPassed ?? '—'}` },
          { key: 'stg', header: t('Công đoạn'), render: (r) => `${r.stagesDone}/${r.stagesTotal}` },
          ...(can('reports.view') ? [{ key: 'cost', header: t('Giá vốn / cái'), align: 'right' as const, render: (r: any) => <span className="tabular">{money(r.unitCostMinor)}</span> }] : []),
          {
            key: 'st',
            header: t('Trạng thái'),
            render: (r) => (
              <div>
                <Badge color={BATCH_COLOR[r.status]}>{batchStatusLabel(r.status)}</Badge>
                {r.receivedAt && <div className="text-xs text-slate-500">{d(r.receivedAt)}</div>}
              </div>
            ),
          },
        ]}
      />
      </div>
      {creating && <NewBatch onClose={() => setCreating(false)} onSaved={(id) => nav(`/batches/${id}`)} />}
    </div>
  );
}
