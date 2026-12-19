// SPDX-License-Identifier: GPL-3.0-or-later
// Danh sách mẫu thiết kế + hộp thoại tạo / sửa mẫu (màu, size → mã kho tự sinh).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Plus, Trash2 } from 'lucide-react';
import { STYLE_STATUSES, STYLE_STEPS, variantSku } from '@fashion/shared';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { money } from '../../lib/format.ts';
import { styleStatusLabel } from '../../lib/fashion.ts';
import { Badge, Button, Field, Input, Modal, MoneyInput, PageHeader, Select, Table, Textarea } from '../../components/ui.tsx';

const STATUS_COLOR: Record<string, 'slate' | 'green' | 'amber' | 'blue' | 'red'> = { dev: 'amber', active: 'green', archived: 'slate' };

export function StyleForm({ style, onClose, onSaved }: { style?: any; onClose: () => void; onSaved?: (id: string) => void }) {
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ['fashion-settings'], queryFn: () => api.get<any>('/fashion/settings') });
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.get<any[]>('/categories') });
  const [f, setF] = useState(() => ({
    code: style?.code ?? '',
    name: style?.name ?? '',
    categoryId: style?.categoryId ?? '',
    collection: style?.collection ?? '',
    sizes: (style?.sizes ?? []).join(', ') as string,
    retailPriceMinor: style?.retailPriceMinor ?? 0,
    rndCostMinor: style?.rndCostMinor ?? 0,
    plannedQty: style?.plannedQty ?? 0,
    status: style?.status ?? 'dev',
    note: style?.note ?? '',
    colorways: (style?.colorways?.filter((c: any) => c.active) ?? [{ code: '', name: '' }]) as { id?: string; code: string; name: string }[],
  }));
  const [busy, setBusy] = useState(false);
  const sizesText: string = f.sizes || (style ? '' : ((settings.data?.defaultSizes ?? []) as string[]).join(', '));
  const sizes = sizesText
    .split(/[,;\s]+/)
    .map((s: string) => s.trim().toUpperCase())
    .filter(Boolean);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const save = async () => {
    setBusy(true);
    try {
      const body = {
        ...f,
        code: f.code.trim().toUpperCase(),
        categoryId: f.categoryId || null,
        collection: f.collection || null,
        note: f.note || null,
        sizes,
        colorways: f.colorways.map((c) => ({ id: c.id, code: c.code.trim().toUpperCase(), name: c.name.trim() })),
      };
      const r = style?.id ? await api.put<any>(`/fashion/styles/${style.id}`, body) : await api.post<any>('/fashion/styles', body);
      toast(t('Đã lưu mẫu'));
      void qc.invalidateQueries({ queryKey: ['styles'] });
      void qc.invalidateQueries({ queryKey: ['style'] });
      onSaved?.(r.id);
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const ok = f.code.trim() && f.name.trim() && sizes.length && f.colorways.length && f.colorways.every((c) => c.code.trim() && c.name.trim());
  const preview = ok ? f.colorways.flatMap((c) => sizes.map((s: string) => variantSku(f.code.trim().toUpperCase(), c.code.trim().toUpperCase(), s))) : [];
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={style?.id ? t('Sửa mẫu {code}', { code: style.code }) : t('Mẫu mới')}
      footer={
        <Button onClick={() => void save()} loading={busy} disabled={!ok}>
          {t('Lưu mẫu')}
        </Button>
      }
    >
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t('Mã mẫu *')}>
          <Input value={f.code} onChange={(e) => set({ code: e.target.value })} placeholder="TEE01" />
        </Field>
        <Field label={t('Tên mẫu *')} className="md:col-span-2">
          <Input value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label={t('Nhóm hàng')}>
          <Select value={f.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            <option value="">{t('— Không —')}</option>
            {(cats.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Bộ sưu tập')}>
          <Input value={f.collection} onChange={(e) => set({ collection: e.target.value })} placeholder="SS27" />
        </Field>
        <Field label={t('Trạng thái')}>
          <Select value={f.status} onChange={(e) => set({ status: e.target.value })}>
            {STYLE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {styleStatusLabel(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Size (cách nhau dấu phẩy) *')}>
          <Input value={sizesText} onChange={(e) => set({ sizes: e.target.value })} />
        </Field>
        <Field label={t('Giá bán lẻ')}>
          <MoneyInput value={f.retailPriceMinor} onChange={(v) => set({ retailPriceMinor: v ?? 0 })} />
        </Field>
        <Field label={t('Số lượng dự kiến')}>
          <Input type="number" min={0} value={f.plannedQty} onChange={(e) => set({ plannedQty: Math.max(0, Number(e.target.value) || 0) })} />
        </Field>
        <Field label={t('Chi phí R&D (mẫu, rập, sample)')} hint={t('Phân bổ dần vào các lô gia công')}>
          <MoneyInput value={f.rndCostMinor} onChange={(v) => set({ rndCostMinor: v ?? 0 })} />
        </Field>
        <Field label={t('Ghi chú')} className="md:col-span-2">
          <Textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-sm font-semibold">{t('Màu (colorway)')}</div>
        {f.colorways.map((c, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <Input className="w-28" placeholder={t('Mã màu')} value={c.code} onChange={(e) => set({ colorways: f.colorways.map((x, k) => (k === i ? { ...x, code: e.target.value } : x)) })} />
            <Input placeholder={t('Tên màu')} value={c.name} onChange={(e) => set({ colorways: f.colorways.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
            <button type="button" className="p-2 text-slate-400 hover:text-red-600" aria-label={t('Bỏ màu')} onClick={() => set({ colorways: f.colorways.filter((_, k) => k !== i) })}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <Button size="sm" variant="secondary" onClick={() => set({ colorways: [...f.colorways, { code: '', name: '' }] })}>
          <Plus size={14} /> {t('Thêm màu')}
        </Button>
        {preview.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">
            {t('Mã kho sẽ có: {list}', { list: preview.slice(0, 12).join(', ') + (preview.length > 12 ? '…' : '') })}
          </p>
        )}
        {style?.id && <p className="mt-1 text-xs text-slate-500">{t('Bỏ màu hoặc size thì mã kho tương ứng ngừng bán, lịch sử vẫn giữ.')}</p>}
      </div>
    </Modal>
  );
}

export default function Styles() {
  const can = useApp((s) => s.can);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ['styles', q, status], queryFn: () => api.get<any[]>(`/fashion/styles?q=${encodeURIComponent(q)}&status=${status}`) });
  return (
    <div>
      <PageHeader
        title={t('Mẫu thiết kế')}
        actions={
          can('fashion.write') && (
            <Button data-tour="styles-add" onClick={() => setCreating(true)}>
              <Plus size={16} /> {t('Mẫu mới')}
            </Button>
          )
        }
      />
      <div data-tour="styles-filter" className="mb-3 flex flex-wrap gap-2">
        <Input className="max-w-sm" placeholder={t('Tìm mã, tên, bộ sưu tập…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('Trạng thái')}>
          <option value="">{t('Mọi trạng thái')}</option>
          {STYLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {styleStatusLabel(s)}
            </option>
          ))}
        </Select>
      </div>
      <div data-tour="styles-list">
      <Table
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={(r) => nav(`/styles/${r.id}`)}
        empty={t('Chưa có mẫu nào')}
        columns={[
          {
            key: 'code',
            header: t('Mẫu'),
            primary: true,
            render: (r) => (
              <div>
                <div className="font-semibold">{r.code}</div>
                <div className="text-xs text-slate-500">{r.name}</div>
              </div>
            ),
          },
          { key: 'col', header: t('Bộ sưu tập'), render: (r) => r.collection ?? '—' },
          { key: 'var', header: t('Màu × size'), render: (r) => `${r.colorwayCount} × ${r.sizes.join('/')}` },
          {
            key: 'steps',
            header: t('Tiến độ'),
            render: (r) => (
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-20 overflow-hidden rounded bg-slate-200">
                  <div className="h-full bg-brand-600" style={{ width: `${(r.stepsDone / STYLE_STEPS.length) * 100}%` }} />
                </div>
                <span className="text-xs">
                  {r.stepsDone}/{STYLE_STEPS.length}
                </span>
              </div>
            ),
          },
          { key: 'price', header: t('Giá bán'), align: 'right', render: (r) => <span className="tabular">{money(r.retailPriceMinor)}</span> },
          { key: 'qty', header: t('Tồn'), align: 'right', render: (r) => r.qtyOnHand },
          { key: 'st', header: t('Trạng thái'), render: (r) => <Badge color={STATUS_COLOR[r.status]}>{styleStatusLabel(r.status)}</Badge> },
        ]}
      />
      </div>
      {creating && <StyleForm onClose={() => setCreating(false)} onSaved={(id) => nav(`/styles/${id}`)} />}
    </div>
  );
}
