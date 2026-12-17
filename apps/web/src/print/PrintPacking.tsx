// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu đóng gói (khổ A6, mỗi đơn một trang): người nhận, hàng cần nhặt theo mã kho, ghi chú, tiền thu hộ.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.ts';
import { autoPrint } from '../lib/print.ts';
import { dt, money } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { channelLabel, orderTypeLabel } from '../lib/fashion.ts';
import { useStoreSettings } from './PrintShell.tsx';

export default function PrintPacking() {
  const [sp] = useSearchParams();
  const ids = sp.get('ids') ?? '';
  const q = useQuery({ queryKey: ['print-packing', ids], queryFn: () => api.get<any[]>(`/fashion/packing?ids=${encodeURIComponent(ids)}`) });
  const s = useStoreSettings();
  const ok = !!q.data && !!s.data;
  useEffect(() => {
    if (ok) autoPrint();
  }, [ok]);
  if (!ok) return null;
  return (
    <div className="packing">
      <style>{`
        @page { size: A6; margin: 6mm; }
        html, body, #root { height: auto; background: #fff; }
        body { margin: 0; }
        .packing { font-family: Arial, 'Segoe UI', sans-serif; font-size: 11px; color: #000; line-height: 1.35; }
        .slip { page-break-after: always; break-after: page; }
        .slip:last-child { page-break-after: auto; break-after: auto; }
        .slip h1 { font-size: 15px; margin: 0; font-weight: bold; }
        .slip table { width: 100%; border-collapse: collapse; margin-top: 4px; }
        .slip td, .slip th { border-bottom: 1px solid #999; padding: 2px 0; text-align: left; vertical-align: top; }
        .slip .r { text-align: right; }
        .slip .box { border: 1px solid #000; padding: 4px; margin-top: 4px; }
        .slip .row { display: flex; justify-content: space-between; gap: 6px; }
        @media screen { body { background: #e2e8f0; } .slip { background: #fff; width: 93mm; min-height: 136mm; margin: 12px auto; padding: 6mm; box-shadow: 0 1px 4px rgba(0,0,0,.2); } }
      `}</style>
      {q.data!.map((o) => {
        const out = o.items.filter((i: any) => i.direction === 'out');
        const back = o.items.filter((i: any) => i.direction === 'in');
        const due = o.totalMinor - o.paidMinor;
        return (
          <div key={o.id} className="slip">
            <div className="row">
              <div>
                <h1>{t('PHIẾU ĐÓNG GÓI')}</h1>
                <div>{s.data.name}</div>
              </div>
              <div className="r">
                <div style={{ fontWeight: 'bold', fontSize: 14 }}>{o.orderNo}</div>
                {o.preorderNo && <div>{t('Pre-order #{n}', { n: String(o.preorderNo).padStart(2, '0') })}</div>}
                <div>{dt(o.orderedAt)}</div>
              </div>
            </div>
            <div className="box">
              <div style={{ fontWeight: 'bold' }}>{t('Người nhận: {name}', { name: o.customerName })}</div>
              {o.customerPhone && <div>{t('SĐT: {p}', { p: o.customerPhone })}</div>}
              {o.shipAddress && <div>{t('Địa chỉ: {a}', { a: o.shipAddress })}</div>}
              <div>
                {orderTypeLabel(o.orderType)} · {channelLabel(o.channel)}
                {o.carrier || o.trackingNo ? ` · ${[o.carrier, o.trackingNo].filter(Boolean).join(' ')}` : ''}
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>{t('Mã kho')}</th>
                  <th>{t('Màu / size')}</th>
                  <th className="r">{t('SL')}</th>
                  <th className="r">{t('Đã nhặt')}</th>
                </tr>
              </thead>
              <tbody>
                {out.map((i: any) => (
                  <tr key={i.id}>
                    <td>
                      <b>{i.sku}</b>
                      <div>{i.name}</div>
                    </td>
                    <td>{[i.colorwayName, i.size].filter(Boolean).join(' / ')}</td>
                    <td className="r" style={{ fontWeight: 'bold', fontSize: 13 }}>
                      {i.qty}
                    </td>
                    <td className="r">☐</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {back.length > 0 && <div style={{ marginTop: 4 }}>{t('Nhận lại từ khách: {list}', { list: back.map((i: any) => `${i.sku} ×${i.qty}`).join(', ') })}</div>}
            {o.note && <div className="box">{t('Ghi chú: {note}', { note: o.note })}</div>}
            <div className="row" style={{ marginTop: 6, fontSize: 13, fontWeight: 'bold' }}>
              <span>{o.paymentStatus === 'cod' || due > 0 ? t('THU HỘ (COD)') : t('Đã thanh toán')}</span>
              <span>{o.paymentStatus === 'cod' || due > 0 ? money(due) : money(0)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
