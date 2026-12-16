// SPDX-License-Identifier: GPL-3.0-or-later
// Hồ sơ học sinh: thông tin + phụ huynh, ghi danh, học phí (phải thu, phiếu thu / chi), điểm danh, kết quả kiểm tra.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ATT_LABELS,
  CHARGE_KIND_LABELS,
  PAY_METHOD_LABELS,
  PAY_METHODS,
  STUDENT_STATUS_LABELS,
  TEST_KIND_LABELS,
  TEST_KINDS,
  addDays,
  minToHm,
  progressText,
  type PayMethod,
  type StudentDetailDto,
  type TestKind,
} from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDate, fmtVnd, todayIso } from '../lib/format.ts';
import { newKey } from '../lib/live.ts';
import { printUrl } from '../lib/print.ts';
import { useApp } from '../lib/store.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Tabs } from '../components/ui.tsx';
import { MessageDialog, NoticeDialog, useShopName } from '../components/tutor.tsx';
import { ATT_COLORS, EnrollDialog, EnrollmentRow, ReasonDialog, ReceiptDialog, StudentForm, parseMoney, useAct } from '../components/edu.tsx';

type Dlg = null | 'edit' | 'enroll' | 'receipt' | 'refund' | 'adjust' | 'test' | 'notice' | 'progress' | { voidCharge: string } | { voidPay: string };

export default function StudentDetail() {
  const { id = '' } = useParams();
  const can = useApp((s) => s.can);
  const { busy, run } = useAct();
  const [tab, setTab] = useState<'enroll' | 'fees' | 'att' | 'tests'>('enroll');
  const [dlg, setDlg] = useState<Dlg>(null);
  const q = useQuery({ queryKey: ['student', id], queryFn: () => api.get<StudentDetailDto>(`/students/${id}`) });
  const shopName = useShopName();
  if (!q.data) return <Loading />;
  const d = q.data;
  const s = d.student;
  const live = d.enrollments.filter((e) => e.status === 'active' || e.status === 'reserved');
  const close = () => setDlg(null);

  return (
    <div>
      <PageHeader
        back={
          <Link to="/students" className="text-sm text-slate-500 hover:underline">
            ← {t('Học sinh')}
          </Link>
        }
        title={
          <span>
            {s.name} <span className="text-base text-slate-400">{s.code}</span> <Badge>{t(STUDENT_STATUS_LABELS[s.status])}</Badge>
          </span>
        }
        subtitle={[s.phone, s.parentName && `${s.parentRelation || t('Phụ huynh')}: ${s.parentName} ${s.parentPhone}`, s.birthDay && t('Sinh {d}', { d: fmtDate(s.birthDay) }), s.grade, s.school, s.address].filter(Boolean).join(' · ')}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('fee.collect') && <Button onClick={() => setDlg('receipt')}>{t('Thu tiền')}</Button>}
            {can('enroll.manage') && (
              <Button variant="outline" onClick={() => setDlg('enroll')}>
                {t('+ Ghi danh')}
              </Button>
            )}
            {can('fee.view') && (
              <Button variant="outline" onClick={() => setDlg('notice')}>
                {t('Báo học phí')}
              </Button>
            )}
            <Button variant="outline" onClick={() => setDlg('progress')}>
              {t('Kết quả học tập')}
            </Button>
            {can('student.manage') && (
              <Button variant="outline" onClick={() => setDlg('edit')}>
                {t('Sửa')}
              </Button>
            )}
          </div>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <Card>
          <div className="text-xs text-slate-500">{t('Phải thu')}</div>
          <div className="text-xl font-semibold tabular">{fmtVnd(d.totals.charged)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t('Đã thu')}</div>
          <div className="text-xl font-semibold tabular">{fmtVnd(d.totals.paid)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t('Đã hoàn')}</div>
          <div className="text-xl font-semibold tabular">{fmtVnd(d.totals.refunded)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{d.totals.balance >= 0 ? t('Còn nợ') : t('Đang dư')}</div>
          <div className={`text-xl font-semibold tabular ${d.totals.balance > 0 ? 'text-red-700' : d.totals.balance < 0 ? 'text-emerald-700' : ''}`}>{fmtVnd(Math.abs(d.totals.balance))}</div>
          <div className="mt-1 flex gap-1">
            {d.totals.balance < 0 && can('fee.refund') && (
              <Button size="xs" variant="outline" onClick={() => setDlg('refund')}>
                {t('Hoàn tiền')}
              </Button>
            )}
            {can('fee.void') && (
              <Button size="xs" variant="ghost" onClick={() => setDlg('adjust')}>
                {t('Điều chỉnh')}
              </Button>
            )}
          </div>
        </Card>
      </div>
      {s.note && <p className="mb-3 text-sm text-slate-600">{s.note}</p>}
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'enroll', label: t('Lớp đang học ({n})', { n: live.length }) },
          { id: 'fees', label: t('Học phí') },
          { id: 'att', label: t('Điểm danh') },
          { id: 'tests', label: t('Kiểm tra ({n})', { n: d.tests.length }) },
        ]}
      />
      {tab === 'enroll' && (
        <Card>
          <div className="divide-y divide-slate-100">
            {d.enrollments.map((e) => (
              <EnrollmentRow key={e.id} e={e} />
            ))}
            {d.enrollments.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Học sinh chưa ghi danh lớp nào.')}</p>}
          </div>
        </Card>
      )}
      {tab === 'fees' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={t('Khoản phải thu')}>
            <div className="divide-y divide-slate-100">
              {d.charges.map((c) => (
                <div key={c.id} className={`flex items-center gap-2 py-2 text-sm ${c.status === 'void' ? 'text-slate-400 line-through' : ''}`}>
                  <div className="flex-1">
                    <div>
                      {t(CHARGE_KIND_LABELS[c.kind])}
                      {c.period && ` ${c.period}`}
                      {c.className && <span className="text-slate-500"> · {c.className}</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {fmtDate(c.day)}
                      {c.sessions > 0 && ` · ${t('{n} buổi', { n: c.sessions })}`}
                      {c.discount > 0 && ` · ${t('Giảm {a}: {r}', { a: fmtVnd(c.discount), r: c.discountReason })}`}
                      {c.note && ` · ${c.note}`}
                      {c.voidReason && ` · ${t('Hủy: {r}', { r: c.voidReason })}`}
                    </div>
                  </div>
                  <span className="w-28 text-right tabular">{fmtVnd(c.net)}</span>
                  {c.status === 'open' && can('fee.void') && (
                    <Button size="xs" variant="ghost" onClick={() => setDlg({ voidCharge: c.id })}>
                      {t('Hủy')}
                    </Button>
                  )}
                </div>
              ))}
              {d.charges.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có khoản phải thu.')}</p>}
            </div>
          </Card>
          <Card title={t('Phiếu thu, phiếu chi')}>
            <div className="divide-y divide-slate-100">
              {d.payments.map((p) => (
                <div key={p.id} className={`flex items-center gap-2 py-2 text-sm ${p.status === 'void' ? 'text-slate-400 line-through' : ''}`}>
                  <div className="flex-1">
                    <div>
                      {p.code} · {p.kind === 'receipt' ? t('Thu') : t('Hoàn')} {t(PAY_METHOD_LABELS[p.method])}
                    </div>
                    <div className="text-xs text-slate-500">
                      {fmtDate(p.day)} · {p.createdBy}
                      {p.note && ` · ${p.note}`}
                      {p.voidReason && ` · ${t('Hủy: {r}', { r: p.voidReason })}`}
                    </div>
                  </div>
                  <span className={`w-28 text-right tabular ${p.kind === 'refund' ? 'text-red-700' : ''}`}>
                    {p.kind === 'refund' ? '−' : ''}
                    {fmtVnd(p.amount)}
                  </span>
                  <Button size="xs" variant="ghost" onClick={() => void printUrl(`/print/receipt/${p.id}`)}>
                    {t('In')}
                  </Button>
                  {p.status === 'done' && can('fee.void') && (
                    <Button size="xs" variant="ghost" onClick={() => setDlg({ voidPay: p.id })}>
                      {t('Hủy')}
                    </Button>
                  )}
                </div>
              ))}
              {d.payments.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có phiếu nào.')}</p>}
            </div>
          </Card>
        </div>
      )}
      {tab === 'att' && (
        <Card>
          <div className="divide-y divide-slate-100">
            {d.attendance.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="w-40 tabular">
                  {fmtDate(a.day)} {minToHm(a.startMin)}
                </span>
                <span className="w-32">{a.classCode}</span>
                <Badge color={ATT_COLORS[a.status]}>{t(ATT_LABELS[a.status])}</Badge>
                {a.makeupOf && <Badge color="violet">{t('Học bù')}</Badge>}
                {a.madeUp && <span className="text-xs text-violet-700">{t('Đã học bù')}</span>}
                <span className="flex-1 text-xs text-slate-500">{a.note}</span>
              </div>
            ))}
            {d.attendance.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có buổi điểm danh.')}</p>}
          </div>
        </Card>
      )}
      {tab === 'tests' && (
        <Card actions={can('student.manage') && <Button size="sm" onClick={() => setDlg('test')}>{t('+ Thêm kết quả')}</Button>}>
          <div className="divide-y divide-slate-100">
            {d.tests.map((x) => (
              <div key={x.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-24 tabular">{fmtDate(x.day)}</span>
                <span className="w-24">{t(TEST_KIND_LABELS[x.kind])}</span>
                <span className="w-28 font-semibold tabular">{x.score !== null ? `${x.score}${x.maxScore ? `/${x.maxScore}` : ''}` : '—'}</span>
                <span className="w-24">{x.resultLevel}</span>
                <span className="flex-1 text-slate-600">
                  {x.className && `${x.className} · `}
                  {x.comment}
                </span>
                {can('student.manage') && (
                  <Button size="xs" variant="ghost" loading={busy} onClick={() => void run(() => api.del(`/tests/${x.id}`), t('Đã xóa'))}>
                    {t('Xóa')}
                  </Button>
                )}
              </div>
            ))}
            {d.tests.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có kết quả kiểm tra.')}</p>}
          </div>
        </Card>
      )}

      {dlg === 'edit' && <StudentForm s={s} onClose={close} />}
      {dlg === 'notice' && <NoticeDialog studentId={s.id} period={todayIso().slice(0, 7)} pickMonth onClose={close} />}
      {dlg === 'progress' && (
        <MessageDialog
          title={t('Kết quả học tập 30 ngày gần nhất')}
          hint={t('Sửa nếu cần rồi chép gửi phụ huynh.')}
          onClose={close}
          text={progressText({
            shopName,
            studentName: s.name,
            from: addDays(todayIso(), -30),
            to: todayIso(),
            attendance: d.attendance,
            tests: d.tests.map((x) => ({ day: x.day, kindLabel: TEST_KIND_LABELS[x.kind], score: x.score, maxScore: x.maxScore, comment: x.comment })),
          })}
        />
      )}
      {dlg === 'enroll' && <EnrollDialog studentId={s.id} onClose={close} />}
      {dlg === 'receipt' && <ReceiptDialog studentId={s.id} balance={d.totals.balance} enrollments={live} onClose={close} />}
      {dlg === 'refund' && <RefundDialog studentId={s.id} max={-d.totals.balance} onClose={close} />}
      {dlg === 'adjust' && <AdjustDialog studentId={s.id} onClose={close} />}
      {dlg === 'test' && <TestDialog studentId={s.id} onClose={close} />}
      {dlg && typeof dlg === 'object' && 'voidCharge' in dlg && (
        <ReasonDialog title={t('Hủy khoản phải thu')} label={t('Lý do hủy')} danger busy={busy} onClose={close} onSubmit={async (reason) => (await run(() => api.post(`/fees/charges/${dlg.voidCharge}/void`, { reason }), t('Đã hủy khoản phải thu'))) && close()} />
      )}
      {dlg && typeof dlg === 'object' && 'voidPay' in dlg && (
        <ReasonDialog title={t('Hủy phiếu')} label={t('Lý do hủy')} danger busy={busy} onClose={close} onSubmit={async (reason) => (await run(() => api.post(`/fees/payments/${dlg.voidPay}/void`, { reason }), t('Đã hủy phiếu'))) && close()}>
          <p className="text-sm text-slate-600">{t('Chỉ hủy được phiếu trong ngày chưa kiểm két. Ngày đã chốt thì lập phiếu điều chỉnh.')}</p>
        </ReasonDialog>
      )}
    </div>
  );
}

function RefundDialog({ studentId, max, onClose }: { studentId: string; max: number; onClose: () => void }) {
  const { busy, run } = useAct();
  const [key] = useState(newKey);
  const [amount, setAmount] = useState(max);
  const [method, setMethod] = useState<PayMethod>('cash');
  return (
    <ReasonDialog
      title={t('Hoàn tiền cho học sinh')}
      label={t('Lý do hoàn tiền')}
      busy={busy}
      onClose={onClose}
      onSubmit={async (reason) => (await run(() => api.post('/fees/refunds', { clientKey: key, studentId, amount, method, reason }), t('Đã lập phiếu chi hoàn tiền'))) && onClose()}
    >
      <p className="text-sm text-slate-600">{t('Học sinh đang dư {a}. Chỉ hoàn được tối đa số dư này.', { a: fmtVnd(max) })}</p>
      <Field label={t('Số tiền hoàn')}>
        <Input inputMode="numeric" value={amount ? amount.toLocaleString('vi-VN') : ''} onChange={(e) => setAmount(parseMoney(e.target.value))} />
      </Field>
      <Field label={t('Hình thức')}>
        <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
          {PAY_METHODS.map((m) => (
            <option key={m} value={m}>
              {t(PAY_METHOD_LABELS[m])}
            </option>
          ))}
        </Select>
      </Field>
    </ReasonDialog>
  );
}

function AdjustDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const { busy, run } = useAct();
  const [amount, setAmount] = useState('');
  return (
    <ReasonDialog
      title={t('Điều chỉnh công nợ')}
      label={t('Lý do điều chỉnh')}
      busy={busy}
      onClose={onClose}
      onSubmit={async (reason) => (await run(() => api.post('/fees/adjust', { studentId, enrollmentId: null, amount: parseMoney(amount), reason }), t('Đã điều chỉnh'))) && onClose()}
    >
      <Field label={t('Số tiền (dương = thu thêm, âm = giảm nợ)')}>
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="-200000" />
      </Field>
    </ReasonDialog>
  );
}

function TestDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const { busy, run } = useAct();
  const [f, setF] = useState({ day: todayIso(), kind: 'placement' as TestKind, score: '', maxScore: '10', resultLevel: '', comment: '' });
  const save = async () =>
    (await run(
      () =>
        api.post(`/students/${studentId}/tests`, {
          day: f.day,
          kind: f.kind,
          classId: null,
          score: f.score.trim() ? Number(f.score) : null,
          maxScore: f.maxScore.trim() ? Number(f.maxScore) : null,
          resultLevel: f.resultLevel,
          comment: f.comment,
        }),
      t('Đã lưu kết quả'),
    )) && onClose();
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Kết quả kiểm tra')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Ngày')}>
          <Input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
        </Field>
        <Field label={t('Loại')}>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TestKind })}>
            {TEST_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(TEST_KIND_LABELS[k])}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Điểm')}>
          <Input value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label={t('Thang điểm')}>
          <Input value={f.maxScore} onChange={(e) => setF({ ...f, maxScore: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label={t('Xếp trình độ')}>
          <Input value={f.resultLevel} onChange={(e) => setF({ ...f, resultLevel: e.target.value })} />
        </Field>
        <Field label={t('Nhận xét')}>
          <Input value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
