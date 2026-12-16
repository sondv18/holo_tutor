// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu thu / phiếu chi học phí, khổ máy in nhiệt 80mm hoặc 58mm.
import { useEffect } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { PAY_METHOD_LABELS, type PaymentDto, type ShopDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { autoPrint } from '../lib/print.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtDateTime, fmtNum } from '../lib/format.ts';

export default function PrintReceipt() {
  const { id } = useParams();
  const shop = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop') });
  const p = useQuery({ queryKey: ['payment', id], queryFn: () => api.get<PaymentDto>(`/fees/payments/${id}`) });
  const ready = !!shop.data && !!p.data;
  useEffect(() => {
    if (ready) autoPrint();
  }, [ready]);
  if (!shop.data || !p.data) return null;
  const s = shop.data;
  const d = p.data;
  const w = s.paperWidth === '58' ? 58 : 80;
  return (
    <div className="receipt" style={{ width: `${w - 6}mm` }}>
      <style>{`
        @page { size: ${w}mm auto; margin: 0; }
        html, body, #root { height: auto; background: #fff; }
        body { margin: 0; }
        .receipt { margin: 0 auto; padding: 2mm 3mm; font-family: Arial, 'Segoe UI', sans-serif; font-size: ${w === 58 ? 10 : 12}px; color: #000; line-height: 1.35; }
        .receipt .c { text-align: center; }
        .receipt .b { font-weight: bold; }
        .receipt .big { font-size: ${w === 58 ? 13 : 16}px; font-weight: bold; }
        .receipt hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
        .receipt .row { display: flex; justify-content: space-between; gap: 4px; }
        @media screen { body { background: #e2e8f0; } .receipt { background: #fff; margin: 16px auto; box-shadow: 0 1px 4px rgba(0,0,0,.2); } }
      `}</style>
      <div className="c">
        <div className="big">{s.name}</div>
        {s.address && <div>{s.address}</div>}
        {s.phone && <div>{t('ĐT: {phone}', { phone: s.phone })}</div>}
      </div>
      <hr />
      <div className="c b">{d.kind === 'receipt' ? t('PHIẾU THU HỌC PHÍ') : t('PHIẾU CHI HOÀN HỌC PHÍ')}</div>
      <div className="c">
        {d.code} · {fmtDate(d.day)}
      </div>
      {d.status === 'void' && <div className="c b">{t('ĐÃ HỦY')}</div>}
      <hr />
      <div>
        {t('Học sinh')}: <b>{d.studentName}</b> ({d.studentCode})
      </div>
      <div className="row b">
        <span>{t('Số tiền')}</span>
        <span>{fmtNum(d.amount)} đ</span>
      </div>
      <div className="row">
        <span>{t('Hình thức')}</span>
        <span>{t(PAY_METHOD_LABELS[d.method])}</span>
      </div>
      {d.note && <div>{d.note}</div>}
      <hr />
      <div>
        {t('Người lập')}: {d.createdBy ?? ''}
      </div>
      <div>{fmtDateTime(d.createdAt)}</div>
      {s.receiptFooter && (
        <>
          <hr />
          <div className="c">{s.receiptFooter}</div>
        </>
      )}
    </div>
  );
}
