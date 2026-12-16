// SPDX-License-Identifier: GPL-3.0-or-later
// Lớp & lịch học (docs/02-dac-ta.md mục 3): sinh lịch, chống trùng phòng / giáo viên (BR-01..06).
import type { z } from 'zod';
import {
  hmToMin,
  minToHm,
  overlaps,
  planDates,
  addDays,
  type ClassCancelInput,
  type ClassDto,
  type ClassInput,
  type GenerateInput,
  type PatternItem,
  type SessionAddInput,
  type SessionCancelInput,
  type SessionDto,
  type SessionEditInput,
} from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { assertOpen } from './payroll.ts';
import { getPolicy } from './policy.ts';
import { assertBranch, teacherFilter } from './scope.ts';
import { withdrawEnrollment } from './enrollments.ts';
import { syncReferral } from './referrals.ts';

// ---------- lớp
const CLASS_SQL = `SELECT c.*, co.name AS course_name, b.name AS branch_name, r.name AS room_name, s.name AS teacher_name,
  (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id AND e.status IN ('active','reserved')) AS enrolled,
  (SELECT COUNT(*) FROM class_sessions x WHERE x.class_id = c.id AND x.status = 'done') AS sessions_done,
  (SELECT COUNT(*) FROM class_sessions x WHERE x.class_id = c.id AND x.status <> 'cancelled') AS sessions_planned,
  (SELECT GROUP_CONCAT(st.name, '|') FROM enrollments e JOIN students st ON st.id = e.student_id WHERE e.class_id = c.id AND e.status IN ('active','reserved')) AS student_names
  FROM classes c JOIN courses co ON co.id = c.course_id JOIN branches b ON b.id = c.branch_id
  LEFT JOIN rooms r ON r.id = c.room_id LEFT JOIN staff s ON s.id = c.teacher_id`;

export function classDto(r: Row): ClassDto {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    courseId: r.course_id,
    courseName: r.course_name,
    branchId: r.branch_id,
    branchName: r.branch_name,
    roomId: r.room_id,
    roomName: r.room_name ?? null,
    teacherId: r.teacher_id,
    teacherName: r.teacher_name ?? null,
    capacity: r.capacity,
    startDay: r.start_day,
    totalSessions: r.total_sessions,
    sessionMinutes: r.session_minutes,
    feeMode: r.fee_mode,
    fee: r.fee,
    teacherRate: r.teacher_rate ?? null,
    pattern: JSON.parse(r.pattern_json) as PatternItem[],
    status: r.status,
    note: r.note,
    enrolled: r.enrolled,
    sessionsDone: r.sessions_done,
    sessionsPlanned: r.sessions_planned,
    cancelReason: r.cancel_reason ?? null,
    kind: r.kind,
    grade: r.grade,
    address: r.address,
    payFlow: r.pay_flow,
    referralPercent: r.referral_percent,
    studentNames: r.student_names ? String(r.student_names).split('|') : [],
  };
}

export function loadClass(ctx: AppContext, actor: Actor, id: string): Row {
  const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', id);
  if (!c) throw notFound('Lớp');
  assertBranch(actor, c.branch_id);
  return c;
}

export function getClassDto(ctx: AppContext, id: string): ClassDto {
  return classDto(ctx.db.get<Row>(`${CLASS_SQL} WHERE c.id = ?`, id)!);
}

export function listClasses(ctx: AppContext, actor: Actor, q: { status?: string; courseId?: string; kind?: string }): ClassDto[] {
  requirePerm(actor, 'class.view');
  const teacher = teacherFilter(actor);
  return ctx.db
    .all<Row>(
      `${CLASS_SQL} WHERE (? IS NULL OR c.branch_id = ?) AND (? IS NULL OR c.status = ?) AND (? IS NULL OR c.course_id = ?)
       AND (? IS NULL OR c.teacher_id = ? OR EXISTS (SELECT 1 FROM class_sessions x WHERE x.class_id = c.id AND x.teacher_id = ?))
       AND (? IS NULL OR c.kind = ?)
       ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'planned' THEN 1 WHEN 'finished' THEN 2 ELSE 3 END, c.start_day DESC, c.code`,
      actor.branchId,
      actor.branchId,
      q.status || null,
      q.status || null,
      q.courseId || null,
      q.courseId || null,
      teacher,
      teacher,
      teacher,
      q.kind || null,
      q.kind || null,
    )
    .map(classDto);
}

function checkRefs(ctx: AppContext, actor: Actor, i: z.infer<typeof ClassInput>): void {
  assertBranch(actor, i.branchId);
  if (!ctx.db.get('SELECT 1 FROM courses WHERE id = ?', i.courseId)) throw notFound('Môn học');
  if (!ctx.db.get('SELECT 1 FROM branches WHERE id = ?', i.branchId)) throw notFound('Chi nhánh');
  if (i.roomId) {
    const r = ctx.db.get<Row>('SELECT branch_id FROM rooms WHERE id = ?', i.roomId);
    if (!r) throw notFound('Phòng');
    if (r.branch_id !== i.branchId) throw badRequest('Phòng không thuộc chi nhánh của lớp');
  }
  if (i.teacherId && !ctx.db.get('SELECT 1 FROM staff WHERE id = ? AND is_teacher = 1', i.teacherId)) throw notFound('Giáo viên');
}

/** BR-34/35: lớp gia sư 1-1 có đúng 1 học sinh, phải có địa chỉ dạy; lớp nhóm luôn thu qua trung tâm, không có phí giới thiệu. */
function normalizeKind(i: z.infer<typeof ClassInput>): z.infer<typeof ClassInput> {
  if (i.kind === 'private') {
    if (!i.address.trim()) throw badRequest('Nhập địa chỉ dạy của lớp gia sư');
    return { ...i, capacity: 1 };
  }
  return { ...i, payFlow: 'center', referralPercent: 0 };
}

export function saveClass(ctx: AppContext, actor: Actor, id: string | null, input: z.infer<typeof ClassInput>): ClassDto {
  requirePerm(actor, 'class.manage');
  const i = normalizeKind(input);
  checkRefs(ctx, actor, i);
  const now = ctx.now();
  const cid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (ctx.db.get('SELECT 1 FROM classes WHERE code = ? AND id <> ?', i.code, cid)) throw conflict('CODE_TAKEN', 'Mã lớp đã có');
    if (id) {
      const cur = loadClass(ctx, actor, id);
      if (cur.status === 'cancelled') throw conflict('CLASS_CANCELLED', 'Lớp đã hủy');
      ctx.db.run(
        `UPDATE classes SET code=?, name=?, course_id=?, branch_id=?, room_id=?, teacher_id=?, capacity=?, start_day=?, total_sessions=?, session_minutes=?,
         fee_mode=?, fee=?, teacher_rate=?, pattern_json=?, status=?, note=?, kind=?, grade=?, address=?, pay_flow=?, referral_percent=?, updated_at=? WHERE id=?`,
        i.code,
        i.name,
        i.courseId,
        i.branchId,
        i.roomId,
        i.teacherId,
        i.capacity,
        i.startDay,
        i.totalSessions,
        i.sessionMinutes,
        i.feeMode,
        i.fee,
        i.teacherRate,
        JSON.stringify(i.pattern),
        i.status,
        i.note,
        i.kind,
        i.grade,
        i.address,
        i.payFlow,
        i.referralPercent,
        now,
        id,
      );
      if (cur.kind !== i.kind && ctx.db.get("SELECT 1 FROM enrollments WHERE class_id = ? AND status IN ('active','reserved')", id) && i.kind === 'private') {
        const n = ctx.db.get<Row>("SELECT COUNT(*) AS n FROM enrollments WHERE class_id = ? AND status IN ('active','reserved')", id)!.n as number;
        if (n > 1) throw conflict('CLASS_FULL', 'Lớp gia sư 1-1 chỉ có một học sinh');
      }
      // Đổi phòng / giáo viên của lớp: áp cho các buổi chưa dạy từ hôm nay, vẫn chặn trùng (BR-01/02)
      if (cur.room_id !== i.roomId || cur.teacher_id !== i.teacherId) {
        const today = shopDay(ctx);
        for (const s of ctx.db.all<Row>("SELECT * FROM class_sessions WHERE class_id = ? AND status = 'scheduled' AND day >= ?", id, today)) {
          const roomId = cur.room_id !== i.roomId && s.room_id === cur.room_id ? i.roomId : s.room_id;
          const teacherId = cur.teacher_id !== i.teacherId && s.teacher_id === cur.teacher_id ? i.teacherId : s.teacher_id;
          assertNoConflict(ctx, { day: s.day, startMin: s.start_min, endMin: s.end_min, roomId, teacherId }, [s.id]);
          ctx.db.run('UPDATE class_sessions SET room_id = ?, teacher_id = ?, updated_at = ? WHERE id = ?', roomId, teacherId, now, s.id);
        }
      }
      // Kết thúc lớp: học sinh đang học chuyển hoàn thành
      if (i.status === 'finished' && cur.status !== 'finished')
        ctx.db.run("UPDATE enrollments SET status = 'completed', end_day = COALESCE(end_day, ?), updated_at = ? WHERE class_id = ? AND status = 'active'", shopDay(ctx), now, id);
      ctx.audit(actor, 'class.update', 'class', id, { before: cur, after: i });
      syncReferral(ctx, actor, id, cur.teacher_id !== i.teacherId ? 'Đổi gia sư' : null);
    } else {
      ctx.db.run(
        `INSERT INTO classes(id, code, name, course_id, branch_id, room_id, teacher_id, capacity, start_day, total_sessions, session_minutes, fee_mode, fee,
         teacher_rate, pattern_json, status, note, kind, grade, address, pay_flow, referral_percent, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        cid,
        i.code,
        i.name,
        i.courseId,
        i.branchId,
        i.roomId,
        i.teacherId,
        i.capacity,
        i.startDay,
        i.totalSessions,
        i.sessionMinutes,
        i.feeMode,
        i.fee,
        i.teacherRate,
        JSON.stringify(i.pattern),
        i.status,
        i.note,
        i.kind,
        i.grade,
        i.address,
        i.payFlow,
        i.referralPercent,
        actor.userId,
        now,
        now,
      );
      ctx.audit(actor, 'class.create', 'class', cid, i);
    }
  });
  ctx.notify('schedule', 'referrals');
  return getClassDto(ctx, cid);
}

// ---------- chống trùng (BR-01/02)
export interface Slot {
  day: string;
  startMin: number;
  endMin: number;
  roomId: string | null;
  teacherId: string | null;
}
export interface ConflictInfo {
  kind: 'room' | 'teacher';
  sessionId: string;
  classCode: string;
  day: string;
  time: string;
}

export function findConflicts(ctx: AppContext, slot: Slot, excludeIds: string[] = []): ConflictInfo[] {
  if (!slot.roomId && !slot.teacherId) return [];
  const rows = ctx.db.all<Row>(
    `SELECT s.id, s.day, s.start_min, s.end_min, s.room_id, s.teacher_id, c.code FROM class_sessions s JOIN classes c ON c.id = s.class_id
     WHERE s.day = ? AND s.status <> 'cancelled' AND (s.room_id = ? OR s.teacher_id = ?)`,
    slot.day,
    slot.roomId,
    slot.teacherId,
  );
  const out: ConflictInfo[] = [];
  for (const r of rows) {
    if (excludeIds.includes(r.id) || !overlaps(slot.startMin, slot.endMin, r.start_min, r.end_min)) continue;
    const time = `${minToHm(r.start_min)}–${minToHm(r.end_min)}`;
    if (slot.roomId && r.room_id === slot.roomId) out.push({ kind: 'room', sessionId: r.id, classCode: r.code, day: r.day, time });
    if (slot.teacherId && r.teacher_id === slot.teacherId) out.push({ kind: 'teacher', sessionId: r.id, classCode: r.code, day: r.day, time });
  }
  return out;
}

export function assertNoConflict(ctx: AppContext, slot: Slot, excludeIds: string[] = []): void {
  const c = findConflicts(ctx, slot, excludeIds);
  const room = c.find((x) => x.kind === 'room');
  if (room) throw conflict('ROOM_CONFLICT', `Phòng đã có lớp ${room.classCode} ngày ${room.day} lúc ${room.time}`, c);
  const t = c.find((x) => x.kind === 'teacher');
  if (t) throw conflict('TEACHER_CONFLICT', `Giáo viên đã dạy lớp ${t.classCode} ngày ${t.day} lúc ${t.time}`, c);
}

/** Đánh số lại buổi (1, 2, 3…) theo ngày giờ, bỏ buổi hủy và buổi học bù riêng. */
function renumber(ctx: AppContext, classId: string): void {
  let n = 0;
  for (const s of ctx.db.all<Row>("SELECT id, status, kind FROM class_sessions WHERE class_id = ? ORDER BY day, start_min, created_at", classId)) {
    const seq = s.status === 'cancelled' || s.kind === 'makeup' ? 0 : ++n;
    ctx.db.run('UPDATE class_sessions SET seq = ? WHERE id = ?', seq, s.id);
  }
}

function insertSession(ctx: AppContext, classId: string, slot: Slot, kind: 'regular' | 'extra' | 'makeup'): string {
  const id = uuidv7();
  const now = ctx.now();
  ctx.db.run(
    'INSERT INTO class_sessions(id, class_id, day, start_min, end_min, room_id, teacher_id, kind, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    id,
    classId,
    slot.day,
    slot.startMin,
    slot.endMin,
    slot.roomId,
    slot.teacherId,
    kind,
    'scheduled',
    now,
    now,
  );
  return id;
}

/**
 * BR-03: sinh buổi theo mẫu tuần cho đủ số buổi của lớp. replace = bỏ các buổi chưa dạy, chưa có học bù rồi sinh lại
 * từ sau buổi đã dạy cuối. Một buổi trùng thì không sinh buổi nào.
 */
export function generateSessions(ctx: AppContext, actor: Actor, classId: string, i: z.infer<typeof GenerateInput>): ClassDto {
  requirePerm(actor, 'class.manage');
  ctx.db.tx(() => {
    const c = loadClass(ctx, actor, classId);
    if (c.status === 'cancelled') throw conflict('CLASS_CANCELLED', 'Lớp đã hủy');
    const pattern = JSON.parse(c.pattern_json) as PatternItem[];
    if (!pattern.length) throw badRequest('Lớp chưa có lịch tuần');
    if (i.replace)
      ctx.db.run(
        `DELETE FROM class_sessions WHERE class_id = ? AND status = 'scheduled' AND kind <> 'makeup'
         AND NOT EXISTS (SELECT 1 FROM makeup_slots m WHERE m.session_id = class_sessions.id)
         AND NOT EXISTS (SELECT 1 FROM session_changes h WHERE h.session_id = class_sessions.id)`,
        classId,
      );
    const kept = ctx.db.get<Row>("SELECT COUNT(*) AS n, MAX(day) AS last FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup'", classId)!;
    const need = c.total_sessions - (kept.n as number);
    if (need <= 0) return;
    const from = kept.last ? addDays(kept.last as string, 1) : c.start_day;
    const plan = planDates(from, pattern, need, c.session_minutes, getPolicy(ctx).holidays);
    const clashes = plan.flatMap((p) => findConflicts(ctx, { ...p, roomId: c.room_id, teacherId: c.teacher_id }));
    if (clashes.length) {
      const f = clashes[0]!;
      throw conflict(f.kind === 'room' ? 'ROOM_CONFLICT' : 'TEACHER_CONFLICT', `Trùng lịch với lớp ${f.classCode} ngày ${f.day} lúc ${f.time} (${clashes.length} buổi trùng)`, clashes);
    }
    for (const p of plan) insertSession(ctx, classId, { ...p, roomId: c.room_id, teacherId: c.teacher_id }, 'regular');
    renumber(ctx, classId);
    ctx.audit(actor, 'class.generate', 'class', classId, { count: plan.length, replace: i.replace });
  });
  ctx.notify('schedule');
  return getClassDto(ctx, classId);
}

// ---------- buổi học
const SESSION_SQL = `SELECT s.*, c.code AS class_code, c.name AS class_name, c.course_id, c.branch_id, r.name AS room_name, t.name AS teacher_name,
  (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status IN ('present','late')) AS present,
  (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id) AS marked
  FROM class_sessions s JOIN classes c ON c.id = s.class_id LEFT JOIN rooms r ON r.id = s.room_id LEFT JOIN staff t ON t.id = s.teacher_id`;

export function sessionDto(r: Row): SessionDto {
  return {
    id: r.id,
    classId: r.class_id,
    classCode: r.class_code,
    className: r.class_name,
    courseId: r.course_id,
    branchId: r.branch_id,
    seq: r.seq,
    day: r.day,
    startMin: r.start_min,
    endMin: r.end_min,
    roomId: r.room_id,
    roomName: r.room_name ?? null,
    teacherId: r.teacher_id,
    teacherName: r.teacher_name ?? null,
    kind: r.kind,
    status: r.status,
    content: r.content,
    homework: r.homework,
    teacherPay: r.teacher_pay,
    cancelReason: r.cancel_reason ?? null,
    present: r.present,
    marked: r.marked,
  };
}

export function loadSession(ctx: AppContext, actor: Actor, id: string): Row {
  const s = ctx.db.get<Row>('SELECT s.*, c.branch_id, c.course_id FROM class_sessions s JOIN classes c ON c.id = s.class_id WHERE s.id = ?', id);
  if (!s) throw notFound('Buổi học');
  assertBranch(actor, s.branch_id);
  return s;
}

export const getSessionDto = (ctx: AppContext, id: string): SessionDto => sessionDto(ctx.db.get<Row>(`${SESSION_SQL} WHERE s.id = ?`, id)!);

export function listSessions(
  ctx: AppContext,
  actor: Actor,
  q: { from: string; to: string; classId?: string; teacherId?: string; roomId?: string; includeCancelled?: boolean },
): SessionDto[] {
  requirePerm(actor, 'class.view');
  const teacher = teacherFilter(actor) ?? q.teacherId ?? null;
  return ctx.db
    .all<Row>(
      `${SESSION_SQL} WHERE s.day >= ? AND s.day <= ? AND (? IS NULL OR c.branch_id = ?) AND (? IS NULL OR s.class_id = ?)
       AND (? IS NULL OR s.teacher_id = ?) AND (? IS NULL OR s.room_id = ?) AND (? = 1 OR s.status <> 'cancelled')
       ORDER BY s.day, s.start_min, c.code LIMIT 3000`,
      q.from,
      q.to,
      actor.branchId,
      actor.branchId,
      q.classId || null,
      q.classId || null,
      teacher,
      teacher,
      q.roomId || null,
      q.roomId || null,
      q.includeCancelled ? 1 : 0,
    )
    .map(sessionDto);
}

/** BR-04: đổi lịch một buổi, kiểm trùng, lưu lịch sử. */
export function editSession(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof SessionEditInput>): SessionDto {
  requirePerm(actor, 'class.manage');
  ctx.db.tx(() => {
    const s = loadSession(ctx, actor, id);
    if (s.status !== 'scheduled') throw conflict('SESSION_LOCKED', 'Chỉ đổi lịch được buổi chưa dạy');
    assertOpen(ctx, s.day);
    assertOpen(ctx, i.day);
    if (i.roomId) {
      const r = ctx.db.get<Row>('SELECT branch_id FROM rooms WHERE id = ?', i.roomId);
      if (!r) throw notFound('Phòng');
      if (r.branch_id !== s.branch_id) throw badRequest('Phòng không thuộc chi nhánh của lớp');
    }
    if (i.teacherId && !ctx.db.get('SELECT 1 FROM staff WHERE id = ? AND is_teacher = 1', i.teacherId)) throw notFound('Giáo viên');
    const slot = { day: i.day, startMin: hmToMin(i.start), endMin: hmToMin(i.start) + i.minutes, roomId: i.roomId, teacherId: i.teacherId };
    if (slot.endMin > 24 * 60) throw badRequest('Giờ kết thúc vượt quá nửa đêm');
    assertNoConflict(ctx, slot, [id]);
    const before = { day: s.day, startMin: s.start_min, endMin: s.end_min, roomId: s.room_id, teacherId: s.teacher_id };
    ctx.db.run(
      'UPDATE class_sessions SET day=?, start_min=?, end_min=?, room_id=?, teacher_id=?, updated_at=? WHERE id=?',
      slot.day,
      slot.startMin,
      slot.endMin,
      slot.roomId,
      slot.teacherId,
      ctx.now(),
      id,
    );
    ctx.db.run(
      'INSERT INTO session_changes(id, session_id, before_json, after_json, reason, user_id, created_at) VALUES (?,?,?,?,?,?,?)',
      uuidv7(),
      id,
      JSON.stringify(before),
      JSON.stringify(slot),
      i.reason,
      actor.userId,
      ctx.now(),
    );
    renumber(ctx, s.class_id);
    ctx.audit(actor, 'session.reschedule', 'session', id, { before, after: slot, reason: i.reason });
  });
  ctx.notify('schedule');
  return getSessionDto(ctx, id);
}

/** BR-05: hủy buổi; tùy chọn thêm một buổi bù cuối khóa theo mẫu tuần. */
export function cancelSession(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof SessionCancelInput>): { cancelled: SessionDto; replacement: SessionDto | null } {
  requirePerm(actor, 'class.manage');
  let rep: string | null = null;
  ctx.db.tx(() => {
    const s = loadSession(ctx, actor, id);
    if (s.status !== 'scheduled') throw conflict('SESSION_LOCKED', 'Chỉ hủy được buổi chưa dạy');
    assertOpen(ctx, s.day);
    const now = ctx.now();
    ctx.db.run("UPDATE class_sessions SET status='cancelled', cancel_reason=?, cancelled_by=?, cancelled_at=?, updated_at=? WHERE id=?", i.reason, actor.userId, now, now, id);
    // Học sinh đã xếp học bù vào buổi này được xếp lại buổi khác
    ctx.db.run('DELETE FROM makeup_slots WHERE session_id = ?', id);
    if (i.addReplacement && s.kind !== 'makeup') {
      const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', s.class_id)!;
      const last = ctx.db.get<Row>("SELECT MAX(day) AS d FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup'", s.class_id)!.d as string | null;
      const pattern = JSON.parse(c.pattern_json) as PatternItem[];
      const plan = pattern.length
        ? planDates(addDays(last ?? s.day, 1), pattern, 1, s.end_min - s.start_min, getPolicy(ctx).holidays)
        : [{ day: addDays(last ?? s.day, 7), startMin: s.start_min, endMin: s.end_min }];
      const slot = { ...plan[0]!, roomId: s.room_id, teacherId: s.teacher_id };
      assertNoConflict(ctx, slot);
      rep = insertSession(ctx, s.class_id, slot, 'extra');
    }
    renumber(ctx, s.class_id);
    ctx.audit(actor, 'session.cancel', 'session', id, { reason: i.reason, replacement: rep });
  });
  ctx.notify('schedule');
  return { cancelled: getSessionDto(ctx, id), replacement: rep ? getSessionDto(ctx, rep) : null };
}

/** Thêm buổi ngoài lịch: buổi thêm của lớp, hoặc buổi học bù riêng (chỉ học sinh được xếp bù). */
export function addSession(ctx: AppContext, actor: Actor, classId: string, i: z.infer<typeof SessionAddInput>): SessionDto {
  requirePerm(actor, 'class.manage');
  let sid = '';
  ctx.db.tx(() => {
    const c = loadClass(ctx, actor, classId);
    if (c.status === 'cancelled') throw conflict('CLASS_CANCELLED', 'Lớp đã hủy');
    const slot = { day: i.day, startMin: hmToMin(i.start), endMin: hmToMin(i.start) + i.minutes, roomId: i.roomId ?? c.room_id, teacherId: i.teacherId ?? c.teacher_id };
    if (slot.endMin > 24 * 60) throw badRequest('Giờ kết thúc vượt quá nửa đêm');
    assertNoConflict(ctx, slot);
    sid = insertSession(ctx, classId, slot, i.kind);
    renumber(ctx, classId);
    ctx.audit(actor, 'session.add', 'session', sid, { classId, ...i });
  });
  ctx.notify('schedule');
  return getSessionDto(ctx, sid);
}

/** BR-06: trung tâm hủy lớp → hủy buổi chưa dạy, học sinh thôi học với hoàn 100%. */
export function cancelClass(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ClassCancelInput>): ClassDto {
  requirePerm(actor, 'class.manage');
  requirePerm(actor, 'enroll.withdraw');
  ctx.db.tx(() => {
    const c = loadClass(ctx, actor, id);
    if (c.status === 'cancelled') throw conflict('CLASS_CANCELLED', 'Lớp đã hủy');
    const now = ctx.now();
    const today = shopDay(ctx);
    for (const e of ctx.db.all<Row>("SELECT * FROM enrollments WHERE class_id = ? AND status IN ('active','reserved')", id))
      withdrawEnrollment(ctx, actor, e, today, `Lớp hủy: ${i.reason}`, 100);
    ctx.db.run(
      "UPDATE class_sessions SET status='cancelled', cancel_reason=?, cancelled_by=?, cancelled_at=?, updated_at=? WHERE class_id=? AND status='scheduled'",
      i.reason,
      actor.userId,
      now,
      now,
      id,
    );
    ctx.db.run("DELETE FROM makeup_slots WHERE session_id IN (SELECT id FROM class_sessions WHERE class_id = ? AND status = 'cancelled')", id);
    ctx.db.run("UPDATE classes SET status='cancelled', cancel_reason=?, updated_at=? WHERE id=?", i.reason, now, id);
    ctx.audit(actor, 'class.cancel', 'class', id, { reason: i.reason });
  });
  ctx.notify('schedule', 'fees', 'students');
  return getClassDto(ctx, id);
}

/** Giáo viên chỉ thao tác buổi của mình (BR-30). */
export function assertTeacherOwns(actor: Actor, s: Row): void {
  const t = actor.role === 'teacher' ? actor.staffId : null;
  if (actor.role === 'teacher' && (!t || s.teacher_id !== t)) throw forbidden('Giáo viên chỉ điểm danh buổi mình dạy');
}
