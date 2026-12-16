// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết lớp: học sinh trong lớp, các buổi học, sinh lịch, thêm buổi, hủy lớp.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CLASS_KIND_LABELS, FEE_MODE_LABELS, PAY_FLOW_LABELS, minToHm, type ClassDto, type EnrollmentDto, type SessionDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Tabs } from '../components/ui.tsx';
import { ReferralTable } from '../components/tutor.tsx';
import { CLASS_COLORS, CLASS_STATUS_LABELS, ClassForm, EnrollDialog, EnrollmentRow, ReasonDialog, SessionModal, WEEKDAYS, useAct, useCatalog } from '../components/edu.tsx';

export default function ClassDetail() {
  const { id = '' } = useParams();
  const can = useApp((s) => s.can);
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'students' | 'sessions' | 'referral'>('students');
  const [dlg, setDlg] = useState<null | 'edit' | 'enroll' | 'add' | 'cancel' | 'regen'>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showEnded, setShowEnded] = useState(false);
  const cls = useQuery({ queryKey: ['class', id], queryFn: () => api.get<{ class: ClassDto }>(`/classes/${id}`) });
  const sessions = useQuery({ queryKey: ['sessions', 'class', id], queryFn: () => api.get<SessionDto[]>(`/sessions?from=2000-01-01&to=2100-12-31&classId=${id}&cancelled=1`) });
  const enr = useQuery({ queryKey: ['enrollments', 'class', id], queryFn: () => api.get<EnrollmentDto[]>(`/enrollments?classId=${id}`) });
  if (!cls.data) return <Loading />;
  const c = cls.data.class;
  const manage = can('class.manage') && c.status !== 'cancelled';
  const list = enr.data ?? [];
  const shown = showEnded ? list : list.filter((e) => e.status === 'active' || e.status === 'reserved');
  const ss = sessions.data ?? [];
  const generate = (replace: boolean) => run(() => api.post(`/classes/${id}/generate`, { replace }), t('Đã sinh lịch học'));

  return (
    <div>
      <PageHeader
        back={
          <Link to="/classes" className="text-sm text-slate-500 hover:underline">
            ← {t('Lớp học')}
          </Link>
        }
        title={
          <span>
            {c.code} · {c.name} <Badge color={CLASS_COLORS[c.status]}>{t(CLASS_STATUS_LABELS[c.status]!)}</Badge>{' '}
            <Badge color={c.kind === 'private' ? 'violet' : 'blue'}>{t(CLASS_KIND_LABELS[c.kind])}</Badge>
          </span>
        }
        subtitle={
          c.kind === 'private'
            ? `${c.courseName}${c.grade ? ` · ${c.grade}` : ''} · ${c.address} · ${c.teacherName ?? t('Chưa ghép gia sư')} · ${t(PAY_FLOW_LABELS[c.payFlow])}${c.referralPercent ? ` · ${t('Phí giới thiệu {p}%', { p: c.referralPercent })}` : ''}`
            : `${c.courseName}${c.grade ? ` · ${c.grade}` : ''} · ${c.roomName ?? t('Chưa xếp phòng')} · ${c.teacherName ?? t('Chưa có giáo viên')}`
        }
        actions={
          manage && (
            <div className="flex flex-wrap gap-2">
              {can('enroll.manage') && <Button onClick={() => setDlg('enroll')}>{t('+ Ghi danh')}</Button>}
              <Button variant="outline" onClick={() => setDlg('edit')}>
                {t('Sửa lớp')}
              </Button>
              {ss.length === 0 ? (
                <Button variant="outline" loading={busy} onClick={() => void generate(false)}>
                  {t('Sinh lịch học')}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setDlg('regen')}>
                  {t('Sinh lại lịch')}
                </Button>
              )}
              <Button variant="outline" onClick={() => setDlg('add')}>
                {t('Thêm buổi')}
              </Button>
              <Button variant="ghost" onClick={() => setDlg('cancel')}>
                {t('Hủy lớp')}
              </Button>
            </div>
          )
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <Card>
          <div className="text-xs text-slate-500">{t('Sĩ số')}</div>
          <div className="text-xl font-semibold tabular">
            {c.enrolled}/{c.capacity}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t('Buổi đã dạy')}</div>
          <div className="text-xl font-semibold tabular">
            {c.sessionsDone}/{c.totalSessions}
          </div>
          <div className="text-xs text-slate-500">{t('Đã xếp {n} buổi', { n: c.sessionsPlanned })}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t(FEE_MODE_LABELS[c.feeMode])}</div>
          <div className="text-xl font-semibold tabular">{fmtVnd(c.fee)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t('Lịch hằng tuần')}</div>
          <div className="text-sm">{c.pattern.map((p) => `${t(WEEKDAYS[p.weekday]!)} ${p.start}`).join(', ') || '—'}</div>
          <div className="text-xs text-slate-500">
            {t('Khai giảng {d}', { d: fmtDate(c.startDay) })} · {t('{n} phút/buổi', { n: c.sessionMinutes })}
          </div>
        </Card>
      </div>
      {c.cancelReason && <p className="mb-3 text-sm text-red-700">{t('Lý do hủy lớp: {r}', { r: c.cancelReason })}</p>}
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'students', label: t('Học sinh ({n})', { n: list.filter((e) => e.status === 'active' || e.status === 'reserved').length }) },
          { id: 'sessions', label: t('Buổi học ({n})', { n: ss.filter((s) => s.status !== 'cancelled').length }) },
          ...(c.kind === 'private' && can('fee.view') ? [{ id: 'referral' as const, label: t('Phí giới thiệu gia sư') }] : []),
        ]}
      />
      {tab === 'referral' && (
        <Card>
          <ReferralTable classId={c.id} />
          {can('fee.void') && c.teacherId && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <Button size="sm" variant="outline" loading={busy} onClick={() => void run(() => api.post(`/classes/${c.id}/referral`, {}), t('Đã lập phí giới thiệu'))}>
                {t('Lập phí giới thiệu cho gia sư hiện tại')}
              </Button>
            </div>
          )}
        </Card>
      )}
      {tab === 'students' && (
        <Card>
          <label className="mb-2 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} />
            {t('Hiện cả học sinh đã chuyển lớp, thôi học')}
          </label>
          <div className="divide-y divide-slate-100">
            {shown.map((e) => (
              <EnrollmentRow key={e.id} e={e} showStudent />
            ))}
            {shown.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Lớp chưa có học sinh.')}</p>}
          </div>
        </Card>
      )}
      {tab === 'sessions' && (
        <Card>
          <div className="divide-y divide-slate-100">
            {ss.map((s) => (
              <button key={s.id} type="button" onClick={() => setOpen(s.id)} className="flex w-full flex-wrap items-center gap-3 py-2 text-left text-sm hover:bg-slate-50">
                <span className="w-16 font-semibold">{t('Buổi {n}', { n: s.seq })}</span>
                <span className="w-44 tabular">
                  {t(WEEKDAYS[new Date(`${s.day}T00:00:00Z`).getUTCDay() || 7]!)} {fmtDate(s.day)} {minToHm(s.startMin)}
                </span>
                <span className="flex-1 text-slate-600">
                  {s.roomName ?? '—'} · {s.teacherName ?? '—'}
                  {s.content && <span className="text-slate-400"> · {s.content}</span>}
                </span>
                <span className="w-40 text-right">
                  {s.kind !== 'regular' && <Badge color="violet">{s.kind === 'makeup' ? t('Học bù') : t('Buổi thêm')}</Badge>}{' '}
                  {s.status === 'done' ? (
                    <Badge color="emerald">{t('{a}/{b} có mặt', { a: s.present, b: s.marked })}</Badge>
                  ) : s.status === 'cancelled' ? (
                    <Badge color="red">{t('Đã hủy')}</Badge>
                  ) : s.day < todayIso() ? (
                    <Badge color="amber">{t('Chưa điểm danh')}</Badge>
                  ) : null}
                </span>
              </button>
            ))}
            {ss.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có buổi học. Bấm Sinh lịch học để tạo theo lịch hằng tuần.')}</p>}
          </div>
        </Card>
      )}
      {dlg === 'edit' && <ClassForm c={c} onClose={() => setDlg(null)} />}
      {dlg === 'enroll' && <EnrollDialog classId={c.id} onClose={() => setDlg(null)} />}
      {dlg === 'add' && <AddSession c={c} onClose={() => setDlg(null)} />}
      {dlg === 'regen' && (
        <Modal
          open
          onClose={() => setDlg(null)}
          title={t('Sinh lại lịch học')}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDlg(null)}>
                {t('Đóng')}
              </Button>
              <Button loading={busy} onClick={async () => (await generate(true)) && setDlg(null)}>
                {t('Sinh lại')}
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600">{t('Các buổi chưa dạy sẽ được xóa và sinh lại theo lịch hằng tuần hiện tại. Giữ nguyên buổi đã dạy, buổi đã đổi lịch và buổi có học sinh học bù.')}</p>
        </Modal>
      )}
      {dlg === 'cancel' && (
        <ReasonDialog
          title={t('Hủy lớp {c}', { c: c.code })}
          label={t('Lý do hủy lớp')}
          danger
          busy={busy}
          onClose={() => setDlg(null)}
          onSubmit={async (reason) => (await run(() => api.post(`/classes/${id}/cancel`, { reason }), t('Đã hủy lớp'))) && setDlg(null)}
        >
          <p className="text-sm text-slate-600">{t('Các buổi chưa dạy bị hủy; học sinh đang học được ghi có toàn bộ giá trị buổi còn lại.')}</p>
        </ReasonDialog>
      )}
      {open && <SessionModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AddSession({ c, onClose }: { c: ClassDto; onClose: () => void }) {
  const cat = useCatalog();
  const { busy, run } = useAct();
  const [f, setF] = useState({ day: todayIso(), start: c.pattern[0]?.start ?? '18:00', minutes: c.sessionMinutes, roomId: c.roomId ?? '', teacherId: c.teacherId ?? '', kind: 'extra' as 'extra' | 'makeup' });
  const save = async () => (await run(() => api.post(`/classes/${c.id}/sessions`, { ...f, roomId: f.roomId || null, teacherId: f.teacherId || null }), t('Đã thêm buổi học'))) && onClose();
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Thêm buổi cho lớp {c}', { c: c.code })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {t('Thêm')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('Ngày')}>
          <Input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
        </Field>
        <Field label={t('Giờ bắt đầu')}>
          <Input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </Field>
        <Field label={t('Số phút')}>
          <Input type="number" value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} />
        </Field>
        <Field label={t('Phòng')}>
          <Select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
            <option value="">{t('Chưa xếp phòng')}</option>
            {cat.rooms
              .filter((r) => r.active && r.branchId === c.branchId)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t('Giáo viên')}>
          <Select value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: e.target.value })}>
            <option value="">{t('Chưa có giáo viên')}</option>
            {cat.teachers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Loại buổi')}>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as 'extra' | 'makeup' })}>
            <option value="extra">{t('Buổi thêm')}</option>
            <option value="makeup">{t('Buổi học bù')}</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
