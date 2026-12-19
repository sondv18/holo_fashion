// SPDX-License-Identifier: GPL-3.0-or-later
// Vật tư & phụ liệu: vải, nhãn, bao bì… Tồn thật, MOQ, giá vốn bình quân; nhập qua phiếu nhập kho thường.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { PackagePlus, Plus } from 'lucide-react';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { money } from '../../lib/format.ts';
import { parseDec, qtyNum } from '../../lib/fashion.ts';
import { Badge, Button, Checkbox, Field, Input, Modal, PageHeader, Select, Stat, Table } from '../../components/ui.tsx';

export default function Materials() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [edit, setEdit] = useState<any | null>(null);
  const list = useQuery({ queryKey: ['materials', q, all], queryFn: () => api.get<any[]>(`/fashion/materials?q=${encodeURIComponent(q)}${all ? '&all=1' : ''}`) });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.get<any[]>('/units') });
  const rows = list.data ?? [];
  const value = rows.reduce((a, r) => a + r.valueMinor, 0);
  const save = async () => {
    try {
      const moq = parseDec(edit.moq ?? '');
      const body = { sku: edit.sku || null, name: edit.name, unitId: edit.unitId, moqMilli: moq === null ? null : Math.round(moq * 1000), active: edit.active ?? true };
      if (edit.id) await api.put(`/fashion/materials/${edit.id}`, body);
      else await api.post('/fashion/materials', body);
      toast(t('Đã lưu vật tư'));
      void qc.invalidateQueries({ queryKey: ['materials'] });
      setEdit(null);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <div>
      <PageHeader
        title={t('Vật tư & phụ liệu')}
        actions={
          <>
            {can('inventory.receive') && (
              <Button data-tour="materials-receive" variant="secondary" onClick={() => nav('/receipts')}>
                <PackagePlus size={16} /> {t('Nhập vật tư')}
              </Button>
            )}
            {can('fashion.write') && (
              <Button data-tour="materials-add" onClick={() => setEdit({ name: '', sku: '', unitId: units.data?.[0]?.id ?? '', moq: '', active: true })}>
                <Plus size={16} /> {t('Thêm vật tư')}
              </Button>
            )}
          </>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label={t('Số vật tư')} value={rows.length} />
        {can('reports.view') && <Stat label={t('Giá trị tồn vật tư')} value={money(value)} sub={t('Phần dư mang sang drop sau')} />}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input className="max-w-sm" placeholder={t('Tìm mã hoặc tên vật tư…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Checkbox checked={all} onChange={setAll} label={t('Gồm vật tư ngừng dùng')} />
      </div>
      <div data-tour="materials-list">
      <Table
        rows={rows}
        rowKey={(r) => r.id}
        onRow={can('fashion.write') ? (r) => setEdit({ ...r, moq: r.moqMilli === null ? '' : String(r.moqMilli / 1000) }) : undefined}
        empty={t('Chưa có vật tư. Thêm vật tư hoặc nhập từ Excel.')}
        columns={[
          {
            key: 'name',
            header: t('Vật tư'),
            primary: true,
            render: (r) => (
              <div>
                <div className="font-medium">
                  {r.name} {!r.active && <Badge>{t('Ngừng dùng')}</Badge>}
                </div>
                <div className="font-mono text-xs text-slate-500">{r.sku}</div>
              </div>
            ),
          },
          { key: 'unit', header: t('ĐVT'), render: (r) => r.unitName },
          {
            key: 'qty',
            header: t('Tồn thật'),
            align: 'right',
            render: (r) => <span className={r.qtyMilli <= 0 ? 'text-red-600' : ''}>{qtyNum(r.qtyMilli)}</span>,
          },
          { key: 'moq', header: t('MOQ'), align: 'right', render: (r) => (r.moqMilli ? qtyNum(r.moqMilli) : '—') },
          { key: 'cost', header: t('Giá vốn BQ'), align: 'right', render: (r) => <span className="tabular">{money(r.avgCostMinor)}</span> },
          { key: 'val', header: t('Giá trị tồn'), align: 'right', render: (r) => <span className="tabular">{money(r.valueMinor)}</span> },
          { key: 'used', header: t('Dùng cho'), align: 'right', render: (r) => t('{n} mẫu', { n: r.usedIn }) },
        ]}
      />
      </div>
      {edit && (
        <Modal
          open
          size="sm"
          onClose={() => setEdit(null)}
          title={edit.id ? t('Sửa vật tư') : t('Thêm vật tư')}
          footer={
            <Button onClick={() => void save()} disabled={!edit.name?.trim() || !edit.unitId}>
              {t('Lưu')}
            </Button>
          }
        >
          <div className="space-y-3">
            <Field label={t('Tên vật tư *')}>
              <Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label={t('Mã vật tư')} hint={t('Để trống để tự sinh')}>
              <Input value={edit.sku ?? ''} disabled={!!edit.id} onChange={(e) => setEdit({ ...edit, sku: e.target.value })} />
            </Field>
            <Field label={t('Đơn vị tính *')}>
              <Select value={edit.unitId} onChange={(e) => setEdit({ ...edit, unitId: e.target.value })}>
                <option value="">{t('— Chọn —')}</option>
                {(units.data ?? [])
                  .filter((u) => u.active || u.id === edit.unitId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={t('Số lượng mua tối thiểu (MOQ)')}>
              <Input inputMode="decimal" value={edit.moq} onChange={(e) => setEdit({ ...edit, moq: e.target.value })} />
            </Field>
            {edit.id && <Checkbox checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label={t('Đang dùng')} />}
          </div>
        </Modal>
      )}
    </div>
  );
}
