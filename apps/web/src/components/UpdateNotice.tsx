// SPDX-License-Identifier: GPL-3.0-or-later
// Dải báo có bản mới ở đầu mọi trang (trừ màn bán hàng), chỉ hiện với người được sửa cài đặt.
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { useApp } from '../lib/store.ts';
import { Alert } from './ui.tsx';
import { UpdateButton, type UpdateCheck } from './UpdateButton.tsx';

export function UpdateNotice() {
  const can = useApp((s) => s.can);
  const allowed = can('settings.manage');
  const q = useQuery({ queryKey: ['update-check'], queryFn: () => api.get<UpdateCheck>('/system/update-check'), enabled: allowed, staleTime: 6 * 3600_000, retry: false });
  const u = q.data;
  if (!allowed || !u?.newer) return null;
  return (
    <div className="no-print mb-4">
      <Alert kind="info">
        {t('Có bản mới {version}.', { version: u.latest ?? '' })}{' '}
        <a className="font-semibold underline" href={u.url} target="_blank" rel="noreferrer">
          {t('Tải về')}
        </a>
        <UpdateButton info={u} />
      </Alert>
    </div>
  );
}
