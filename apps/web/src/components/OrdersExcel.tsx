// SPDX-License-Identifier: GPL-3.0-or-later
// Thẻ Excel phiếu thu hằng ngày trong Cài đặt > Sao lưu: công tắc (mặc định bật), danh sách file, tải về.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { fmtNum } from '../lib/format.ts';
import { Button, Card, Loading, Switch } from './ui.tsx';

type Data = { enabled: boolean; keep: number; items: { name: string; size: number; createdAt: number }[] };

export function OrdersExcel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['orders-excel'], queryFn: () => api.get<Data>('/backups/orders-excel') });
  const save = async (on: boolean) => {
    try {
      await api.put('/backups/orders-excel', { enabled: on });
      toast(on ? t('Đã bật xuất Excel phiếu thu hằng ngày') : t('Đã tắt xuất Excel phiếu thu hằng ngày'));
      void qc.invalidateQueries({ queryKey: ['orders-excel'] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const d = q.data;
  return (
    <Card title={t('Excel phiếu thu hằng ngày')}>
      {!d ? (
        <Loading />
      ) : (
        <div className="space-y-3 text-sm" data-orders-excel>
          <div className="flex items-start gap-3">
            <Switch checked={d.enabled} onChange={(v) => void save(v)} label={t('Xuất Excel danh sách phiếu thu mỗi ngày')} />
            <div>
              <div className="font-medium">{t('Xuất Excel danh sách phiếu thu mỗi ngày')}</div>
              <p className="text-slate-500">{t(
                  'Sau mỗi ngày, tự lưu file Excel các phiếu thu, phiếu hoàn và khoản phí của ngày đó vào thư mục excel cạnh bản sao lưu. Giữ {n} bản gần nhất. Mở được bằng Excel hoặc Google Sheets mà không cần phần mềm.',
                  { n: d.keep },
                )}</p>
            </div>
          </div>
          {d.items.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {d.items.map((f) => (
                <li key={f.name} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="flex items-center gap-2 font-mono text-xs">
                    <FileSpreadsheet size={14} className="text-emerald-600" /> {f.name}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 tabular">{fmtNum(Math.max(1, Math.round(f.size / 1024)))} KB</span>
                    <Button size="sm" variant="outline" onClick={() => void download(`/backups/orders-excel/${encodeURIComponent(f.name)}/download`, f.name).catch((e) => toast(errMsg(e), 'error'))}>
                      <Download size={14} /> {t('Tải về')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">{t('Chưa có file nào. File của một ngày được tạo sau khi ngày đó kết thúc (ngày không có đơn thì không tạo file).')}</p>
          )}
        </div>
      )}
    </Card>
  );
}
