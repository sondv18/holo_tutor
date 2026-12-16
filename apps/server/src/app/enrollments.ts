// SPDX-License-Identifier: GPL-3.0-or-later
// Ghi danh, bảo lưu, chuyển lớp, thôi học (docs/02-dac-ta.md mục 4, 6: BR-07..11, BR-17..19).
import type { z } from 'zod';
import { addDays, prorate, type ConvertTrialInput, type EnrollInput, type EnrollmentDto, type FeeMode, type ReserveInput, type ResumeInput, type TransferInput, type WithdrawInput } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { compactDay, nextCode } from '../core/codes.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { getPolicy } from './policy.ts';
import { assertBranch } from './scope.ts';
import { addCharge, assertDiscountAllowed, chargeMonth, monthCreditAfter } from './fees.ts';
import { syncReferral } from './referrals.ts';

// ---------- số buổi, giá trị
export interface Pause {
  from_day: string;
  until_day: string;
}
export const pausesOf = (ctx: AppContext, enrollmentId: string): Pause[] =>
  ctx.db.all<Pause & Row>('SELECT from_day, until_day FROM enrollment_pauses WHERE enrollment_id = ?', enrollmentId);

/** Ngày `day` học sinh có thuộc lớp không: từ ngày bắt đầu, trước ngày kết thúc, ngoài khoảng bảo lưu (BR-15). */
export function studiesOn(e: Row, pauses: Pause[], day: string): boolean {
  if (day < e.start_day) return false;
  if (e.end_day && day >= e.end_day) return false;
  return !pauses.some((p) => p.from_day <= day && day <= p.until_day);
}

export const countedStatuses = (ctx: AppContext): string[] => (getPolicy(ctx).absentCounts ? ['present', 'late', 'absent'] : ['present', 'late']);

/** Số buổi điểm danh tính là đã dùng (BR-13), kể cả buổi học thử. */
export function countedSessions(ctx: AppContext, enrollmentId: string): number {
  const st = countedStatuses(ctx);
  return ctx.db.get<Row>(`SELECT COUNT(*) AS n FROM attendance WHERE enrollment_id = ? AND status IN (${st.map(() => '?').join(',')})`, enrollmentId, ...st)!.n as number;
}
/** Số buổi đã dùng của gói (BR-13); không tính các buổi học thử miễn phí trước khi chuyển chính thức (BR-39). */
export function usedSessions(ctx: AppContext, enrollmentId: string): number {
  const free = (ctx.db.get<Row>('SELECT free_sessions FROM enrollments WHERE id = ?', enrollmentId)?.free_sessions as number) ?? 0;
  return Math.max(0, countedSessions(ctx, enrollmentId) - free);
}
/** Lớp phụ huynh trả thẳng gia sư: trung tâm không lập học phí (BR-35). */
export const isDirect = (ctx: AppContext, classId: string): boolean => ctx.db.get<Row>('SELECT pay_flow FROM classes WHERE id = ?', classId)?.pay_flow === 'direct';

/** Tổng tiền đã lập cho các buổi mua (học phí khóa / gói buổi, không gồm buổi vượt gói). */
function poolValue(ctx: AppContext, enrollmentId: string): number {
  return ctx.db.get<Row>(
    "SELECT COALESCE(SUM(net), 0) AS s FROM fee_charges WHERE enrollment_id = ? AND status = 'open' AND kind IN ('course','session') AND COALESCE(ref_type, '') <> 'attendance'",
    enrollmentId,
  )!.s as number;
}

export interface EnrollmentStats {
  used: number;
  remaining: number | null;
  remainingValue: number;
}
export function statsOf(ctx: AppContext, e: Row, asOf?: string): EnrollmentStats {
  const used = usedSessions(ctx, e.id);
  if (e.fee_mode === 'month') return { used, remaining: null, remainingValue: asOf ? monthCreditAfter(ctx, e, asOf) : 0 };
  const remaining = Math.max(0, e.sessions - used);
  const pool = poolValue(ctx, e.id);
  return { used, remaining, remainingValue: e.sessions > 0 ? prorate(pool, remaining, e.sessions) : 0 };
}

const ENR_SQL = `SELECT e.*, s.name AS student_name, s.code AS student_code, c.code AS class_code, c.name AS class_name
  FROM enrollments e JOIN students s ON s.id = e.student_id JOIN classes c ON c.id = e.class_id`;

export function enrollmentDto(ctx: AppContext, r: Row): EnrollmentDto {
  const st = statsOf(ctx, r, r.status === 'active' || r.status === 'reserved' ? shopDay(ctx) : undefined);
  const att = { present: 0, late: 0, excused: 0, absent: 0 } as EnrollmentDto['attendance'];
  for (const a of ctx.db.all<Row>('SELECT status, COUNT(*) AS n FROM attendance WHERE enrollment_id = ? GROUP BY status', r.id)) att[a.status as keyof typeof att] = a.n;
  const makeupDue = ctx.db.get<Row>(
    `SELECT COUNT(*) AS n FROM attendance a WHERE a.enrollment_id = ? AND a.status = 'excused'
     AND NOT EXISTS (SELECT 1 FROM attendance b WHERE b.makeup_of = a.id) AND NOT EXISTS (SELECT 1 FROM makeup_slots m WHERE m.attendance_id = a.id)`,
    r.id,
  )!.n as number;
  return {
    id: r.id,
    code: r.code,
    studentId: r.student_id,
    studentName: r.student_name,
    studentCode: r.student_code,
    classId: r.class_id,
    classCode: r.class_code,
    className: r.class_name,
    feeMode: r.fee_mode,
    unitPrice: r.unit_price,
    sessions: r.sessions,
    used: st.used,
    remaining: st.remaining,
    remainingValue: st.remainingValue,
    startDay: r.start_day,
    endDay: r.end_day,
    status: r.status,
    reserveFrom: r.reserve_from,
    reserveUntil: r.reserve_until,
    fromEnrollmentId: r.from_enrollment_id,
    toEnrollmentId: r.to_enrollment_id,
    endReason: r.end_reason,
    attendance: att,
    makeupDue,
    trial: !!r.trial,
    freeSessions: r.free_sessions,
    createdAt: r.created_at,
  };
}

export const getEnrollmentDto = (ctx: AppContext, id: string): EnrollmentDto => enrollmentDto(ctx, ctx.db.get<Row>(`${ENR_SQL} WHERE e.id = ?`, id)!);

export function listEnrollments(ctx: AppContext, actor: Actor, q: { classId?: string; studentId?: string }): EnrollmentDto[] {
  requirePerm(actor, 'student.view');
  return ctx.db
    .all<Row>(
      `${ENR_SQL} WHERE (? IS NULL OR e.class_id = ?) AND (? IS NULL OR e.student_id = ?) AND (? IS NULL OR c.branch_id = ?)
       ORDER BY CASE e.status WHEN 'active' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, s.name COLLATE NOCASE, e.created_at`,
      q.classId || null,
      q.classId || null,
      q.studentId || null,
      q.studentId || null,
      actor.branchId,
      actor.branchId,
    )
    .map((r) => enrollmentDto(ctx, r));
}

function loadEnrollment(ctx: AppContext, actor: Actor, id: string): Row {
  const e = ctx.db.get<Row>('SELECT e.*, c.branch_id FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.id = ?', id);
  if (!e) throw notFound('Ghi danh');
  assertBranch(actor, e.branch_id);
  return e;
}

// ---------- ghi danh
/** Số buổi chưa dạy (chưa hủy) của lớp từ ngày `from` (BR-10). */
function sessionsLeft(ctx: AppContext, c: Row, from: string): number {
  const planned = ctx.db.get<Row>("SELECT COUNT(*) AS n FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup'", c.id)!.n as number;
  if (!planned) return c.total_sessions;
  const before = ctx.db.get<Row>(
    "SELECT COUNT(*) AS n FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup' AND (status = 'done' OR day < ?)",
    c.id,
    from,
  )!.n as number;
  return Math.max(0, Math.max(c.total_sessions, planned) - before);
}

/** Số buổi mua: trọn khóa = buổi còn lại của lớp (BR-10); theo buổi = số buổi trả trước (0 = trả sau theo buổi thực học). */
function packageSessions(ctx: AppContext, c: Row, startDay: string, requested: number | undefined): number {
  const mode = c.fee_mode as FeeMode;
  const sessions = mode === 'month' ? 0 : mode === 'course' ? (requested ?? sessionsLeft(ctx, c, startDay)) : (requested ?? 0);
  if (mode === 'course' && sessions <= 0) throw badRequest('Lớp không còn buổi để ghi danh');
  return sessions;
}
const grossOf = (c: Row, sessions: number): number => (c.fee_mode === 'course' ? prorate(c.fee, sessions, c.total_sessions) : c.fee_mode === 'session' ? c.fee * sessions : c.fee);

/** BR-21: lập phải thu ngay lúc ghi danh, giá chốt. BR-35: lớp phụ huynh trả thẳng gia sư không lập. */
function chargeNew(ctx: AppContext, actor: Actor, e: Row, c: Row, discount: number, discountReason: string, fromEnrollmentId: string | null): void {
  if (c.pay_flow === 'direct') return;
  const mode = c.fee_mode as FeeMode;
  if (mode === 'course' || (mode === 'session' && e.sessions > 0))
    addCharge(ctx, actor, {
      studentId: e.student_id,
      enrollmentId: e.id,
      kind: mode,
      sessions: e.sessions,
      amount: grossOf(c, e.sessions),
      discount,
      discountReason,
      note: `${c.code}`,
      day: shopDay(ctx),
      refType: fromEnrollmentId ? 'transfer' : null,
      refId: fromEnrollmentId,
    });
  // BR-38: học phí tháng trả sau thì lập cuối tháng (Lập học phí tháng), không lập lúc ghi danh
  if (mode === 'month' && getPolicy(ctx).monthBilling === 'prepaid') chargeMonth(ctx, actor, e, e.start_day.slice(0, 7), { discount, reason: discountReason });
}

interface NewEnrollment {
  clientKey: string;
  studentId: string;
  cls: Row;
  startDay: string;
  sessions: number | undefined;
  discount: number;
  discountReason: string;
  note: string;
  fromEnrollmentId: string | null;
  trial?: boolean;
}

function createEnrollment(ctx: AppContext, actor: Actor, n: NewEnrollment): string {
  const c = n.cls;
  if (c.status === 'cancelled' || c.status === 'finished') throw conflict('CLASS_CLOSED', 'Lớp đã kết thúc hoặc đã hủy');
  // BR-08: không ghi danh trùng
  if (ctx.db.get("SELECT 1 FROM enrollments WHERE class_id = ? AND student_id = ? AND status IN ('active','reserved')", c.id, n.studentId))
    throw conflict('ALREADY_ENROLLED', 'Học sinh đã ghi danh lớp này');
  // BR-07: lớp đủ sĩ số
  const occupied = ctx.db.get<Row>("SELECT COUNT(*) AS n FROM enrollments WHERE class_id = ? AND status IN ('active','reserved')", c.id)!.n as number;
  if (occupied >= c.capacity) throw conflict('CLASS_FULL', `Lớp ${c.code} đã đủ ${c.capacity} học sinh`);
  const mode = c.fee_mode as FeeMode;
  const sessions = n.trial ? getPolicy(ctx).trialSessions : packageSessions(ctx, c, n.startDay, n.sessions);
  if (!n.trial) assertDiscountAllowed(ctx, actor, grossOf(c, sessions), n.discount, n.discountReason);
  const id = uuidv7();
  const now = ctx.now();
  const code = nextCode(ctx.db, 'enrollments', `GD${compactDay(n.startDay).slice(0, 4)}`, 4);
  ctx.db.run(
    `INSERT INTO enrollments(id, code, student_id, class_id, fee_mode, unit_price, sessions, start_day, status, from_enrollment_id, note, client_key, trial, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,'active',?,?,?,?,?,?,?)`,
    id,
    code,
    n.studentId,
    c.id,
    mode,
    c.fee,
    sessions,
    n.startDay,
    n.fromEnrollmentId,
    n.note,
    n.clientKey,
    n.trial ? 1 : 0,
    actor.userId,
    now,
    now,
  );
  if (!n.trial) chargeNew(ctx, actor, ctx.db.get<Row>('SELECT * FROM enrollments WHERE id = ?', id)!, c, n.discount, n.discountReason, n.fromEnrollmentId);
  // BR-11: học sinh tiềm năng thành đang học
  ctx.db.run("UPDATE students SET status = 'active', updated_at = ? WHERE id = ? AND status <> 'active'", now, n.studentId);
  return id;
}

export function enroll(ctx: AppContext, actor: Actor, i: z.infer<typeof EnrollInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.manage');
  // BR-09: gửi lại cùng client_key → trả bản đã tạo
  const dup = ctx.db.get<Row>('SELECT id FROM enrollments WHERE client_key = ?', i.clientKey);
  if (dup) return getEnrollmentDto(ctx, dup.id);
  let id = '';
  ctx.db.tx(() => {
    const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', i.classId);
    if (!c) throw notFound('Lớp');
    assertBranch(actor, c.branch_id);
    const st = ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', i.studentId);
    if (!st) throw notFound('Học sinh');
    assertBranch(actor, st.branch_id);
    const startDay = i.startDay ?? (c.start_day > shopDay(ctx) ? c.start_day : shopDay(ctx));
    id = createEnrollment(ctx, actor, {
      clientKey: i.clientKey,
      studentId: i.studentId,
      cls: c,
      startDay,
      sessions: i.sessions,
      discount: i.discount,
      discountReason: i.discountReason,
      note: i.note,
      fromEnrollmentId: null,
      trial: i.trial,
    });
    ctx.audit(actor, 'enroll.create', 'enrollment', id, i);
    syncReferral(ctx, actor, c.id, null);
  });
  ctx.notify('students', 'fees', 'schedule');
  return getEnrollmentDto(ctx, id);
}

// ---------- học thử (BR-39)
/** Chuyển học thử thành chính thức từ hôm nay: các buổi đã học thử miễn phí, lập học phí như ghi danh mới. */
export function convertTrial(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ConvertTrialInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.manage');
  ctx.db.tx(() => {
    const e = loadEnrollment(ctx, actor, id);
    if (!e.trial) throw conflict('NOT_TRIAL', 'Ghi danh này không phải học thử');
    if (e.status !== 'active') throw conflict('BAD_STATUS', 'Chỉ chuyển được học thử đang học');
    const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', e.class_id)!;
    const today = shopDay(ctx);
    const sessions = packageSessions(ctx, c, today, i.sessions);
    assertDiscountAllowed(ctx, actor, grossOf(c, sessions), i.discount, i.discountReason);
    ctx.db.run('UPDATE enrollments SET trial=0, free_sessions=?, sessions=?, unit_price=?, fee_mode=?, start_day=?, updated_at=? WHERE id=?', countedSessions(ctx, id), sessions, c.fee, c.fee_mode, today, ctx.now(), id);
    chargeNew(ctx, actor, ctx.db.get<Row>('SELECT * FROM enrollments WHERE id = ?', id)!, c, i.discount, i.discountReason, null);
    ctx.audit(actor, 'enroll.convert_trial', 'enrollment', id, i);
    syncReferral(ctx, actor, c.id, null);
  });
  ctx.notify('students', 'fees', 'schedule', 'referrals');
  return getEnrollmentDto(ctx, id);
}

// ---------- bảo lưu (BR-18)
export function reserve(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ReserveInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.manage');
  ctx.db.tx(() => {
    const e = loadEnrollment(ctx, actor, id);
    if (e.status !== 'active') throw conflict('BAD_STATUS', 'Chỉ bảo lưu được ghi danh đang học');
    const marked = ctx.db.get<Row>(
      'SELECT COUNT(*) AS n FROM attendance a JOIN class_sessions s ON s.id = a.session_id WHERE a.enrollment_id = ? AND s.day >= ? AND s.day <= ?',
      id,
      i.from,
      i.until,
    )!.n as number;
    if (marked) throw conflict('HAS_ATTENDANCE', 'Đã có điểm danh trong khoảng bảo lưu');
    ctx.db.run('INSERT INTO enrollment_pauses(id, enrollment_id, from_day, until_day, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?)', uuidv7(), id, i.from, i.until, i.reason, actor.userId, ctx.now());
    ctx.db.run("UPDATE enrollments SET status='reserved', reserve_from=?, reserve_until=?, reserve_reason=?, updated_at=? WHERE id=?", i.from, i.until, i.reason, ctx.now(), id);
    ctx.audit(actor, 'enroll.reserve', 'enrollment', id, i);
  });
  ctx.notify('students', 'schedule');
  return getEnrollmentDto(ctx, id);
}

/** Học lại sau bảo lưu: rút ngắn khoảng bảo lưu đến trước ngày học lại. */
export function resume(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ResumeInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.manage');
  ctx.db.tx(() => {
    const e = loadEnrollment(ctx, actor, id);
    if (e.status !== 'reserved') throw conflict('BAD_STATUS', 'Ghi danh không ở trạng thái bảo lưu');
    const day = i.day ?? shopDay(ctx);
    const p = ctx.db.get<Row>('SELECT * FROM enrollment_pauses WHERE enrollment_id = ? AND from_day = ? ORDER BY created_at DESC LIMIT 1', id, e.reserve_from);
    if (p && day <= p.until_day) {
      if (day <= p.from_day) ctx.db.run('DELETE FROM enrollment_pauses WHERE id = ?', p.id);
      else ctx.db.run('UPDATE enrollment_pauses SET until_day = ? WHERE id = ?', addDays(day, -1), p.id);
    }
    ctx.db.run("UPDATE enrollments SET status='active', reserve_from=NULL, reserve_until=NULL, updated_at=? WHERE id=?", ctx.now(), id);
    ctx.audit(actor, 'enroll.resume', 'enrollment', id, { day });
  });
  ctx.notify('students', 'schedule');
  return getEnrollmentDto(ctx, id);
}

// ---------- kết thúc ghi danh: ghi có giá trị còn lại
function closeWithCredit(ctx: AppContext, actor: Actor, e: Row, day: string, status: 'withdrawn' | 'transferred', reason: string, percent: number, refType: string): number {
  const st = statsOf(ctx, e, day);
  // Huỷ các buổi đã xếp học bù sau ngày kết thúc
  ctx.db.run('DELETE FROM makeup_slots WHERE enrollment_id = ? AND session_id IN (SELECT id FROM class_sessions WHERE day >= ?)', e.id, day);
  ctx.db.run('UPDATE enrollments SET status=?, end_day=?, end_reason=?, updated_at=? WHERE id=?', status, day, reason, ctx.now(), e.id);
  const credit = prorate(st.remainingValue, percent, 100);
  if (credit > 0)
    addCharge(ctx, actor, {
      studentId: e.student_id,
      enrollmentId: e.id,
      kind: 'credit',
      sessions: st.remaining ?? 0,
      amount: -credit,
      discount: 0,
      discountReason: '',
      note: reason,
      day: shopDay(ctx),
      refType,
      refId: e.id,
    });
  return credit;
}

/** BR-17: thôi học, ghi có giá trị buổi còn lại theo tỷ lệ hoàn (lớp hủy: 100%). Dùng chung cho hủy lớp (BR-06). */
export function withdrawEnrollment(ctx: AppContext, actor: Actor, e: Row, day: string, reason: string, percent?: number): number {
  return closeWithCredit(ctx, actor, e, day, 'withdrawn', reason, percent ?? getPolicy(ctx).refundPercent, 'withdraw');
}

export function withdraw(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof WithdrawInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.withdraw');
  ctx.db.tx(() => {
    const e = loadEnrollment(ctx, actor, id);
    if (e.status !== 'active' && e.status !== 'reserved') throw conflict('BAD_STATUS', 'Ghi danh đã kết thúc');
    const credit = withdrawEnrollment(ctx, actor, e, i.day, i.reason);
    ctx.audit(actor, 'enroll.withdraw', 'enrollment', id, { ...i, credit });
  });
  ctx.notify('students', 'fees', 'schedule');
  return getEnrollmentDto(ctx, id);
}

/** BR-19: chuyển lớp — mang số buổi còn lại sang lớp mới, ghi có lớp cũ, lập phải thu theo giá lớp mới. */
export function transfer(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof TransferInput>): EnrollmentDto {
  requirePerm(actor, 'enroll.manage');
  const dup = ctx.db.get<Row>('SELECT id FROM enrollments WHERE client_key = ?', i.clientKey);
  if (dup) return getEnrollmentDto(ctx, dup.id);
  let nid = '';
  ctx.db.tx(() => {
    const e = loadEnrollment(ctx, actor, id);
    if (e.status !== 'active' && e.status !== 'reserved') throw conflict('BAD_STATUS', 'Ghi danh đã kết thúc');
    const to = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', i.toClassId);
    if (!to) throw notFound('Lớp');
    assertBranch(actor, to.branch_id);
    if (to.id === e.class_id) throw badRequest('Chọn lớp khác lớp hiện tại');
    const st = statsOf(ctx, e, i.day);
    closeWithCredit(ctx, actor, e, i.day, 'transferred', i.reason, 100, 'transfer');
    const startDay = to.start_day > i.day ? to.start_day : i.day;
    nid = createEnrollment(ctx, actor, {
      clientKey: i.clientKey,
      studentId: e.student_id,
      cls: to,
      startDay,
      sessions: e.fee_mode !== 'month' && to.fee_mode !== 'month' ? (st.remaining ?? undefined) : undefined,
      discount: 0,
      discountReason: '',
      note: `Chuyển từ ${e.code}: ${i.reason}`,
      fromEnrollmentId: e.id,
      trial: !!e.trial,
    });
    ctx.db.run('UPDATE enrollments SET to_enrollment_id = ? WHERE id = ?', nid, e.id);
    syncReferral(ctx, actor, to.id, null);
    ctx.audit(actor, 'enroll.transfer', 'enrollment', id, { ...i, to: nid });
  });
  ctx.notify('students', 'fees', 'schedule');
  return getEnrollmentDto(ctx, nid);
}
