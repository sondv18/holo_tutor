// SPDX-License-Identifier: GPL-3.0-or-later
// Lịch học theo tuần: mỗi cột một ngày, bấm buổi để điểm danh / đổi lịch / hủy / xếp học bù.
// Giáo viên chỉ thấy buổi mình dạy (máy chủ lọc, BR-30).
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, minToHm, weekdayOf, type SessionDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, todayIso } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { Button, Card, Loading, PageHeader, Select, cx } from '../components/ui.tsx';
import { SessionModal, WEEKDAYS, useCatalog } from '../components/edu.tsx';

const mondayOf = (d: string) => addDays(d, 1 - weekdayOf(d));

export default function Schedule() {
  const can = useApp((s) => s.can);
  const today = todayIso();
  const [from, setFrom] = useState(() => mondayOf(today));
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const cat = useCatalog();
  const to = addDays(from, 6);
  const qs = new URLSearchParams({ from, to, ...(teacherId ? { teacherId } : {}), ...(roomId ? { roomId } : {}), ...(showCancelled ? { cancelled: '1' } : {}) });
  const q = useQuery({ queryKey: ['sessions', 'week', qs.toString()], queryFn: () => api.get<SessionDto[]>(`/sessions?${qs}`) });
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const manage = can('class.view_all');

  return (
    <div>
      <PageHeader
        title={t('Lịch học')}
        subtitle={`${fmtDate(from)} – ${fmtDate(to)}`}
        actions={
          <div data-tour="schedule-week" className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={() => setFrom(addDays(from, -7))} aria-label={t('Tuần trước')}>
              <ChevronLeft size={16} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFrom(mondayOf(today))}>
              {t('Tuần này')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFrom(addDays(from, 7))} aria-label={t('Tuần sau')}>
              <ChevronRight size={16} />
            </Button>
          </div>
        }
      />
      {manage && (
        <div data-tour="schedule-filter" className="mb-3 flex flex-wrap items-center gap-2">
          <Select className="w-48" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">{t('Mọi giáo viên')}</option>
            {cat.teachers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
          <Select className="w-48" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">{t('Mọi phòng')}</option>
            {cat.rooms.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.branchName}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />
            {t('Hiện buổi đã hủy')}
          </label>
        </div>
      )}
      {!q.data ? (
        <Loading />
      ) : (
        <div data-tour="schedule-grid" className="grid gap-2 md:grid-cols-7">
          {days.map((d) => {
            const list = q.data.filter((s) => s.day === d);
            return (
              <Card key={d} className={cx('min-h-32 p-2!', d === today && 'ring-2 ring-brand-500')}>
                <div className="mb-1 text-xs font-semibold text-slate-500">
                  {t(WEEKDAYS[weekdayOf(d)]!)} · {fmtDate(d).slice(0, 5)}
                </div>
                <div className="space-y-1">
                  {list.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      data-tour="schedule-session"
                      onClick={() => setOpen(s.id)}
                      className={cx(
                        'block w-full rounded-md border px-2 py-1 text-left text-xs',
                        s.status === 'cancelled' ? 'border-red-200 bg-red-50 text-red-700 line-through' : s.status === 'done' ? 'border-emerald-200 bg-emerald-50' : 'border-brand-200 bg-brand-50 hover:bg-brand-100',
                      )}
                    >
                      <div className="font-semibold">
                        {minToHm(s.startMin)}–{minToHm(s.endMin)} {s.classCode}
                      </div>
                      {/* Cột ngày hẹp: xuống dòng thay vì cắt tên giáo viên */}
                      <div className="break-words text-slate-600">
                        {s.roomName ?? t('Chưa xếp phòng')} · {s.teacherName ?? t('Chưa có giáo viên')}
                      </div>
                      <div className="text-slate-500">
                        {t('Buổi {n}', { n: s.seq })}
                        {s.kind === 'makeup' && ` · ${t('Học bù')}`}
                        {s.status === 'done' && ` · ${t('{a}/{b} có mặt', { a: s.present, b: s.marked })}`}
                      </div>
                    </button>
                  ))}
                  {list.length === 0 && <div className="text-xs text-slate-300">—</div>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {open && <SessionModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
