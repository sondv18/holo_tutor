// SPDX-License-Identifier: GPL-3.0-or-later
// Điểm danh nhanh trên điện thoại: buổi học trong ngày (giáo viên / gia sư chỉ thấy buổi của mình), chạm để chọn
// có mặt / muộn / phép / vắng, ghi nội dung, bài tập, nhận xét; lưu lại nhiều lần không tạo trùng (BR-12).
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ATT_LABELS, ATT_STATUSES, addDays, minToHm, sessionReportText, type AttStatus, type SessionDetailDto, type SessionDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, todayIso } from '../lib/format.ts';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader, Textarea, cx } from '../components/ui.tsx';
import { useAct } from '../components/edu.tsx';
import { CopyButton, useShopName } from '../components/tutor.tsx';

const BTN: Record<AttStatus, string> = {
  present: 'border-emerald-600 bg-emerald-600 text-white',
  late: 'border-amber-500 bg-amber-500 text-white',
  excused: 'border-blue-600 bg-blue-600 text-white',
  absent: 'border-red-600 bg-red-600 text-white',
};

export default function QuickAttendance() {
  const [day, setDay] = useState(todayIso());
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['sessions', 'quick', day], queryFn: () => api.get<SessionDto[]>(`/sessions?from=${day}&to=${day}`) });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('Điểm danh nhanh')} subtitle={fmtDate(day)} />
      <div data-tour="attendance-day" className="mb-3 flex items-center gap-2">
        <Button variant="outline" onClick={() => setDay(addDays(day, -1))} aria-label={t('Hôm trước')}>
          ‹
        </Button>
        <Input type="date" className="w-44" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <Button variant="outline" onClick={() => setDay(addDays(day, 1))} aria-label={t('Hôm sau')}>
          ›
        </Button>
        {day !== todayIso() && (
          <Button variant="ghost" onClick={() => setDay(todayIso())}>
            {t('Hôm nay')}
          </Button>
        )}
      </div>
      {/* Khung data-tour có sẵn từ lúc vào màn (kể cả khi dữ liệu đang tải) để bước hướng dẫn không bị bỏ */}
      <div data-tour="attendance-list">
        {!list.data ? (
          <Loading />
        ) : list.data.length === 0 ? (
          <Empty title={t('Không có buổi học nào trong ngày')} />
        ) : (
          <div className="space-y-3">
            {list.data.map((s) => (
              <Card key={s.id}>
                <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <div className="text-lg font-semibold tabular">{minToHm(s.startMin)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {s.classCode} · {s.className}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {s.roomName ?? ''} {s.teacherName ? `· ${s.teacherName}` : ''}
                    </div>
                  </div>
                  {s.status === 'done' ? <Badge color="emerald">{t('Đã điểm danh {a}/{b}', { a: s.present, b: s.marked })}</Badge> : <Badge color="amber">{t('Chưa điểm danh')}</Badge>}
                </button>
                {open === s.id && <Roster id={s.id} />}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Roster({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['session', id], queryFn: () => api.get<SessionDetailDto>(`/sessions/${id}`) });
  if (!q.data) return <Loading />;
  return <RosterForm key={q.data.id + q.data.status} s={q.data} />;
}

function RosterForm({ s }: { s: SessionDetailDto }) {
  const { busy, run } = useAct();
  const shopName = useShopName();
  const [items, setItems] = useState(() => new Map(s.roster.map((r) => [r.studentId, { status: r.status, note: r.note }])));
  const [content, setContent] = useState(s.content);
  const [homework, setHomework] = useState(s.homework);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const set = (sid: string, v: Partial<{ status: AttStatus | null; note: string }>) => setItems((m) => new Map(m).set(sid, { ...m.get(sid)!, ...v }));
  const future = s.day > todayIso();
  const disabled = !s.canMark || future || s.locked || s.status === 'cancelled';
  const save = () =>
    run(
      () =>
        api.put(`/sessions/${s.id}/attendance`, {
          items: [...items].filter(([, v]) => v.status).map(([studentId, v]) => ({ studentId, status: v.status, note: v.note })),
          content,
          homework,
        }),
      t('Đã lưu điểm danh'),
    );
  if (s.status === 'cancelled') return <p className="mt-2 text-sm text-red-700">{t('Lý do hủy: {r}', { r: s.cancelReason ?? '' })}</p>;
  return (
    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
      {future && <p className="text-xs text-amber-700">{t('Chưa tới ngày học, chưa điểm danh được.')}</p>}
      {s.roster.length === 0 && <p className="text-sm text-slate-500">{t('Buổi này chưa có học sinh.')}</p>}
      {s.roster.map((r) => {
        const v = items.get(r.studentId)!;
        return (
          <div key={r.studentId} className="rounded-lg border border-slate-200 p-2">
            <div className="mb-2 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.studentName}</div>
                <div className="text-xs text-slate-500">
                  {r.makeupInfo && <span className="mr-2 text-violet-700">{t('Học bù: {x}', { x: r.makeupInfo })}</span>}
                  {r.remaining !== null && t('Còn {n} buổi', { n: r.remaining })}
                </div>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setNoteFor(noteFor === r.studentId ? null : r.studentId)}>
                {t('Nhận xét')}
              </Button>
              {r.attendanceId && (
                <CopyButton
                  label={t('Chép')}
                  text={sessionReportText({ shopName, studentName: r.studentName, className: s.className, day: s.day, startMin: s.startMin, status: r.status, content: s.content, homework: s.homework, note: r.note })}
                />
              )}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {ATT_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={disabled}
                  onClick={() => set(r.studentId, { status: v.status === st ? null : st })}
                  className={cx('min-h-11 rounded-md border px-1 text-xs font-semibold disabled:opacity-50', v.status === st ? BTN[st] : 'border-slate-300 bg-white text-slate-700')}
                >
                  {t(ATT_LABELS[st])}
                </button>
              ))}
            </div>
            {(noteFor === r.studentId || v.note) && (
              <Input className="mt-2" placeholder={t('Nhận xét cho phụ huynh')} value={v.note} disabled={disabled} onChange={(e) => set(r.studentId, { note: e.target.value })} />
            )}
          </div>
        );
      })}
      <Textarea rows={2} placeholder={t('Nội dung buổi học')} value={content} disabled={disabled} onChange={(e) => setContent(e.target.value)} />
      <Textarea rows={2} placeholder={t('Bài tập về nhà')} value={homework} disabled={disabled} onChange={(e) => setHomework(e.target.value)} />
      {!disabled && (
        <div className="sticky bottom-2 flex gap-2">
          {s.roster.length > 0 && (
            <Button variant="outline" className="flex-1" onClick={() => setItems((m) => new Map([...m].map(([k, x]) => [k, { ...x, status: x.status ?? 'present' }])))}>
              {t('Tất cả có mặt')}
            </Button>
          )}
          <Button className="flex-1" loading={busy} onClick={() => void save()}>
            {t('Lưu điểm danh')}
          </Button>
        </div>
      )}
      {s.locked && <p className="text-xs text-slate-500">{t('Kỳ lương đã khóa')}</p>}
    </div>
  );
}
