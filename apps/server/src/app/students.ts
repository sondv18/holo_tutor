// SPDX-License-Identifier: GPL-3.0-or-later
// Học sinh + phụ huynh, kiểm tra / kết quả (docs/02-dac-ta.md mục 4).
import type { z } from 'zod';
import { normalizeSearch, type StudentDetailDto, type StudentDto, type StudentInput, type TestInput } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { notFound } from '../core/errors.ts';
import { nextCode } from '../core/codes.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { assertBranch } from './scope.ts';
import { listEnrollments } from './enrollments.ts';
import { chargesOf, paymentsOf, totalsOf } from './fees.ts';

const searchText = (i: z.infer<typeof StudentInput>, code: string) => normalizeSearch([code, i.name, i.phone, i.parentName, i.parentPhone, i.email, i.school, i.grade, i.address].join(' '));

function studentDto(ctx: AppContext, r: Row): StudentDto {
  const active = ctx.db
    .all<Row>("SELECT c.code FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = ? AND e.status IN ('active','reserved') ORDER BY c.code", r.id)
    .map((x) => x.code as string);
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    birthDay: r.birth_day,
    phone: r.phone,
    email: r.email,
    school: r.school,
    parentName: r.parent_name,
    parentRelation: r.parent_relation,
    parentPhone: r.parent_phone,
    branchId: r.branch_id,
    source: r.source,
    level: r.level,
    grade: r.grade,
    address: r.address,
    status: r.status,
    note: r.note,
    balance: totalsOf(ctx, r.id).balance,
    activeClasses: active,
    createdAt: r.created_at,
  };
}

export function listStudents(ctx: AppContext, actor: Actor, q: { q?: string; status?: string; all?: boolean }): StudentDto[] {
  requirePerm(actor, 'student.view');
  const needle = normalizeSearch(q.q ?? '');
  const digits = (q.q ?? '').replace(/\D/g, '');
  return ctx.db
    .all<Row>(
      `SELECT * FROM students WHERE (? IS NULL OR branch_id = ? OR branch_id IS NULL) AND (? IS NULL OR status = ?)
       AND (? = '' OR search_text LIKE ? OR (? <> '' AND (phone LIKE ? OR parent_phone LIKE ?)))
       ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'lead' THEN 1 ELSE 2 END, name COLLATE NOCASE LIMIT ?`,
      actor.branchId,
      actor.branchId,
      q.status || null,
      q.status || null,
      needle,
      `%${needle}%`,
      digits,
      `%${digits}%`,
      `%${digits}%`,
      q.all ? 100000 : 500,
    )
    .map((r) => studentDto(ctx, r));
}

function load(ctx: AppContext, actor: Actor, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', id);
  if (!r) throw notFound('Học sinh');
  assertBranch(actor, r.branch_id);
  return r;
}

export function saveStudent(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof StudentInput>): StudentDto {
  requirePerm(actor, 'student.manage');
  const branchId = actor.branchId ?? i.branchId;
  assertBranch(actor, branchId);
  if (branchId && !ctx.db.get('SELECT 1 FROM branches WHERE id = ?', branchId)) throw notFound('Chi nhánh');
  const now = ctx.now();
  const sid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = load(ctx, actor, id);
      ctx.db.run(
        `UPDATE students SET name=?, birth_day=?, phone=?, email=?, school=?, parent_name=?, parent_relation=?, parent_phone=?, branch_id=?, source=?, level=?, grade=?, address=?, status=?, note=?,
         search_text=?, updated_at=? WHERE id=?`,
        i.name,
        i.birthDay,
        i.phone,
        i.email,
        i.school,
        i.parentName,
        i.parentRelation,
        i.parentPhone,
        branchId,
        i.source,
        i.level,
        i.grade,
        i.address,
        i.status,
        i.note,
        searchText(i, cur.code),
        now,
        id,
      );
      ctx.audit(actor, 'student.update', 'student', id, { before: cur, after: i });
    } else {
      const code = nextCode(ctx.db, 'students', 'HS', 5);
      ctx.db.run(
        `INSERT INTO students(id, code, name, birth_day, phone, email, school, parent_name, parent_relation, parent_phone, branch_id, source, level, grade, address, status, note, search_text,
         created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        sid,
        code,
        i.name,
        i.birthDay,
        i.phone,
        i.email,
        i.school,
        i.parentName,
        i.parentRelation,
        i.parentPhone,
        branchId,
        i.source,
        i.level,
        i.grade,
        i.address,
        i.status,
        i.note,
        searchText(i, code),
        actor.userId,
        now,
        now,
      );
      ctx.audit(actor, 'student.create', 'student', sid, i);
    }
  });
  ctx.notify('students');
  return studentDto(ctx, ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', sid)!);
}

export function studentDetail(ctx: AppContext, actor: Actor, id: string): StudentDetailDto {
  requirePerm(actor, 'student.view');
  const r = load(ctx, actor, id);
  const showFees = ['owner', 'manager', 'academic', 'cashier'].includes(actor.role);
  const totals = totalsOf(ctx, id);
  return {
    student: studentDto(ctx, r),
    enrollments: listEnrollments(ctx, { ...actor, branchId: null }, { studentId: id }),
    charges: showFees ? chargesOf(ctx, id) : [],
    payments: showFees ? paymentsOf(ctx, id) : [],
    tests: ctx.db
      .all<Row>(
        `SELECT t.*, c.code AS class_code, u.full_name AS user_name FROM student_tests t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN users u ON u.id = t.created_by
         WHERE t.student_id = ? AND t.deleted_at IS NULL ORDER BY t.day DESC, t.created_at DESC`,
        id,
      )
      .map((t) => ({
        id: t.id,
        day: t.day,
        kind: t.kind,
        className: t.class_code ?? null,
        score: t.score,
        maxScore: t.max_score,
        resultLevel: t.result_level,
        comment: t.comment,
        createdBy: t.user_name ?? null,
      })),
    attendance: ctx.db
      .all<Row>(
        `SELECT a.id, a.status, a.note, a.makeup_of, s.day, s.start_min, c.code,
           EXISTS (SELECT 1 FROM attendance b WHERE b.makeup_of = a.id) AS made_up
         FROM attendance a JOIN class_sessions s ON s.id = a.session_id JOIN classes c ON c.id = s.class_id WHERE a.student_id = ? ORDER BY s.day DESC, s.start_min DESC LIMIT 300`,
        id,
      )
      .map((a) => ({ id: a.id, day: a.day, startMin: a.start_min, classCode: a.code, status: a.status, note: a.note, makeupOf: a.makeup_of, madeUp: !!a.made_up })),
    totals: showFees ? totals : { charged: 0, paid: 0, refunded: 0, balance: 0 },
  };
}

export function addTest(ctx: AppContext, actor: Actor, studentId: string, i: z.infer<typeof TestInput>): StudentDetailDto {
  requirePerm(actor, 'student.manage');
  ctx.db.tx(() => {
    load(ctx, actor, studentId);
    const id = uuidv7();
    ctx.db.run(
      'INSERT INTO student_tests(id, student_id, class_id, day, kind, score, max_score, result_level, comment, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id,
      studentId,
      i.classId,
      i.day,
      i.kind,
      i.score ?? null,
      i.maxScore ?? null,
      i.resultLevel,
      i.comment,
      actor.userId,
      ctx.now(),
    );
    // Kiểm tra đầu vào có xếp trình độ thì cập nhật trình độ học sinh
    if (i.kind === 'placement' && i.resultLevel) ctx.db.run('UPDATE students SET level = ?, updated_at = ? WHERE id = ?', i.resultLevel, ctx.now(), studentId);
    ctx.audit(actor, 'test.add', 'student_test', id, i);
  });
  ctx.notify('students');
  return studentDetail(ctx, actor, studentId);
}

export function deleteTest(ctx: AppContext, actor: Actor, id: string): void {
  requirePerm(actor, 'student.manage');
  const t = ctx.db.get<Row>('SELECT * FROM student_tests WHERE id = ? AND deleted_at IS NULL', id);
  if (!t) throw notFound('Bài kiểm tra');
  load(ctx, actor, t.student_id);
  ctx.db.tx(() => {
    ctx.db.run('UPDATE student_tests SET deleted_at = ? WHERE id = ?', ctx.now(), id);
    ctx.audit(actor, 'test.delete', 'student_test', id, t);
  });
}
