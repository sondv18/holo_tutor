// SPDX-License-Identifier: GPL-3.0-or-later
// Phí giới thiệu gia sư (docs/02-dac-ta.md mục 14: BR-36, BR-37): trung tâm thu % học phí tháng đầu của gia sư nhận
// lớp gia sư 1-1. Thu bằng tiền mặt (vào sổ quỹ), chuyển khoản, hoặc trừ vào tiền công của gia sư.
import type { z } from 'zod';
import {
  firstMonthBase,
  firstMonthEnd,
  planDates,
  referralAmount,
  type PatternItem,
  type ReferralCreateInput,
  type ReferralDto,
  type ReferralPayInput,
  type VoidInput,
} from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { getPolicy } from './policy.ts';
import { assertBranch } from './scope.ts';
import { assertOpen } from './payroll.ts';

const SQL = `SELECT f.*, c.code AS class_code, c.name AS class_name, c.branch_id, s.name AS staff_name, u.full_name AS user_name,
  (SELECT st.name FROM enrollments e JOIN students st ON st.id = e.student_id WHERE e.class_id = c.id ORDER BY e.created_at LIMIT 1) AS student_name
  FROM referral_fees f JOIN classes c ON c.id = f.class_id JOIN staff s ON s.id = f.staff_id LEFT JOIN users u ON u.id = f.created_by`;

function dto(r: Row): ReferralDto {
  return {
    id: r.id,
    classId: r.class_id,
    classCode: r.class_code,
    className: r.class_name,
    staffId: r.staff_id,
    staffName: r.staff_name,
    studentName: r.student_name ?? null,
    baseAmount: r.base_amount,
    percent: r.percent,
    amount: r.amount,
    status: r.status,
    method: r.method ?? null,
    paidDay: r.paid_day ?? null,
    note: r.note,
    voidReason: r.void_reason ?? null,
    createdBy: r.user_name ?? null,
    createdAt: r.created_at,
  };
}
const getDto = (ctx: AppContext, id: string): ReferralDto => dto(ctx.db.get<Row>(`${SQL} WHERE f.id = ?`, id)!);

/** Số buổi của tháng đầu (từ ngày bắt đầu học đến cùng ngày tháng sau): theo buổi đã xếp, chưa xếp thì theo lịch tuần. */
export function firstMonthSessions(ctx: AppContext, c: Row, startDay: string): number {
  const end = firstMonthEnd(startDay);
  const n = ctx.db.get<Row>(
    "SELECT COUNT(*) AS n FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup' AND day >= ? AND day < ?",
    c.id,
    startDay,
    end,
  )!.n as number;
  if (n) return n;
  const pattern = JSON.parse(c.pattern_json) as PatternItem[];
  return planDates(startDay, pattern, 62, c.session_minutes, getPolicy(ctx).holidays).filter((p) => p.day < end).length;
}

/** Ngày bắt đầu học của lớp gia sư: ghi danh chính thức đầu tiên, không có thì ngày khai giảng. */
function startOf(ctx: AppContext, c: Row): string {
  return (ctx.db.get<Row>("SELECT MIN(start_day) AS d FROM enrollments WHERE class_id = ? AND trial = 0 AND status <> 'withdrawn'", c.id)?.d as string | null) ?? c.start_day;
}

function insert(ctx: AppContext, actor: Actor, c: Row, base: number, percent: number, note: string): string {
  const id = uuidv7();
  ctx.db.run(
    'INSERT INTO referral_fees(id, class_id, staff_id, base_amount, percent, amount, status, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id,
    c.id,
    c.teacher_id,
    base,
    percent,
    referralAmount(base, percent),
    'open',
    note,
    actor.userId,
    ctx.now(),
  );
  ctx.audit(actor, 'referral.create', 'referral_fee', id, { classId: c.id, staffId: c.teacher_id, base, percent });
  return id;
}

/**
 * BR-36: lớp gia sư 1-1 có gia sư, có tỷ lệ > 0 và đã có học sinh học chính thức → tự lập một khoản phí giới thiệu cho gia sư
 * đó (không lập trùng). Đổi gia sư: khoản chưa thu của gia sư cũ tự hủy với lý do `changeReason`.
 */
export function syncReferral(ctx: AppContext, actor: Actor, classId: string, changeReason: string | null): void {
  const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', classId)!;
  if (changeReason)
    for (const r of ctx.db.all<Row>("SELECT id FROM referral_fees WHERE class_id = ? AND status = 'open' AND staff_id IS NOT ?", classId, c.teacher_id)) {
      ctx.db.run("UPDATE referral_fees SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?", actor.userId, ctx.now(), changeReason, r.id);
      ctx.audit(actor, 'referral.void', 'referral_fee', r.id, { reason: changeReason });
    }
  if (c.kind !== 'private' || !c.teacher_id || c.referral_percent <= 0 || c.status === 'cancelled') return;
  if (!ctx.db.get("SELECT 1 FROM enrollments WHERE class_id = ? AND trial = 0 AND status IN ('active','reserved','completed')", classId)) return;
  if (ctx.db.get("SELECT 1 FROM referral_fees WHERE class_id = ? AND staff_id = ? AND status <> 'void'", classId, c.teacher_id)) return;
  const base = firstMonthBase({ feeMode: c.fee_mode, fee: c.fee, totalSessions: c.total_sessions }, firstMonthSessions(ctx, c, startOf(ctx, c)));
  insert(ctx, actor, c, base, c.referral_percent, '');
  ctx.notify('referrals');
}

export function listReferrals(ctx: AppContext, actor: Actor, q: { status?: string; staffId?: string; classId?: string }): ReferralDto[] {
  requirePerm(actor, 'fee.view');
  return ctx.db
    .all<Row>(
      `${SQL} WHERE (? IS NULL OR f.status = ?) AND (? IS NULL OR f.staff_id = ?) AND (? IS NULL OR f.class_id = ?) AND (? IS NULL OR c.branch_id = ?)
       ORDER BY CASE f.status WHEN 'open' THEN 0 WHEN 'paid' THEN 1 ELSE 2 END, f.created_at DESC LIMIT 1000`,
      q.status || null,
      q.status || null,
      q.staffId || null,
      q.staffId || null,
      q.classId || null,
      q.classId || null,
      actor.branchId,
      actor.branchId,
    )
    .map(dto);
}

/** Lập tay (khi gia sư đã thu trước được ghép lại, hoặc sửa mức sau khi hủy khoản cũ): cần quyền hủy / điều chỉnh. */
export function createReferral(ctx: AppContext, actor: Actor, classId: string, i: z.infer<typeof ReferralCreateInput>): ReferralDto {
  requirePerm(actor, 'fee.void');
  let id = '';
  ctx.db.tx(() => {
    const c = ctx.db.get<Row>('SELECT * FROM classes WHERE id = ?', classId);
    if (!c) throw notFound('Lớp');
    assertBranch(actor, c.branch_id);
    if (c.kind !== 'private') throw badRequest('Chỉ lớp gia sư 1-1 có phí giới thiệu');
    if (!c.teacher_id) throw badRequest('Lớp chưa ghép gia sư');
    if (ctx.db.get("SELECT 1 FROM referral_fees WHERE class_id = ? AND staff_id = ? AND status <> 'void'", classId, c.teacher_id))
      throw conflict('REFERRAL_EXISTS', 'Gia sư này đã có phí giới thiệu của lớp');
    const percent = i.percent ?? (c.referral_percent || getPolicy(ctx).referralPercent);
    const base = i.baseAmount ?? firstMonthBase({ feeMode: c.fee_mode, fee: c.fee, totalSessions: c.total_sessions }, firstMonthSessions(ctx, c, startOf(ctx, c)));
    id = insert(ctx, actor, c, base, percent, i.note);
  });
  ctx.notify('referrals');
  return getDto(ctx, id);
}

/** BR-37: thu phí giới thiệu; cùng client_key không thu hai lần; trừ tiền công thì ngày thu không thuộc kỳ lương đã chốt. */
export function payReferral(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof ReferralPayInput>): ReferralDto {
  requirePerm(actor, 'fee.collect');
  const dup = ctx.db.get<Row>('SELECT id FROM referral_fees WHERE pay_key = ?', i.clientKey);
  if (dup) return getDto(ctx, dup.id);
  ctx.db.tx(() => {
    const r = ctx.db.get<Row>('SELECT f.*, c.branch_id, c.code FROM referral_fees f JOIN classes c ON c.id = f.class_id WHERE f.id = ?', id);
    if (!r) throw notFound('Phí giới thiệu');
    assertBranch(actor, r.branch_id);
    if (r.status !== 'open') throw conflict('BAD_STATUS', r.status === 'paid' ? 'Khoản này đã thu' : 'Khoản này đã hủy');
    const day = shopDay(ctx);
    let cashId: string | null = null;
    if (i.method === 'payroll') {
      requirePerm(actor, 'payroll.manage');
      assertOpen(ctx, day);
    } else {
      // Ghi vào thu chi để sổ quỹ / đối soát cuối ngày thấy khoản thu này
      cashId = uuidv7();
      ctx.db.run(
        'INSERT INTO cash_entries(id, day, kind, category, amount, method, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        cashId,
        day,
        'in',
        'Phí giới thiệu gia sư',
        r.amount,
        i.method,
        `${r.code}${i.note ? ` · ${i.note}` : ''}`,
        actor.userId,
        ctx.now(),
      );
    }
    ctx.db.run(
      "UPDATE referral_fees SET status='paid', method=?, paid_day=?, pay_key=?, cash_entry_id=?, paid_by=?, paid_at=?, note=CASE WHEN ? = '' THEN note ELSE ? END WHERE id=?",
      i.method,
      day,
      i.clientKey,
      cashId,
      actor.userId,
      ctx.now(),
      i.note,
      i.note,
      id,
    );
    ctx.audit(actor, 'referral.pay', 'referral_fee', id, { method: i.method, amount: r.amount, day });
  });
  ctx.notify('referrals', 'payroll');
  return getDto(ctx, id);
}

/** Hủy: cần lý do. Đã thu thì hủy luôn phiếu thu chi / khoản trừ tiền công đi kèm, trừ khi ngày đó đã kiểm két hoặc chốt kỳ. */
export function voidReferral(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof VoidInput>): ReferralDto {
  requirePerm(actor, 'fee.void');
  ctx.db.tx(() => {
    const r = ctx.db.get<Row>('SELECT f.*, c.branch_id FROM referral_fees f JOIN classes c ON c.id = f.class_id WHERE f.id = ?', id);
    if (!r) throw notFound('Phí giới thiệu');
    assertBranch(actor, r.branch_id);
    if (r.status === 'void') throw conflict('ALREADY_VOID', 'Khoản này đã hủy');
    if (r.status === 'paid') {
      if (r.method === 'payroll') assertOpen(ctx, r.paid_day);
      else if (r.method === 'cash' && ctx.db.get('SELECT 1 FROM cash_counts WHERE day = ?', r.paid_day))
        throw conflict('DAY_CLOSED', `Ngày ${r.paid_day} đã kiểm két, điều chỉnh bằng phiếu chi`);
      if (r.cash_entry_id) ctx.db.run('UPDATE cash_entries SET deleted_at = ?, deleted_by = ? WHERE id = ?', ctx.now(), actor.userId, r.cash_entry_id);
    }
    ctx.db.run("UPDATE referral_fees SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?", actor.userId, ctx.now(), i.reason, id);
    ctx.audit(actor, 'referral.void', 'referral_fee', id, { before: r, reason: i.reason });
  });
  ctx.notify('referrals', 'payroll');
  return getDto(ctx, id);
}

/** Tổng phí giới thiệu trừ vào tiền công theo gia sư trong khoảng ngày (bảng tiền công). */
export function payrollReferrals(ctx: AppContext, from: string, to: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of ctx.db.all<Row>(
    "SELECT staff_id, SUM(amount) AS s FROM referral_fees WHERE status = 'paid' AND method = 'payroll' AND paid_day >= ? AND paid_day <= ? GROUP BY staff_id",
    from,
    to,
  ))
    out.set(r.staff_id as string, r.s as number);
  return out;
}
