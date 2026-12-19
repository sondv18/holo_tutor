// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục: môn học (số buổi, học phí mặc định), phòng học, chi nhánh.
import { useState } from 'react';
import { FEE_MODE_LABELS, FEE_MODES, type BranchDto, type CourseDto, type FeeMode, type RoomDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtVnd } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea } from '../components/ui.tsx';
import { parseMoney, useAct, useCatalog } from '../components/edu.tsx';

export default function Catalog() {
  const can = useApp((s) => s.can)('catalog.manage');
  const cat = useCatalog();
  const [tab, setTab] = useState<'courses' | 'rooms' | 'branches'>('courses');
  const [edit, setEdit] = useState<{ kind: 'course'; v: CourseDto | null } | { kind: 'room'; v: RoomDto | null } | { kind: 'branch'; v: BranchDto | null } | null>(null);
  if (!cat.ready) return <Loading />;
  const add = () => setEdit(tab === 'courses' ? { kind: 'course', v: null } : tab === 'rooms' ? { kind: 'room', v: null } : { kind: 'branch', v: null });
  return (
    <div>
      <PageHeader title={t('Môn học và phòng')} actions={can && <Button data-tour="catalog-add" onClick={add}>{t('+ Thêm')}</Button>} />
      <Tabs
        tour="catalog-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'courses', label: t('Môn học ({n})', { n: cat.courses.length }) },
          { id: 'rooms', label: t('Phòng học ({n})', { n: cat.rooms.length }) },
          { id: 'branches', label: t('Chi nhánh ({n})', { n: cat.branches.length }) },
        ]}
      />
      <Card tour="catalog-list">
        <div className="divide-y divide-slate-100">
          {tab === 'courses' &&
            cat.courses.map((c) => (
              <button key={c.id} type="button" disabled={!can} onClick={() => setEdit({ kind: 'course', v: c })} className="flex w-full flex-wrap items-center gap-3 py-2 text-left hover:bg-slate-50">
                <div className="flex-1">
                  <div className="font-medium">
                    {c.code && `${c.code} · `}
                    {c.name} {!c.active && <Badge>{t('Ngừng mở')}</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {c.level && `${c.level} · `}
                    {t('{n} buổi × {m} phút', { n: c.totalSessions, m: c.sessionMinutes })}
                  </div>
                </div>
                <div className="w-40 text-right text-sm tabular">
                  {fmtVnd(c.fee)}
                  <div className="text-xs text-slate-500">{t(FEE_MODE_LABELS[c.feeMode])}</div>
                </div>
              </button>
            ))}
          {tab === 'rooms' &&
            cat.rooms.map((r) => (
              <button key={r.id} type="button" disabled={!can} onClick={() => setEdit({ kind: 'room', v: r })} className="flex w-full items-center gap-3 py-2 text-left hover:bg-slate-50">
                <span className="flex-1 font-medium">
                  {r.name} {!r.active && <Badge>{t('Ngừng dùng')}</Badge>}
                </span>
                <span className="w-40 text-sm text-slate-600">{r.branchName}</span>
                <span className="w-28 text-right text-sm">{r.capacity ? t('{n} chỗ', { n: r.capacity }) : '—'}</span>
              </button>
            ))}
          {tab === 'branches' &&
            cat.branches.map((b) => (
              <button key={b.id} type="button" disabled={!can} onClick={() => setEdit({ kind: 'branch', v: b })} className="flex w-full items-center gap-3 py-2 text-left hover:bg-slate-50">
                <span className="flex-1 font-medium">
                  {b.name} {!b.active && <Badge>{t('Ngừng hoạt động')}</Badge>}
                </span>
                <span className="text-sm text-slate-600">{b.address}</span>
              </button>
            ))}
        </div>
      </Card>
      {edit?.kind === 'course' && <CourseForm v={edit.v} onClose={() => setEdit(null)} />}
      {edit?.kind === 'room' && <RoomForm v={edit.v} branches={cat.branches} onClose={() => setEdit(null)} />}
      {edit?.kind === 'branch' && <BranchForm v={edit.v} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Dialog({ title, busy, onClose, onSave, children }: { title: string; busy: boolean; onClose: () => void; onSave: () => void; children: React.ReactNode }) {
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
          <Button loading={busy} onClick={onSave}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </Modal>
  );
}

const Active = ({ v, on, label }: { v: boolean; on: (v: boolean) => void; label: string }) => (
  <label className="flex items-center gap-2 text-sm sm:col-span-2">
    <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />
    {label}
  </label>
);

function CourseForm({ v, onClose }: { v: CourseDto | null; onClose: () => void }) {
  const { busy, run } = useAct();
  const [f, setF] = useState({
    code: v?.code ?? '',
    name: v?.name ?? '',
    level: v?.level ?? '',
    totalSessions: v?.totalSessions ?? 24,
    sessionMinutes: v?.sessionMinutes ?? 90,
    feeMode: (v?.feeMode ?? 'course') as FeeMode,
    fee: v?.fee ?? 0,
    description: v?.description ?? '',
    active: v?.active ?? true,
  });
  const save = async () => (await run(() => (v ? api.put(`/courses/${v.id}`, f) : api.post('/courses', f)), t('Đã lưu môn học'))) && onClose();
  return (
    <Dialog title={v ? t('Sửa môn học') : t('Thêm môn học')} busy={busy} onClose={onClose} onSave={() => void save()}>
      <Field label={t('Mã khóa')}>
        <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="TOAN" />
      </Field>
      <Field label={t('Trình độ')}>
        <Input value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} />
      </Field>
      <Field label={t('Tên môn học')} className="sm:col-span-2">
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label={t('Số buổi')}>
        <Input type="number" value={f.totalSessions} onChange={(e) => setF({ ...f, totalSessions: Number(e.target.value) })} />
      </Field>
      <Field label={t('Phút mỗi buổi')}>
        <Input type="number" value={f.sessionMinutes} onChange={(e) => setF({ ...f, sessionMinutes: Number(e.target.value) })} />
      </Field>
      <Field label={t('Cách thu học phí')}>
        <Select value={f.feeMode} onChange={(e) => setF({ ...f, feeMode: e.target.value as FeeMode })}>
          {FEE_MODES.map((m) => (
            <option key={m} value={m}>
              {t(FEE_MODE_LABELS[m])}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Học phí')}>
        <Input inputMode="numeric" value={f.fee.toLocaleString('vi-VN')} onChange={(e) => setF({ ...f, fee: parseMoney(e.target.value) })} />
      </Field>
      <Field label={t('Mô tả')} className="sm:col-span-2">
        <Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </Field>
      <Active v={f.active} on={(active) => setF({ ...f, active })} label={t('Đang mở tuyển sinh')} />
    </Dialog>
  );
}

function RoomForm({ v, branches, onClose }: { v: RoomDto | null; branches: BranchDto[]; onClose: () => void }) {
  const { busy, run } = useAct();
  const [f, setF] = useState({ branchId: v?.branchId ?? branches[0]?.id ?? '', name: v?.name ?? '', capacity: v?.capacity ?? 15, active: v?.active ?? true });
  const save = async () => (await run(() => (v ? api.put(`/rooms/${v.id}`, f) : api.post('/rooms', f)), t('Đã lưu phòng học'))) && onClose();
  return (
    <Dialog title={v ? t('Sửa phòng học') : t('Thêm phòng học')} busy={busy} onClose={onClose} onSave={() => void save()}>
      <Field label={t('Tên phòng')}>
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label={t('Sức chứa')}>
        <Input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} />
      </Field>
      <Field label={t('Chi nhánh')} className="sm:col-span-2">
        <Select value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Active v={f.active} on={(active) => setF({ ...f, active })} label={t('Đang dùng')} />
    </Dialog>
  );
}

function BranchForm({ v, onClose }: { v: BranchDto | null; onClose: () => void }) {
  const { busy, run } = useAct();
  const [f, setF] = useState({ name: v?.name ?? '', address: v?.address ?? '', active: v?.active ?? true });
  const save = async () => (await run(() => (v ? api.put(`/branches/${v.id}`, f) : api.post('/branches', f)), t('Đã lưu chi nhánh'))) && onClose();
  return (
    <Dialog title={v ? t('Sửa chi nhánh') : t('Thêm chi nhánh')} busy={busy} onClose={onClose} onSave={() => void save()}>
      <Field label={t('Tên chi nhánh')} className="sm:col-span-2">
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label={t('Địa chỉ')} className="sm:col-span-2">
        <Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
      </Field>
      <Active v={f.active} on={(active) => setF({ ...f, active })} label={t('Đang hoạt động')} />
    </Dialog>
  );
}
