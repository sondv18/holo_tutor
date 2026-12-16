// SPDX-License-Identifier: GPL-3.0-or-later
// Học phí & công nợ (docs/02-dac-ta.md mục 7: BR-20..26). Công nợ = phải thu − đã thu + đã hoàn.
import type { z } from 'zod';
import {
  excusedDeduction,
  monthRange,
  normalizeSearch,
  prevPeriod,
  prorate,
  roleCan,
  type AdjustInput,
  type ChargeDto,
  type ChargeKind,
  type DebtRowDto,
  type MonthlyInput,
  type PaymentDto,
  type ReceiptInput,
  type RefundInput,
  type VoidInput,
} from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { compactDay, nextCode } from '../core/codes.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { shopDay } from './shop.ts';
import { getPolicy } from './policy.ts';
import { assertBranch } from './scope.ts';
import { isDirect, pausesOf, studiesOn } from './enrollments.ts';

// ---------- giảm giá (BR-23)
export function assertDiscountAllowed(ctx: AppContext, actor: Actor, gross: number, discount: number, reason: string): void {
  if (!discount) return;
  if (discount > gross) throw badRequest('Giảm giá lớn hơn số tiền');
  if (!reason.trim()) throw badRequest('Nhập lý do giảm giá');
  const max = getPolicy(ctx).maxDiscountPercent;
  if (discount * 100 > gross * max && !roleCan(actor.role, 'fee.discount_any')) throw forbidden(`Giảm quá ${max}% cần quản lý duyệt`);
}

// ---------- khoản phải thu
export interface NewCharge {
  studentId: string;
  enrollmentId: string | null;
  kind: ChargeKind;
  period?: string | null;
  sessions: number;
  amount: number;
  discount: number;
  discountReason: string;
  note: string;
  day: string;
  refType?: string | null;
  refId?: string | null;
}
export function addCharge(ctx: AppContext, actor: Actor, c: NewCharge): string {
  const id = uuidv7();
  ctx.db.run(
    `INSERT INTO fee_charges(id, student_id, enrollment_id, kind, period, sessions, amount, discount, discount_reason, net, note, ref_type, ref_id, day, status, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?)`,
    id,
    c.studentId,
    c.enrollmentId,
    c.kind,
    c.period ?? null,
    c.sessions,
    c.amount,
    c.discount,
    c.discountReason,
    c.amount - c.discount,
    c.note,
    c.refType ?? null,
    c.refId ?? null,
    c.day,
    actor.userId,
    ctx.now(),
  );
  ctx.audit(actor, 'charge.create', 'fee_charge', id, c);
  return id;
}

const CHARGE_SQL = `SELECT f.*, e.code AS enrollment_code, c.code AS class_code, u.full_name AS user_name FROM fee_charges f
  LEFT JOIN enrollments e ON e.id = f.enrollment_id LEFT JOIN classes c ON c.id = e.class_id LEFT JOIN users u ON u.id = f.created_by`;
export function chargeDto(r: Row): ChargeDto {
  return {
    id: r.id,
    studentId: r.student_id,
    enrollmentId: r.enrollment_id,
    enrollmentCode: r.enrollment_code ?? null,
    className: r.class_code ?? null,
    kind: r.kind,
    period: r.period,
    sessions: r.sessions,
    amount: r.amount,
    discount: r.discount,
    discountReason: r.discount_reason,
    net: r.net,
    note: r.note,
    day: r.day,
    status: r.status,
    voidReason: r.void_reason,
    createdBy: r.user_name ?? null,
    createdAt: r.created_at,
  };
}
export const chargesOf = (ctx: AppContext, studentId: string): ChargeDto[] => ctx.db.all<Row>(`${CHARGE_SQL} WHERE f.student_id = ? ORDER BY f.created_at DESC`, studentId).map(chargeDto);

// ---------- học phí tháng (BR-22)
/** Buổi của lớp trong tháng (không tính buổi hủy, buổi học bù riêng). */
function monthSessions(ctx: AppContext, classId: string, period: string): string[] {
  const [from, to] = monthRange(period);
  return ctx.db
    .all<Row>("SELECT day FROM class_sessions WHERE class_id = ? AND status <> 'cancelled' AND kind <> 'makeup' AND day >= ? AND day <= ? ORDER BY day", classId, from, to)
    .map((r) => r.day as string);
}

/** Buổi vắng có phép chưa học bù của ghi danh trong kỳ (BR-38). */
function excusedIn(ctx: AppContext, enrollmentId: string, period: string): number {
  const [from, to] = monthRange(period);
  return ctx.db.get<Row>(
    `SELECT COUNT(*) AS n FROM attendance a JOIN class_sessions s ON s.id = a.session_id WHERE a.enrollment_id = ? AND a.status = 'excused' AND s.day >= ? AND s.day <= ?
     AND NOT EXISTS (SELECT 1 FROM attendance b WHERE b.makeup_of = a.id) AND NOT EXISTS (SELECT 1 FROM makeup_slots m WHERE m.attendance_id = a.id)`,
    enrollmentId,
    from,
    to,
  )!.n as number;
}

/**
 * BR-22: lập học phí tháng cho một ghi danh theo tỷ lệ buổi thuộc thời gian học; đã lập thì bỏ qua.
 * BR-38: giảm trừ buổi nghỉ có phép chưa bù (thu trước: của tháng trước; trả sau: của chính tháng đó), tối đa theo Cài đặt.
 * BR-35/39: học thử và lớp phụ huynh trả thẳng gia sư không lập.
 */
export function chargeMonth(ctx: AppContext, actor: Actor, e: Row, period: string, opts: { discount?: number; reason?: string } = {}): string | null {
  if (e.fee_mode !== 'month' || e.trial) return null;
  if (isDirect(ctx, e.class_id)) return null;
  if (ctx.db.get("SELECT 1 FROM fee_charges WHERE enrollment_id = ? AND period = ? AND kind = 'month' AND status = 'open'", e.id, period)) return null;
  const all = monthSessions(ctx, e.class_id, period);
  if (!all.length) return null;
  const pauses = pausesOf(ctx, e.id);
  const mine = all.filter((d) => studiesOn(e, pauses, d)).length;
  if (!mine) return null;
  const amount = prorate(e.unit_price, mine, all.length);
  const manual = Math.min(opts.discount ?? 0, amount);
  const pol = getPolicy(ctx);
  const dPeriod = pol.monthBilling === 'prepaid' ? prevPeriod(period) : period;
  const excused = pol.excusedDeductMax > 0 ? excusedIn(ctx, e.id, dPeriod) : 0;
  const dCount = dPeriod === period ? all.length : monthSessions(ctx, e.class_id, dPeriod).length;
  const deduct = excusedDeduction(e.unit_price, excused, pol.excusedDeductMax, dCount, amount - manual);
  const reasons = [manual ? (opts.reason ?? '') : '', deduct ? `Giảm trừ ${Math.min(excused, pol.excusedDeductMax)} buổi nghỉ có phép tháng ${dPeriod.slice(5)}/${dPeriod.slice(0, 4)}` : ''].filter(Boolean);
  const code = ctx.db.get<Row>('SELECT code FROM classes WHERE id = ?', e.class_id)!.code as string;
  return addCharge(ctx, actor, {
    studentId: e.student_id,
    enrollmentId: e.id,
    kind: 'month',
    period,
    sessions: mine,
    amount,
    discount: manual + deduct,
    discountReason: reasons.join('; '),
    note: `${code} ${mine}/${all.length}`,
    day: shopDay(ctx),
  });
}

/** Phần học phí tháng đã lập cho các buổi từ ngày `day` trở đi (ghi có khi thôi học / chuyển lớp). */
export function monthCreditAfter(ctx: AppContext, e: Row, day: string): number {
  let sum = 0;
  const pauses = pausesOf(ctx, e.id);
  const open = { ...e, end_day: null };
  for (const c of ctx.db.all<Row>("SELECT * FROM fee_charges WHERE enrollment_id = ? AND kind = 'month' AND status = 'open' AND period >= ?", e.id, day.slice(0, 7))) {
    const mine = monthSessions(ctx, e.class_id, c.period).filter((d) => studiesOn(open, pauses, d));
    const after = mine.filter((d) => d >= day).length;
    sum += prorate(c.net, Math.min(after, c.sessions), c.sessions);
  }
  return sum;
}

export function generateMonthly(ctx: AppContext, actor: Actor, i: z.infer<typeof MonthlyInput>): { created: number; total: number } {
  requirePerm(actor, 'fee.collect');
  let created = 0;
  let total = 0;
  const [from, to] = monthRange(i.period);
  ctx.db.tx(() => {
    const rows = ctx.db.all<Row>(
      `SELECT e.* FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.fee_mode = 'month' AND e.start_day <= ? AND (e.end_day IS NULL OR e.end_day > ?)
       AND e.status IN ('active','reserved','completed') AND e.trial = 0 AND c.pay_flow = 'center' AND (? IS NULL OR c.branch_id = ?) AND (? IS NULL OR e.class_id = ?)`,
      to,
      from,
      actor.branchId,
      actor.branchId,
      i.classId,
      i.classId,
    );
    for (const e of rows) {
      const id = chargeMonth(ctx, actor, e, i.period);
      if (id) {
        created++;
        total += ctx.db.get<Row>('SELECT net FROM fee_charges WHERE id = ?', id)!.net as number;
      }
    }
    ctx.audit(actor, 'fee.monthly', 'fee_charge', null, { ...i, created, total });
  });
  ctx.notify('fees');
  return { created, total };
}

function loadStudent(ctx: AppContext, actor: Actor, id: string): Row {
  const s = ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', id);
  if (!s) throw notFound('Học sinh');
  assertBranch(actor, s.branch_id);
  return s;
}

/** BR-26: khoản điều chỉnh tăng / giảm, có lý do. */
export function adjust(ctx: AppContext, actor: Actor, i: z.infer<typeof AdjustInput>): ChargeDto {
  requirePerm(actor, 'fee.void');
  let id = '';
  ctx.db.tx(() => {
    loadStudent(ctx, actor, i.studentId);
    if (i.enrollmentId && !ctx.db.get('SELECT 1 FROM enrollments WHERE id = ? AND student_id = ?', i.enrollmentId, i.studentId)) throw notFound('Ghi danh');
    id = addCharge(ctx, actor, { studentId: i.studentId, enrollmentId: i.enrollmentId, kind: 'adjust', sessions: 0, amount: i.amount, discount: 0, discountReason: '', note: i.reason, day: shopDay(ctx) });
  });
  ctx.notify('fees');
  return chargeDto(ctx.db.get<Row>(`${CHARGE_SQL} WHERE f.id = ?`, id)!);
}

export function voidCharge(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof VoidInput>): ChargeDto {
  requirePerm(actor, 'fee.void');
  ctx.db.tx(() => {
    const c = ctx.db.get<Row>('SELECT * FROM fee_charges WHERE id = ?', id);
    if (!c) throw notFound('Khoản phải thu');
    loadStudent(ctx, actor, c.student_id);
    if (c.status !== 'open') throw conflict('ALREADY_VOID', 'Khoản này đã hủy');
    ctx.db.run("UPDATE fee_charges SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?", actor.userId, ctx.now(), i.reason, id);
    ctx.audit(actor, 'charge.void', 'fee_charge', id, { before: c, reason: i.reason });
  });
  ctx.notify('fees');
  return chargeDto(ctx.db.get<Row>(`${CHARGE_SQL} WHERE f.id = ?`, id)!);
}

// ---------- công nợ
export function totalsOf(ctx: AppContext, studentId: string): { charged: number; paid: number; refunded: number; balance: number } {
  const charged = ctx.db.get<Row>("SELECT COALESCE(SUM(net),0) AS s FROM fee_charges WHERE student_id = ? AND status = 'open'", studentId)!.s as number;
  const pay = (k: string) => ctx.db.get<Row>("SELECT COALESCE(SUM(amount),0) AS s FROM fee_payments WHERE student_id = ? AND status = 'done' AND kind = ?", studentId, k)!.s as number;
  const paid = pay('receipt');
  const refunded = pay('refund');
  return { charged, paid, refunded, balance: charged - paid + refunded };
}

const BAL_SQL = `SELECT s.id, s.code, s.name, s.phone, s.parent_phone, s.search_text,
  (SELECT COALESCE(SUM(net),0) FROM fee_charges f WHERE f.student_id = s.id AND f.status = 'open') AS charged,
  (SELECT COALESCE(SUM(amount),0) FROM fee_payments p WHERE p.student_id = s.id AND p.status = 'done' AND p.kind = 'receipt') AS paid,
  (SELECT COALESCE(SUM(amount),0) FROM fee_payments p WHERE p.student_id = s.id AND p.status = 'done' AND p.kind = 'refund') AS refunded
  FROM students s`;

export function listDebts(ctx: AppContext, actor: Actor, q: { q?: string; all?: boolean }): DebtRowDto[] {
  requirePerm(actor, 'fee.view');
  const needle = normalizeSearch(q.q ?? '');
  return ctx.db
    .all<Row>(`${BAL_SQL} WHERE (? IS NULL OR s.branch_id = ? OR s.branch_id IS NULL)`, actor.branchId, actor.branchId)
    .map((r) => ({ studentId: r.id, code: r.code, name: r.name, phone: r.phone, parentPhone: r.parent_phone, charged: r.charged, paid: r.paid, refunded: r.refunded, balance: r.charged - r.paid + r.refunded, st: r.search_text as string }))
    .filter((r) => (q.all ? r.charged || r.paid : r.balance !== 0) && (!needle || r.st.includes(needle)))
    .sort((a, b) => b.balance - a.balance)
    .map(({ st: _st, ...r }) => r);
}

// ---------- phiếu thu / phiếu hoàn
const PAY_SQL = `SELECT p.*, s.name AS student_name, s.code AS student_code, u.full_name AS user_name FROM fee_payments p
  JOIN students s ON s.id = p.student_id LEFT JOIN users u ON u.id = p.created_by`;
export function paymentDto(r: Row): PaymentDto {
  return {
    id: r.id,
    code: r.code,
    studentId: r.student_id,
    studentName: r.student_name,
    studentCode: r.student_code,
    kind: r.kind,
    day: r.day,
    method: r.method,
    amount: r.amount,
    note: r.note,
    status: r.status,
    voidReason: r.void_reason,
    createdBy: r.user_name ?? null,
    createdAt: r.created_at,
  };
}
export const getPayment = (ctx: AppContext, id: string): PaymentDto => paymentDto(ctx.db.get<Row>(`${PAY_SQL} WHERE p.id = ?`, id)!);
export const paymentsOf = (ctx: AppContext, studentId: string): PaymentDto[] => ctx.db.all<Row>(`${PAY_SQL} WHERE p.student_id = ? ORDER BY p.created_at DESC`, studentId).map(paymentDto);

/** Một phiếu thu / chi (để in lại). */
export function readPayment(ctx: AppContext, actor: Actor, id: string): PaymentDto {
  requirePerm(actor, 'fee.view');
  const r = ctx.db.get<Row>(`${PAY_SQL} WHERE p.id = ? AND (? IS NULL OR s.branch_id = ? OR s.branch_id IS NULL)`, id, actor.branchId, actor.branchId);
  if (!r) throw notFound();
  return paymentDto(r);
}

export function listPayments(ctx: AppContext, actor: Actor, from: string, to: string): PaymentDto[] {
  requirePerm(actor, 'fee.view');
  return ctx.db
    .all<Row>(`${PAY_SQL} WHERE p.day >= ? AND p.day <= ? AND (? IS NULL OR s.branch_id = ? OR s.branch_id IS NULL) ORDER BY p.created_at DESC LIMIT 2000`, from, to, actor.branchId, actor.branchId)
    .map(paymentDto);
}

function insertPayment(ctx: AppContext, actor: Actor, kind: 'receipt' | 'refund', p: { clientKey: string; studentId: string; enrollmentId: string | null; amount: number; method: string; note: string }): string {
  const day = shopDay(ctx);
  const id = uuidv7();
  const code = nextCode(ctx.db, 'fee_payments', `${kind === 'receipt' ? 'PT' : 'PC'}${compactDay(day)}`, 3);
  ctx.db.run(
    `INSERT INTO fee_payments(id, code, student_id, enrollment_id, kind, day, method, amount, note, client_key, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'done',?,?)`,
    id,
    code,
    p.studentId,
    p.enrollmentId,
    kind,
    day,
    p.method,
    p.amount,
    p.note,
    p.clientKey,
    actor.userId,
    ctx.now(),
  );
  ctx.audit(actor, `payment.${kind}`, 'fee_payment', id, { ...p, code });
  return id;
}

/** BR-24: phiếu thu bất kỳ số tiền; BR-09: cùng client_key không thu hai lần. */
export function createReceipt(ctx: AppContext, actor: Actor, i: z.infer<typeof ReceiptInput>): PaymentDto {
  requirePerm(actor, 'fee.collect');
  const dup = ctx.db.get<Row>('SELECT id FROM fee_payments WHERE client_key = ?', i.clientKey);
  if (dup) return getPayment(ctx, dup.id);
  let id = '';
  ctx.db.tx(() => {
    loadStudent(ctx, actor, i.studentId);
    if (i.enrollmentId && !ctx.db.get('SELECT 1 FROM enrollments WHERE id = ? AND student_id = ?', i.enrollmentId, i.studentId)) throw notFound('Ghi danh');
    id = insertPayment(ctx, actor, 'receipt', i);
  });
  ctx.notify('fees');
  return getPayment(ctx, id);
}

/** BR-20: chỉ hoàn khi học sinh đang dư, không vượt số dư. */
export function createRefund(ctx: AppContext, actor: Actor, i: z.infer<typeof RefundInput>): PaymentDto {
  requirePerm(actor, 'fee.refund');
  const dup = ctx.db.get<Row>('SELECT id FROM fee_payments WHERE client_key = ?', i.clientKey);
  if (dup) return getPayment(ctx, dup.id);
  let id = '';
  ctx.db.tx(() => {
    loadStudent(ctx, actor, i.studentId);
    const credit = -totalsOf(ctx, i.studentId).balance;
    if (credit <= 0) throw conflict('NO_CREDIT', 'Học sinh không có tiền dư để hoàn');
    if (i.amount > credit) throw conflict('OVER_CREDIT', `Chỉ hoàn tối đa số tiền dư ${credit}`);
    id = insertPayment(ctx, actor, 'refund', { clientKey: i.clientKey, studentId: i.studentId, enrollmentId: null, amount: i.amount, method: i.method, note: i.reason });
  });
  ctx.notify('fees');
  return getPayment(ctx, id);
}

/** BR-25: phiếu không sửa; hủy cần lý do và chỉ khi ngày đó chưa kiểm két. */
export function voidPayment(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof VoidInput>): PaymentDto {
  requirePerm(actor, 'fee.void');
  ctx.db.tx(() => {
    const p = ctx.db.get<Row>('SELECT * FROM fee_payments WHERE id = ?', id);
    if (!p) throw notFound('Phiếu');
    loadStudent(ctx, actor, p.student_id);
    if (p.status !== 'done') throw conflict('ALREADY_VOID', 'Phiếu đã hủy');
    if (ctx.db.get('SELECT 1 FROM cash_counts WHERE day = ?', p.day)) throw conflict('DAY_CLOSED', `Ngày ${p.day} đã kiểm két, điều chỉnh bằng phiếu hoàn hoặc khoản điều chỉnh`);
    ctx.db.run("UPDATE fee_payments SET status='void', voided_by=?, voided_at=?, void_reason=? WHERE id=?", actor.userId, ctx.now(), i.reason, id);
    ctx.audit(actor, 'payment.void', 'fee_payment', id, { before: p, reason: i.reason });
  });
  ctx.notify('fees');
  return getPayment(ctx, id);
}
