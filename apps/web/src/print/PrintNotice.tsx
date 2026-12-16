// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu báo học phí gửi phụ huynh (BR-40), khổ A5, có mã VietQR khi trung tâm đã khai tài khoản ngân hàng.
import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { FeeNoticeDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { autoPrint } from '../lib/print.ts';
import { t } from '../lib/i18n.ts';
import { fmtNum } from '../lib/format.ts';
import { QrImage } from '../components/QrImage.tsx';

export default function PrintNotice() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const period = sp.get('period') ?? '';
  const q = useQuery({ queryKey: ['notice', id, period], queryFn: () => api.get<FeeNoticeDto>(`/students/${id}/notice?period=${period}`) });
  const n = q.data;
  const qr = useQuery({
    queryKey: ['vietqr', n?.due, n?.transferNote],
    queryFn: () => api.get<{ payload: string | null }>(`/vietqr?amount=${n!.due}&content=${encodeURIComponent(n!.transferNote)}`),
    enabled: !!n && n.due > 0 && !!n.bank,
  });
  const ready = !!n && (n.due <= 0 || !n.bank || !!qr.data);
  useEffect(() => {
    if (ready) autoPrint();
  }, [ready]);
  if (!n) return null;
  const a = n.attendance;
  return (
    <div className="notice">
      <style>{`
        @page { size: A5; margin: 10mm; }
        html, body, #root { height: auto; background: #fff; }
        .notice { font-family: Arial, 'Segoe UI', sans-serif; font-size: 12px; color: #000; line-height: 1.45; max-width: 128mm; margin: 0 auto; }
        .notice h1 { font-size: 16px; font-weight: bold; text-align: center; margin: 6px 0; }
        .notice table { width: 100%; border-collapse: collapse; margin: 6px 0; }
        .notice td, .notice th { border-bottom: 1px solid #999; padding: 3px 2px; text-align: left; }
        .notice .r { text-align: right; }
        .notice .b { font-weight: bold; }
        @media screen { body { background: #e2e8f0; } .notice { background: #fff; margin: 16px auto; padding: 10mm; box-shadow: 0 1px 4px rgba(0,0,0,.2); } }
      `}</style>
      <div className="b">{n.shopName}</div>
      {n.shopPhone && <div>{t('ĐT: {phone}', { phone: n.shopPhone })}</div>}
      <h1>{t('PHIẾU BÁO HỌC PHÍ THÁNG {p}', { p: `${n.period.slice(5)}/${n.period.slice(0, 4)}` })}</h1>
      <div>
        {t('Học sinh')}: <span className="b">{n.student.name}</span> ({n.student.code}){n.student.grade && ` · ${n.student.grade}`}
      </div>
      {n.student.parentName && (
        <div>
          {t('Phụ huynh')}: {n.student.parentName} {n.student.parentPhone}
        </div>
      )}
      <div>{t('Số buổi đã học: {a}, nghỉ có phép: {b}, nghỉ không phép: {c}', { a: a.present + a.late, b: a.excused, c: a.absent })}</div>
      <table>
        <thead>
          <tr>
            <th>{t('Khoản')}</th>
            <th className="r">{t('Số buổi')}</th>
            <th className="r">{t('Số tiền')}</th>
            <th className="r">{t('Giảm')}</th>
            <th className="r">{t('Thành tiền')}</th>
          </tr>
        </thead>
        <tbody>
          {n.lines.map((l, i) => (
            <tr key={i}>
              <td>
                {l.label}
                {l.discountReason && <div style={{ fontSize: 10 }}>{l.discountReason}</div>}
              </td>
              <td className="r">{l.sessions || ''}</td>
              <td className="r">{fmtNum(l.amount)}</td>
              <td className="r">{l.discount ? fmtNum(l.discount) : ''}</td>
              <td className="r">{fmtNum(l.net)}</td>
            </tr>
          ))}
          {n.previous !== 0 && (
            <tr>
              <td colSpan={4}>{n.previous > 0 ? t('Nợ kỳ trước') : t('Tiền thừa kỳ trước')}</td>
              <td className="r">{fmtNum(n.previous)}</td>
            </tr>
          )}
          <tr className="b">
            <td colSpan={4}>{t('Tổng cần đóng')}</td>
            <td className="r">{fmtNum(Math.max(0, n.due))} đ</td>
          </tr>
        </tbody>
      </table>
      {n.due > 0 && n.bank && (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {qr.data?.payload && <QrImage text={qr.data.payload} size={110} />}
          <div>
            <div>{t('Chuyển khoản: {a} - {b}', { a: n.bank.accountNo, b: n.bank.accountName })}</div>
            <div>{t('Nội dung: {c}', { c: n.transferNote })}</div>
          </div>
        </div>
      )}
      <p style={{ marginTop: 8 }}>{t('Kính mong phụ huynh đóng học phí đúng hạn. Xin cảm ơn!')}</p>
    </div>
  );
}
