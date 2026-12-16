// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu báo học phí gửi phụ huynh (docs/02-dac-ta.md mục 14: BR-40): in hoặc chép tin nhắn; mỗi lần gửi lưu nhật ký.
import type { z } from 'zod';
import { CHARGE_KIND_LABELS, monthRange, normalizeSearch, transferNoteOf, type AttStatus, type ChargeKind, type FeeNoticeDto, type NoticeLogInput } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requirePerm } from './perm.ts';
import { getShop } from './shop.ts';
import { assertBranch } from './scope.ts';
import { totalsOf } from './fees.ts';

function loadStudent(ctx: AppContext, actor: Actor, id: string): Row {
  const s = ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', id);
  if (!s) throw notFound('Học sinh');
  assertBranch(actor, s.branch_id);
  return s;
}

/** Các khoản phải thu thuộc kỳ: học phí tháng của kỳ, hoặc khoản khác lập trong tháng đó. */
function periodCharges(ctx: AppContext, studentId: string, period: string): Row[] {
  const [from, to] = monthRange(period);
  return ctx.db.all<Row>(
    `SELECT f.*, c.code AS class_code FROM fee_charges f LEFT JOIN enrollments e ON e.id = f.enrollment_id LEFT JOIN classes c ON c.id = e.class_id
     WHERE f.student_id = ? AND f.status = 'open' AND ((f.kind = 'month' AND f.period = ?) OR (f.kind <> 'month' AND f.day >= ? AND f.day <= ?))
     ORDER BY f.created_at`,
    studentId,
    period,
    from,
    to,
  );
}

/** BR-40: phải đóng = công nợ hiện tại; các dòng của kỳ + nợ (hoặc thừa) kỳ trước = phải đóng. */
export function feeNotice(ctx: AppContext, actor: Actor, studentId: string, period: string): FeeNoticeDto {
  requirePerm(actor, 'fee.view');
  const st = loadStudent(ctx, actor, studentId);
  const shop = getShop(ctx);
  const rows = periodCharges(ctx, studentId, period);
  const lines = rows.map((r) => ({
    label: `${CHARGE_KIND_LABELS[r.kind as ChargeKind]}${r.class_code ? ` ${r.class_code}` : ''}${r.kind === 'adjust' || r.kind === 'credit' ? `: ${r.note}` : ''}`,
    sessions: r.sessions,
    amount: r.amount,
    discount: r.discount,
    discountReason: r.discount_reason,
    net: r.net,
  }));
  const due = totalsOf(ctx, studentId).balance;
  const [from, to] = monthRange(period);
  const attendance = { present: 0, late: 0, excused: 0, absent: 0 } as Record<AttStatus, number>;
  for (const a of ctx.db.all<Row>(
    'SELECT a.status, COUNT(*) AS n FROM attendance a JOIN class_sessions s ON s.id = a.session_id WHERE a.student_id = ? AND s.day >= ? AND s.day <= ? GROUP BY a.status',
    studentId,
    from,
    to,
  ))
    attendance[a.status as AttStatus] = a.n;
  return {
    period,
    shopName: shop.name,
    shopPhone: shop.phone,
    student: { id: st.id, code: st.code, name: st.name, parentName: st.parent_name, parentPhone: st.parent_phone, grade: st.grade },
    lines,
    previous: due - lines.reduce((a, l) => a + l.net, 0),
    due,
    attendance,
    bank: shop.bankBin && shop.bankAccountNo ? { bin: shop.bankBin, accountNo: shop.bankAccountNo, accountName: shop.bankAccountName } : null,
    transferNote: transferNoteOf(st.code, period),
    sent: ctx.db
      .all<Row>('SELECT n.channel, n.created_at, u.full_name FROM fee_notices n LEFT JOIN users u ON u.id = n.created_by WHERE n.student_id = ? AND n.period = ? ORDER BY n.created_at DESC', studentId, period)
      .map((r) => ({ channel: r.channel, at: r.created_at, by: r.full_name ?? null })),
  };
}

export function logNotice(ctx: AppContext, actor: Actor, studentId: string, i: z.infer<typeof NoticeLogInput>): FeeNoticeDto {
  requirePerm(actor, 'fee.view');
  const n = feeNotice(ctx, actor, studentId, i.period);
  ctx.db.tx(() => {
    const id = uuidv7();
    ctx.db.run('INSERT INTO fee_notices(id, student_id, period, amount, channel, created_by, created_at) VALUES (?,?,?,?,?,?,?)', id, studentId, i.period, n.due, i.channel, actor.userId, ctx.now());
    ctx.audit(actor, 'notice.send', 'fee_notice', id, { studentId, ...i, due: n.due });
  });
  return feeNotice(ctx, actor, studentId, i.period);
}

export interface NoticeRowDto {
  studentId: string;
  code: string;
  name: string;
  parentName: string;
  parentPhone: string;
  periodAmount: number;
  due: number;
  sentAt: number | null;
}

/** Danh sách cần báo học phí của kỳ: học sinh có khoản trong kỳ hoặc còn nợ. */
export function listNotices(ctx: AppContext, actor: Actor, period: string, q = ''): NoticeRowDto[] {
  requirePerm(actor, 'fee.view');
  const needle = normalizeSearch(q);
  const out: NoticeRowDto[] = [];
  for (const s of ctx.db.all<Row>("SELECT * FROM students WHERE (? IS NULL OR branch_id = ? OR branch_id IS NULL) AND status <> 'lead' ORDER BY name COLLATE NOCASE", actor.branchId, actor.branchId)) {
    if (needle && !String(s.search_text).includes(needle)) continue;
    const periodAmount = periodCharges(ctx, s.id, period).reduce((a, r) => a + (r.net as number), 0);
    const due = totalsOf(ctx, s.id).balance;
    if (!periodAmount && due <= 0) continue;
    const sent = ctx.db.get<Row>('SELECT MAX(created_at) AS t FROM fee_notices WHERE student_id = ? AND period = ?', s.id, period)!.t as number | null;
    out.push({ studentId: s.id, code: s.code, name: s.name, parentName: s.parent_name, parentPhone: s.parent_phone, periodAmount, due, sentAt: sent ?? null });
  }
  return out;
}
