// SPDX-License-Identifier: GPL-3.0-or-later
// Danh sách học sinh: tìm theo tên / mã / số điện thoại học sinh hoặc phụ huynh, lọc trạng thái, xuất Excel.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { STUDENT_STATUS_LABELS, STUDENT_STATUSES, type StudentDto } from '@tutor/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader, Select } from '../components/ui.tsx';
import { StudentForm } from '../components/edu.tsx';

const STATUS_COLORS: Record<string, string> = { lead: 'amber', active: 'emerald', inactive: 'slate' };

export default function Students() {
  const can = useApp((s) => s.can);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState(false);
  const qs = new URLSearchParams({ q, ...(status ? { status } : {}) }).toString();
  const list = useQuery({ queryKey: ['students', qs], queryFn: () => api.get<StudentDto[]>(`/students?${qs}`) });
  return (
    <div>
      <PageHeader
        title={t('Học sinh')}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => download('/students/export', 'hoc-vien.xlsx').catch((e) => toast(errMsg(e), 'error'))}>
              {t('Xuất Excel')}
            </Button>
            {can('student.manage') && <Button data-tour="students-add" onClick={() => setForm(true)}>{t('+ Thêm học sinh')}</Button>}
          </div>
        }
      />
      <div data-tour="students-filter" className="mb-3 flex flex-wrap gap-2">
        <Input className="w-72" placeholder={t('Tìm tên, mã, số điện thoại…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('Mọi trạng thái')}</option>
          {STUDENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(STUDENT_STATUS_LABELS[s])}
            </option>
          ))}
        </Select>
      </div>
      {/* Khung data-tour có sẵn từ lúc vào màn (kể cả khi dữ liệu đang tải) để bước hướng dẫn không bị bỏ */}
      <div data-tour="students-list">
        {!list.data ? (
          <Loading />
        ) : list.data.length === 0 ? (
          <Empty title={t('Chưa có học sinh')}>{t('Thêm học sinh tiềm năng khi phụ huynh hỏi thông tin, rồi ghi danh vào lớp khi đăng ký học.')}</Empty>
        ) : (
          <Card>
            <div className="divide-y divide-slate-100">
              {list.data.map((s) => (
                <button key={s.id} type="button" onClick={() => nav(`/students/${s.id}`)} className="flex w-full flex-wrap items-center gap-3 py-2 text-left hover:bg-slate-50">
                  <div className="min-w-56 flex-1">
                    <div className="font-medium">
                      {s.name} <span className="text-xs text-slate-400">{s.code}</span> <Badge color={STATUS_COLORS[s.status]}>{t(STUDENT_STATUS_LABELS[s.status])}</Badge>
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.phone}
                      {s.parentName && ` · ${s.parentRelation || t('Phụ huynh')}: ${s.parentName} ${s.parentPhone}`}
                    </div>
                  </div>
                  <div className="w-56 text-xs text-slate-500">{s.activeClasses.join(', ') || '—'}</div>
                  <div className="w-32 text-right text-sm tabular">
                    {s.balance > 0 ? <span className="font-semibold text-red-700">{t('Nợ {a}', { a: fmtVnd(s.balance) })}</span> : s.balance < 0 ? <span className="text-emerald-700">{t('Dư {a}', { a: fmtVnd(-s.balance) })}</span> : <span className="text-slate-300">—</span>}
                  </div>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>
      {form && <StudentForm s={null} onClose={() => setForm(false)} onSaved={(s) => nav(`/students/${s.id}`)} />}
    </div>
  );
}
