// SPDX-License-Identifier: GPL-3.0-or-later
// Nhập dữ liệu từ file Excel vận hành (tồn kho, định mức, vật tư, giá, đơn hàng): xem trước rồi mới ghi.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { download, errMsg, request } from '../../lib/api.ts';
import { api } from '../../lib/api.ts';
import { toast } from '../../lib/store.ts';
import { t } from '../../lib/i18n.ts';
import { Alert, Button, Card, Field, PageHeader, Select, Stat, cx } from '../../components/ui.tsx';

export default function Import() {
  const qc = useQueryClient();
  const drops = useQuery({ queryKey: ['drops'], queryFn: () => api.get<any[]>('/fashion/drops') });
  const [file, setFile] = useState<File | null>(null);
  const [dropId, setDropId] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ mode: 'preview' | 'commit'; data: any } | null>(null);
  const run = async (mode: 'preview' | 'commit') => {
    if (!file) return;
    setBusy(true);
    try {
      const data = await request('POST', `/fashion/import/${mode}${dropId ? `?dropId=${dropId}` : ''}`, { raw: file });
      setRes({ mode, data });
      if (mode === 'commit') {
        toast(t('Đã nhập dữ liệu'));
        void qc.invalidateQueries();
      }
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const s = res?.data;
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Nhập từ Excel')}
        actions={
          <Button variant="secondary" onClick={() => void download('/fashion/import/template', 'mau-nhap-holo-fashion.xlsx').catch((e) => toast(errMsg(e), 'error'))}>
            <Download size={16} /> {t('Tải file mẫu')}
          </Button>
        }
      />
      <Card>
        <div className="space-y-2 text-sm text-slate-600">
          <p>{t('Đọc file Excel vận hành có các bảng: tồn kho theo mã (SKU – màu – size), định mức nguyên phụ liệu, vật tư dư, giá bán và đơn hàng. Mỗi bảng được nhận diện theo dòng tiêu đề, không cần đúng tên sheet.')}</p>
          <p>{t('Mẫu và mã kho được tạo theo tên sản phẩm; tồn đầu kỳ chỉ ghi cho mã chưa có phát sinh; đơn trùng số đơn sẽ bỏ qua. Bấm "Xem trước" để kiểm tra — chưa ghi gì vào dữ liệu.')}</p>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className={cx('flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 p-3 text-sm hover:bg-slate-50 md:col-span-2')}>
            <FileSpreadsheet size={18} />
            <span className="truncate">{file ? file.name : t('Chọn file .xlsx…')}</span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setRes(null);
              }}
            />
          </label>
          <Field label={t('Gắn đơn vào drop')}>
            <Select value={dropId} onChange={(e) => setDropId(e.target.value)}>
              <option value="">{t('— Không —')}</option>
              {(drops.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} · {d.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" disabled={!file} loading={busy && res?.mode !== 'preview'} onClick={() => void run('preview')}>
            {t('Xem trước')}
          </Button>
          <Button disabled={!file || res?.mode !== 'preview' || busy} onClick={() => void run('commit')}>
            <Upload size={16} /> {t('Ghi vào dữ liệu')}
          </Button>
        </div>
      </Card>
      {s && (
        <Card title={res!.mode === 'preview' ? t('Kết quả xem trước (chưa ghi)') : t('Đã ghi vào dữ liệu')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Stat label={t('Mẫu')} value={s.styles} />
            <Stat label={t('Mã kho')} value={s.variants} />
            <Stat label={t('Vật tư')} value={s.materials} />
            <Stat label={t('Mẫu có định mức')} value={s.bomStyles} />
            <Stat label={t('Tồn đầu kỳ (cái)')} value={s.openingQty} />
            <Stat label={t('Đơn hàng')} value={s.orders} />
            <Stat label={t('Lỗi')} value={s.errors.length} tone={s.errors.length ? 'red' : 'green'} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            {t('Dòng đọc được: tồn kho {a}, định mức {b}, vật tư {c}, giá {d}, đơn {e}.', { a: s.sections.stock, b: s.sections.bom, c: s.sections.material, d: s.sections.price, e: s.sections.order })}
          </p>
          {s.errors.length > 0 && (
            <div className="mt-3">
              <Alert kind="warn">{t('Các dòng lỗi dưới đây sẽ bị bỏ qua khi ghi.')}</Alert>
              <ul className="mt-2 max-h-72 overflow-y-auto text-sm">
                {s.errors.map((e: any, i: number) => (
                  <li key={i} className="border-b border-slate-100 py-1">
                    <span className="text-slate-500">
                      {e.sheet} · {t('dòng {n}', { n: e.row })}:
                    </span>{' '}
                    {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
