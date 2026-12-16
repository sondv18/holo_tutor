// SPDX-License-Identifier: GPL-3.0-or-later
// Điểm danh, trừ buổi, học bù, tiền dạy (docs/02-dac-ta.md mục 5, 8: BR-12..16, BR-27..30).
import type { z } from 'zod';
import { minToHm, type AttendanceInput, type MakeupInput, type RosterItemDto, type SessionDetailDto } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { assertOpen, isClosed } from './payroll.ts';
import { addCharge } from './fees.ts';
import { countedSessions, countedStatuses, isDirect, pausesOf, statsOf, studiesOn } from './enrollments.ts';
import { assertTeacherOwns, getSessionDto, loadSession } from './schedule.ts';
import { teacherFilter } from './scope.ts';

interface RosterEntry {
  studentId: string;
  enrollmentId: string;
  makeupOf: string | null;
}

/** Danh sách học sinh của buổi: đã điểm danh + đang học ngày đó (BR-15) + được xếp học bù vào buổi (BR-14). */
function rosterOf(ctx: AppContext, s: Row): Map<string, RosterEntry> {
  const out = new Map<string, RosterEntry>();
  for (const a of ctx.db.all<Row>('SELECT * FROM attendance WHERE session_id = ?', s.id)) out.set(a.student_id, { studentId: a.student_id, enrollmentId: a.enrollment_id, makeupOf: a.makeup_of });
  if (s.kind !== 'makeup')
    for (const e of ctx.db.all<Row>('SELECT * FROM enrollments WHERE class_id = ? ORDER BY created_at', s.class_id)) {
      if (out.has(e.student_id) || !studiesOn(e, pausesOf(ctx, e.id), s.day)) continue;
      // BR-39: học thử đã dùng hết số buổi học thử thì không còn trong danh sách
      if (e.trial && countedSessions(ctx, e.id) >= e.sessions) continue;
      out.set(e.student_id, { studentId: e.student_id, enrollmentId: e.id, makeupOf: null });
    }
  for (const m of ctx.db.all<Row>('SELECT * FROM makeup_slots WHERE session_id = ?', s.id))
    if (!out.has(m.student_id)) out.set(m.student_id, { studentId: m.student_id, enrollmentId: m.enrollment_id, makeupOf: m.attendance_id });
  return out;
}

export function sessionDetail(ctx: AppContext, actor: Actor, id: string): SessionDetailDto {
  requirePerm(actor, 'class.view');
  const s = loadSession(ctx, actor, id);
  const tf = teacherFilter(actor);
  if (tf && s.teacher_id !== tf) assertTeacherOwns(actor, s);
  const roster: RosterItemDto[] = [];
  for (const r of rosterOf(ctx, s).values()) {
    const st = ctx.db.get<Row>('SELECT code, name FROM students WHERE id = ?', r.studentId)!;
    const a = ctx.db.get<Row>('SELECT * FROM attendance WHERE session_id = ? AND student_id = ?', s.id, r.studentId);
    const e = ctx.db.get<Row>('SELECT * FROM enrollments WHERE id = ?', r.enrollmentId)!;
    let makeupInfo: string | null = null;
    if (r.makeupOf) {
      const o = ctx.db.get<Row>('SELECT s.day, s.start_min, c.code FROM attendance a JOIN class_sessions s ON s.id = a.session_id JOIN classes c ON c.id = s.class_id WHERE a.id = ?', r.makeupOf);
      if (o) makeupInfo = `${o.code} ${o.day} ${minToHm(o.start_min)}`;
    }
    roster.push({
      studentId: r.studentId,
      studentCode: st.code,
      studentName: st.name,
      enrollmentId: r.enrollmentId,
      status: a?.status ?? null,
      note: a?.note ?? '',
      attendanceId: a?.id ?? null,
      makeupOf: r.makeupOf,
      makeupInfo,
      remaining: statsOf(ctx, e).remaining,
    });
  }
  roster.sort((a, b) => Number(!!a.makeupOf) - Number(!!b.makeupOf) || a.studentName.localeCompare(b.studentName, 'vi'));
  const canMark = actor.role === 'teacher' ? s.teacher_id === actor.staffId : ['owner', 'manager', 'academic'].includes(actor.role);
  return { ...getSessionDto(ctx, id), roster, canMark, locked: isClosed(ctx, s.day) };
}

/** Tiền dạy một buổi (BR-27): đơn giá lớp, trống thì của giáo viên; theo giờ thì nhân số giờ. */
function teacherPay(ctx: AppContext, s: Row): number {
  if (!s.teacher_id) return 0;
  // BR-35: phụ huynh trả thẳng gia sư, trung tâm không trả tiền dạy
  if (isDirect(ctx, s.class_id)) return 0;
  const t = ctx.db.get<Row>('SELECT pay_kind, pay_rate FROM staff WHERE id = ?', s.teacher_id);
  const c = ctx.db.get<Row>('SELECT teacher_rate FROM classes WHERE id = ?', s.class_id)!;
  const rate = (c.teacher_rate as number | null) ?? (t?.pay_rate as number) ?? 0;
  return t?.pay_kind === 'hour' ? Math.round((rate * (s.end_min - s.start_min)) / 60) : rate;
}

/** BR-16: gói buổi dùng vượt → mỗi buổi vượt một khoản phải thu (liên kết dòng điểm danh); không còn vượt thì hủy khoản. */
function reconcileOverage(ctx: AppContext, actor: Actor, enrollmentId: string): void {
  const e = ctx.db.get<Row>('SELECT * FROM enrollments WHERE id = ?', enrollmentId)!;
  if (e.fee_mode !== 'session' || e.trial || isDirect(ctx, e.class_id)) return;
  const st = countedStatuses(ctx);
  const counted = ctx.db
    .all<Row>(
      `SELECT a.id FROM attendance a JOIN class_sessions s ON s.id = a.session_id WHERE a.enrollment_id = ? AND a.status IN (${st.map(() => '?').join(',')}) ORDER BY s.day, s.start_min, a.marked_at`,
      enrollmentId,
      ...st,
    )
    .map((r) => r.id as string);
  const over = new Set(counted.slice(e.free_sessions + e.sessions));
  const existing = ctx.db.all<Row>("SELECT id, ref_id FROM fee_charges WHERE enrollment_id = ? AND ref_type = 'attendance' AND status = 'open'", enrollmentId);
  for (const c of existing)
    if (!over.has(c.ref_id)) ctx.db.run("UPDATE fee_charges SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?", actor.userId, ctx.now(), 'Điểm danh sửa: không còn vượt gói', c.id);
  const has = new Set(existing.map((c) => c.ref_id as string));
  for (const aid of over)
    if (!has.has(aid))
      addCharge(ctx, actor, {
        studentId: e.student_id,
        enrollmentId,
        kind: 'session',
        sessions: 1,
        amount: e.unit_price,
        discount: 0,
        discountReason: '',
        note: 'Học vượt gói buổi',
        day: shopDay(ctx),
        refType: 'attendance',
        refId: aid,
      });
}

/** BR-12: điểm danh (lần sau cập nhật, không thêm dòng); buổi chuyển đã dạy, chốt tiền dạy. */
export function markAttendance(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof AttendanceInput>): SessionDetailDto {
  requirePerm(actor, 'attendance.mark');
  ctx.db.tx(() => {
    const s = loadSession(ctx, actor, id);
    assertTeacherOwns(actor, s);
    if (s.status === 'cancelled') throw conflict('SESSION_CANCELLED', 'Buổi học đã hủy');
    if (s.day > shopDay(ctx)) throw conflict('FUTURE_SESSION', 'Chưa đến ngày học, chưa điểm danh được');
    assertOpen(ctx, s.day);
    const roster = rosterOf(ctx, s);
    const now = ctx.now();
    const touched = new Set<string>();
    for (const it of i.items) {
      const r = roster.get(it.studentId);
      if (!r) throw badRequest('Học sinh không thuộc buổi học này');
      const cur = ctx.db.get<Row>('SELECT * FROM attendance WHERE session_id = ? AND student_id = ?', id, it.studentId);
      if (cur) {
        if (cur.status === it.status && cur.note === it.note) continue;
        // Buổi vắng đã được bù thì không đổi thành có mặt
        if (cur.status === 'excused' && it.status !== 'excused' && ctx.db.get('SELECT 1 FROM attendance WHERE makeup_of = ?', cur.id))
          throw conflict('MADE_UP', 'Buổi vắng này đã được học bù');
        if (cur.status === 'excused' && it.status !== 'excused') ctx.db.run('DELETE FROM makeup_slots WHERE attendance_id = ?', cur.id);
        ctx.db.run('UPDATE attendance SET status=?, note=?, marked_by=?, marked_at=? WHERE id=?', it.status, it.note, actor.userId, now, cur.id);
        ctx.audit(actor, 'attendance.update', 'attendance', cur.id, { before: cur.status, after: it.status });
      } else {
        ctx.db.run(
          'INSERT INTO attendance(id, session_id, enrollment_id, student_id, status, note, makeup_of, marked_by, marked_at) VALUES (?,?,?,?,?,?,?,?,?)',
          uuidv7(),
          id,
          r.enrollmentId,
          it.studentId,
          it.status,
          it.note,
          r.makeupOf,
          actor.userId,
          now,
        );
        if (r.makeupOf) ctx.db.run('DELETE FROM makeup_slots WHERE attendance_id = ?', r.makeupOf);
      }
      touched.add(r.enrollmentId);
    }
    if (s.status !== 'done') {
      ctx.db.run("UPDATE class_sessions SET status='done', teacher_pay=?, done_by=?, done_at=?, updated_at=? WHERE id=?", teacherPay(ctx, s), actor.userId, now, now, id);
      ctx.audit(actor, 'session.done', 'session', id, null);
    }
    ctx.db.run('UPDATE class_sessions SET content=?, homework=?, updated_at=? WHERE id=?', i.content, i.homework, now, id);
    for (const eid of touched) reconcileOverage(ctx, actor, eid);
  });
  ctx.notify('schedule', 'students', 'fees');
  return sessionDetail(ctx, actor, id);
}

/** Buổi vắng có phép chưa bù, cùng khóa với buổi đích (để xếp học bù). */
export function makeupCandidates(ctx: AppContext, actor: Actor, sessionId: string): { attendanceId: string; studentId: string; studentName: string; studentCode: string; from: string }[] {
  requirePerm(actor, 'class.manage');
  const s = loadSession(ctx, actor, sessionId);
  return ctx.db
    .all<Row>(
      `SELECT a.id, a.student_id, st.name, st.code, x.day, x.start_min, c.code AS class_code FROM attendance a
       JOIN class_sessions x ON x.id = a.session_id JOIN classes c ON c.id = x.class_id JOIN students st ON st.id = a.student_id
       WHERE a.status = 'excused' AND c.course_id = ? AND a.session_id <> ?
       AND NOT EXISTS (SELECT 1 FROM attendance b WHERE b.makeup_of = a.id) AND NOT EXISTS (SELECT 1 FROM makeup_slots m WHERE m.attendance_id = a.id)
       AND NOT EXISTS (SELECT 1 FROM attendance b WHERE b.session_id = ? AND b.student_id = a.student_id)
       ORDER BY x.day DESC LIMIT 200`,
      s.course_id,
      sessionId,
      sessionId,
    )
    .map((r) => ({ attendanceId: r.id, studentId: r.student_id, studentName: r.name, studentCode: r.code, from: `${r.class_code} ${r.day} ${minToHm(r.start_min)}` }));
}

/** BR-14: xếp học bù một buổi vắng có phép vào buổi khác cùng khóa, mỗi buổi vắng bù một lần. */
export function addMakeup(ctx: AppContext, actor: Actor, sessionId: string, i: z.infer<typeof MakeupInput>): SessionDetailDto {
  requirePerm(actor, 'class.manage');
  ctx.db.tx(() => {
    const s = loadSession(ctx, actor, sessionId);
    if (s.status === 'cancelled') throw conflict('SESSION_CANCELLED', 'Buổi học đã hủy');
    const a = ctx.db.get<Row>(
      'SELECT a.*, c.course_id FROM attendance a JOIN class_sessions x ON x.id = a.session_id JOIN classes c ON c.id = x.class_id WHERE a.id = ?',
      i.attendanceId,
    );
    if (!a) throw notFound('Buổi vắng');
    if (a.status !== 'excused') throw conflict('NOT_EXCUSED', 'Chỉ buổi vắng có phép mới được học bù');
    if (a.session_id === sessionId) throw badRequest('Chọn buổi khác buổi đã vắng');
    if (a.course_id !== s.course_id) throw conflict('OTHER_COURSE', 'Buổi học bù phải cùng môn học');
    if (ctx.db.get('SELECT 1 FROM attendance WHERE makeup_of = ?', a.id) || ctx.db.get('SELECT 1 FROM makeup_slots WHERE attendance_id = ?', a.id))
      throw conflict('ALREADY_MADE_UP', 'Buổi vắng này đã được xếp học bù');
    if (rosterOf(ctx, s).has(a.student_id)) throw conflict('ALREADY_IN_SESSION', 'Học sinh đã có trong buổi này');
    const mid = uuidv7();
    ctx.db.run('INSERT INTO makeup_slots(id, attendance_id, session_id, enrollment_id, student_id, created_by, created_at) VALUES (?,?,?,?,?,?,?)', mid, a.id, sessionId, a.enrollment_id, a.student_id, actor.userId, ctx.now());
    ctx.audit(actor, 'makeup.add', 'makeup', mid, { attendanceId: a.id, sessionId });
  });
  ctx.notify('schedule', 'students');
  return sessionDetail(ctx, actor, sessionId);
}

export function removeMakeup(ctx: AppContext, actor: Actor, sessionId: string, attendanceId: string): SessionDetailDto {
  requirePerm(actor, 'class.manage');
  ctx.db.tx(() => {
    loadSession(ctx, actor, sessionId);
    const r = ctx.db.run('DELETE FROM makeup_slots WHERE session_id = ? AND attendance_id = ?', sessionId, attendanceId);
    if (!r.changes) throw notFound('Lịch học bù');
    ctx.audit(actor, 'makeup.remove', 'makeup', attendanceId, { sessionId });
  });
  ctx.notify('schedule', 'students');
  return sessionDetail(ctx, actor, sessionId);
}
