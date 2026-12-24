// SPDX-License-Identifier: GPL-3.0-or-later
// Drop (đợt mở bán): danh sách + tạo nhanh.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { api, errMsg } from '../../lib/api.ts';
import { toast, useApp } from '../../lib/store.ts';
import { t, viDates } from '../../lib/i18n.ts';
import { dropStatusLabel } from '../../lib/fashion.ts';
import { Badge, Button, Field, Input, Modal, PageHeader, Table } from '../../components/ui.tsx';

export const DROP_COLOR: Record<string, 'slate' | 'green' | 'amber'> = { planning: 'amber', selling: 'green', closed: 'slate' };

export default function Drops() {
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const nav = useNavigate();
  const [creating, setCreating] = useState<{ code: string; name: string; launchDate: string; preorderSlots: number } | null>(null);
  const list = useQuery({ queryKey: ['drops'], queryFn: () => api.get<any[]>('/fashion/drops') });
  const create = async () => {
    try {
      const r = await api.post<any>('/fashion/drops', { ...creating, code: creating!.code.trim().toUpperCase(), launchDate: creating!.launchDate || null });
      void qc.invalidateQueries({ queryKey: ['drops'] });
      nav(`/drops/${r.id}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <div>
      <PageHeader
        title={t('Drop & định giá')}
        actions={
          can('drops.manage') && (
            <Button data-tour="drops-add" onClick={() => setCreating({ code: '', name: '', launchDate: '', preorderSlots: 0 })}>
              <Plus size={16} /> {t('Drop mới')}
            </Button>
          )
        }
      />
      <div data-tour="drops-list">
      <Table
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={(r) => nav(`/drops/${r.id}`)}
        empty={t('Chưa có drop nào')}
        columns={[
          {
            key: 'code',
            header: t('Drop'),
            primary: true,
            render: (r) => (
              <div>
                <div className="font-semibold">{r.code}</div>
                <div className="text-xs text-slate-500">{r.name}</div>
              </div>
            ),
          },
          { key: 'date', header: t('Ngày mở bán'), render: (r) => viDates(r.launchDate ?? '—') },
          { key: 'styles', header: t('Mẫu'), align: 'right', render: (r) => r.styleCount },
          { key: 'qty', header: t('SL dự kiến'), align: 'right', render: (r) => r.plannedQty },
          { key: 'pre', header: t('Pre-order'), align: 'right', render: (r) => (r.preorderSlots ? `${r.preorderUsed}/${r.preorderSlots}` : '—') },
          { key: 'orders', header: t('Đơn'), align: 'right', render: (r) => r.orderCount },
          { key: 'st', header: t('Trạng thái'), render: (r) => <Badge color={DROP_COLOR[r.status]}>{dropStatusLabel(r.status)}</Badge> },
        ]}
      />
      </div>
      {creating && (
        <Modal
          open
          size="sm"
          onClose={() => setCreating(null)}
          title={t('Drop mới')}
          footer={
            <Button disabled={!creating.code.trim() || !creating.name.trim()} onClick={() => void create()}>
              {t('Tạo drop')}
            </Button>
          }
        >
          <div className="space-y-3">
            <Field label={t('Mã drop *')}>
              <Input autoFocus placeholder="SS27-D1" value={creating.code} onChange={(e) => setCreating({ ...creating, code: e.target.value })} />
            </Field>
            <Field label={t('Tên drop *')}>
              <Input value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} />
            </Field>
            <Field label={t('Ngày mở bán')}>
              <Input type="date" value={creating.launchDate} onChange={(e) => setCreating({ ...creating, launchDate: e.target.value })} />
            </Field>
            <Field label={t('Số suất pre-order (0 = không mở)')}>
              <Input type="number" min={0} value={creating.preorderSlots} onChange={(e) => setCreating({ ...creating, preorderSlots: Math.max(0, Number(e.target.value) || 0) })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
