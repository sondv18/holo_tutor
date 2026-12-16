// SPDX-License-Identifier: GPL-3.0-or-later
// Phần riêng HOLO Tutor trên giao diện: chép tin nhắn gửi phụ huynh, phí giới thiệu gia sư, phiếu báo học phí.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Copy, Printer } from 'lucide-react';
import {
  REFERRAL_METHOD_LABELS,
  REFERRAL_METHODS,
  REFERRAL_STATUS_LABELS,
  feeNoticeText,
  type FeeNoticeDto,
  type ReferralDto,
  type ReferralMethod,
  type ShopDto,
} from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtDateTime, fmtVnd } from '../lib/format.ts';
import { newKey } from '../lib/live.ts';
import { printUrl } from '../lib/print.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, Select, Textarea } from './ui.tsx';
import { ReasonDialog, useAct } from './edu.tsx';

/** Chép chữ vào bộ nhớ tạm (trình duyệt cũ / http trên mạng LAN: dùng ô chữ ẩn). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* thử cách khác */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function useShopName(): string {
  const q = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop'), staleTime: 60_000 });
  return q.data?.name ?? 'HOLO Tutor';
}

export function CopyButton({ text, label, onCopied, size = 'xs' }: { text: string; label?: string; onCopied?: () => void; size?: 'xs' | 'sm' | 'md' }) {
  return (
    <Button
      size={size}
      variant="outline"
      onClick={async () => {
        if (await copyText(text)) {
          toast(t('Đã chép, dán vào Zalo hoặc tin nhắn để gửi phụ huynh'), 'ok');
          onCopied?.();
        } else toast(t('Không chép được, hãy bôi đen và chép tay'), 'error');
      }}
    >
      <Copy size={14} /> {label ?? t('Chép tin nhắn')}
    </Button>
  );
}

/** Hộp thoại xem và chép tin nhắn gửi phụ huynh (sửa được trước khi chép). */
export function MessageDialog({ title, text, onClose, hint }: { title: string; text: string; onClose: () => void; hint?: string }) {
  const [v, setV] = useState(text);
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <CopyButton size="md" text={v} />
        </>
      }
    >
      {hint && <p className="mb-2 text-sm text-slate-600">{hint}</p>}
      <Textarea rows={9} value={v} onChange={(e) => setV(e.target.value)} />
    </Modal>
  );
}

// ---------------------------------------------------------------- phí giới thiệu gia sư

const REF_COLORS: Record<string, string> = { open: 'amber', paid: 'emerald', void: 'slate' };

export function ReferralTable({ classId, staffId, status }: { classId?: string; staffId?: string; status?: string }) {
  const can = useApp((s) => s.can);
  const qs = new URLSearchParams({ ...(classId ? { classId } : {}), ...(staffId ? { staffId } : {}), ...(status ? { status } : {}) }).toString();
  const q = useQuery({ queryKey: ['referrals', qs], queryFn: () => api.get<ReferralDto[]>(`/referrals?${qs}`) });
  const [pay, setPay] = useState<ReferralDto | null>(null);
  const [voiding, setVoiding] = useState<ReferralDto | null>(null);
  const { busy, run } = useAct();
  if (!q.data) return <Loading />;
  if (!q.data.length) return <Empty title={t('Chưa có phí giới thiệu')}>{t('Lớp gia sư 1-1 có tỷ lệ phí giới thiệu sẽ tự lập khoản này khi học sinh bắt đầu học chính thức.')}</Empty>;
  return (
    <div className="divide-y divide-slate-100">
      {q.data.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
          <div className="min-w-48 flex-1">
            <div className="font-medium">
              {r.staffName} · <Link to={`/classes/${r.classId}`} className="hover:underline">{r.classCode}</Link> <Badge color={REF_COLORS[r.status]}>{t(REFERRAL_STATUS_LABELS[r.status])}</Badge>
            </div>
            <div className="text-xs text-slate-500">
              {r.studentName ? `${r.studentName} · ` : ''}
              {t('{p}% của {b}', { p: r.percent, b: fmtVnd(r.baseAmount) })}
              {r.paidDay && ` · ${t('Thu ngày {d}', { d: fmtDate(r.paidDay) })} (${t(REFERRAL_METHOD_LABELS[r.method!])})`}
              {r.voidReason && ` · ${r.voidReason}`}
              {r.note && ` · ${r.note}`}
            </div>
          </div>
          <div className="w-32 text-right font-semibold tabular">{fmtVnd(r.amount)}</div>
          <div className="flex gap-1">
            {r.status === 'open' && can('fee.collect') && (
              <Button size="xs" onClick={() => setPay(r)}>
                {t('Thu')}
              </Button>
            )}
            {r.status !== 'void' && can('fee.void') && (
              <Button size="xs" variant="ghost" onClick={() => setVoiding(r)}>
                {t('Hủy')}
              </Button>
            )}
          </div>
        </div>
      ))}
      {pay && <ReferralPayDialog r={pay} onClose={() => setPay(null)} />}
      {voiding && (
        <ReasonDialog
          title={t('Hủy phí giới thiệu {c}', { c: voiding.classCode })}
          busy={busy}
          danger
          onClose={() => setVoiding(null)}
          onSubmit={async (reason) => (await run(() => api.post(`/referrals/${voiding.id}/void`, { reason }), t('Đã hủy phí giới thiệu'))) && setVoiding(null)}
        >
          {voiding.status === 'paid' && <p className="text-xs text-amber-700">{t('Khoản đã thu: phiếu thu chi hoặc khoản trừ tiền công đi kèm cũng được hủy.')}</p>}
        </ReasonDialog>
      )}
    </div>
  );
}

function ReferralPayDialog({ r, onClose }: { r: ReferralDto; onClose: () => void }) {
  const can = useApp((s) => s.can);
  const { busy, run } = useAct();
  const [key] = useState(newKey);
  const [method, setMethod] = useState<ReferralMethod>('cash');
  const [note, setNote] = useState('');
  const save = async () => {
    const x = await run(() => api.post(`/referrals/${r.id}/pay`, { clientKey: key, method, note }), t('Đã thu phí giới thiệu'));
    if (x) onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Thu phí giới thiệu {c}', { c: r.classCode })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {t('Xác nhận thu {v}', { v: fmtVnd(r.amount) })}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm">
          {r.staffName} · {fmtVnd(r.amount)}
        </p>
        <Field label={t('Hình thức')}>
          <Select value={method} onChange={(e) => setMethod(e.target.value as ReferralMethod)}>
            {REFERRAL_METHODS.filter((m) => m !== 'payroll' || can('payroll.manage')).map((m) => (
              <option key={m} value={m}>
                {t(REFERRAL_METHOD_LABELS[m])}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Ghi chú')}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-slate-500">
          {method === 'payroll' ? t('Khoản này trừ vào bảng tiền công của gia sư trong kỳ có ngày hôm nay.') : t('Khoản thu ghi vào sổ thu chi hôm nay để đối soát cuối ngày.')}
        </p>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- phiếu báo học phí

export interface NoticeRow {
  studentId: string;
  code: string;
  name: string;
  parentName: string;
  parentPhone: string;
  periodAmount: number;
  due: number;
  sentAt: number | null;
}

/** Xem phiếu báo học phí một học sinh: chép tin nhắn hoặc in; mỗi lần ghi nhật ký gửi. */
export function NoticeDialog({ studentId, period: initial, onClose, pickMonth }: { studentId: string; period: string; onClose: () => void; pickMonth?: boolean }) {
  const [period, setPeriod] = useState(initial);
  const q = useQuery({ queryKey: ['notice', studentId, period], queryFn: () => api.get<FeeNoticeDto>(`/students/${studentId}/notice?period=${period}`) });
  const { run } = useAct();
  const log = (channel: 'print' | 'copy') => run(() => api.post(`/students/${studentId}/notice`, { period, channel }));
  const n = q.data;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Phiếu báo học phí tháng {p}', { p: `${period.slice(5)}/${period.slice(0, 4)}` })}
      footer={
        n && (
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('Đóng')}
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                await printUrl(`/print/notice/${studentId}?period=${period}`);
                void log('print').then(() => q.refetch());
              }}
            >
              <Printer size={14} /> {t('In phiếu')}
            </Button>
            <CopyButton size="md" text={feeNoticeText(n)} onCopied={() => void log('copy').then(() => q.refetch())} />
          </>
        )
      }
    >
      {!n ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          {pickMonth && (
            <Field label={t('Tháng')}>
              <Input type="month" className="w-44" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} />
            </Field>
          )}
          <pre className="whitespace-pre-wrap rounded-md bg-slate-50 p-3 font-sans text-sm text-slate-700">{feeNoticeText(n)}</pre>
          {n.sent.length > 0 && (
            <div className="text-xs text-slate-500">
              {n.sent.slice(0, 5).map((x, i) => (
                <div key={i}>
                  {fmtDateTime(x.at)} · {x.channel === 'print' ? t('Đã in') : t('Đã chép tin nhắn')} {x.by ? `· ${x.by}` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function NoticesPanel({ period }: { period: string }) {
  const [qq, setQq] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['notices', period, qq], queryFn: () => api.get<NoticeRow[]>(`/notices?period=${period}&q=${encodeURIComponent(qq)}`) });
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input className="w-60" placeholder={t('Tìm tên, mã, số điện thoại…')} value={qq} onChange={(e) => setQq(e.target.value)} />
        <span className="text-sm text-slate-500">{t('Học sinh có khoản phải thu trong tháng hoặc còn nợ.')}</span>
      </div>
      {!q.data ? (
        <Loading />
      ) : q.data.length === 0 ? (
        <Empty title={t('Không có học sinh cần báo học phí')}>{t('Lập học phí tháng trước, rồi gửi phiếu báo cho phụ huynh.')}</Empty>
      ) : (
        <div className="divide-y divide-slate-100">
          {q.data.map((r) => (
            <div key={r.studentId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-48 flex-1">
                <Link to={`/students/${r.studentId}`} className="font-medium hover:underline">
                  {r.name}
                </Link>{' '}
                <span className="text-xs text-slate-400">{r.code}</span>
                <div className="text-xs text-slate-500">
                  {r.parentName} {r.parentPhone}
                </div>
              </div>
              <div className="w-32 text-right tabular">
                <div className="text-xs text-slate-500">{t('Trong tháng')}</div>
                {fmtVnd(r.periodAmount)}
              </div>
              <div className="w-32 text-right font-semibold tabular">
                <div className="text-xs font-normal text-slate-500">{t('Cần đóng')}</div>
                {fmtVnd(Math.max(0, r.due))}
              </div>
              <div className="w-32 text-xs">{r.sentAt ? <Badge color="emerald">{t('Đã gửi {d}', { d: fmtDateTime(r.sentAt) })}</Badge> : <Badge color="amber">{t('Chưa gửi')}</Badge>}</div>
              <Button size="xs" variant="outline" onClick={() => setOpen(r.studentId)}>
                {t('Xem và gửi')}
              </Button>
            </div>
          ))}
        </div>
      )}
      {open && <NoticeDialog studentId={open} period={period} onClose={() => setOpen(null)} />}
    </Card>
  );
}

