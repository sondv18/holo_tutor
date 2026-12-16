// SPDX-License-Identifier: GPL-3.0-or-later
// Phần riêng của HOLO Tutor (docs/02-dac-ta.md mục 14): phí giới thiệu gia sư, giảm trừ nghỉ có phép,
// phiếu báo học phí, tin nhắn phụ huynh (nhận xét buổi học, kết quả học tập, đổi lịch).
// Tiền là số nguyên đồng. Tin nhắn soạn bằng tiếng Việt vì gửi cho phụ huynh qua Zalo / SMS.
import { z } from 'zod';
import { addDays, minToHm, prorate, type AttStatus, type FeeMode } from './edu.ts';

// ---------- phí giới thiệu gia sư (BR-36, BR-37)
export const REFERRAL_STATUSES = ['open', 'paid', 'void'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];
export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = { open: 'Chưa thu', paid: 'Đã thu', void: 'Đã hủy' };
export const REFERRAL_METHODS = ['cash', 'transfer', 'payroll'] as const;
export type ReferralMethod = (typeof REFERRAL_METHODS)[number];
export const REFERRAL_METHOD_LABELS: Record<ReferralMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', payroll: 'Trừ vào tiền công' };

export const ReferralPayInput = z.object({
  clientKey: z.string().min(8).max(64),
  method: z.enum(REFERRAL_METHODS),
  note: z.string().trim().max(300).default(''),
});
export const ReferralCreateInput = z.object({
  /** Bỏ trống: tính theo học phí tháng đầu của lớp. */
  baseAmount: z.number().int().min(0).max(10_000_000_000).optional(),
  percent: z.number().int().min(1).max(100).optional(),
  note: z.string().trim().max(300).default(''),
});
export interface ReferralDto {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  staffId: string;
  staffName: string;
  studentName: string | null;
  baseAmount: number;
  percent: number;
  amount: number;
  status: ReferralStatus;
  method: ReferralMethod | null;
  paidDay: string | null;
  note: string;
  voidReason: string | null;
  createdBy: string | null;
  createdAt: number;
}

/** Ngày cùng ngày của tháng sau (31/1 → 28/2 hoặc 29/2). */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/**
 * BR-36: học phí tháng đầu của lớp gia sư.
 * Theo tháng: đơn giá tháng. Theo buổi: đơn giá × số buổi trong tháng đầu. Trọn khóa: giá khóa × buổi tháng đầu ÷ tổng buổi.
 */
export function firstMonthBase(c: { feeMode: FeeMode; fee: number; totalSessions: number }, sessionsInFirstMonth: number): number {
  if (c.feeMode === 'month') return c.fee;
  if (c.feeMode === 'session') return c.fee * sessionsInFirstMonth;
  return prorate(c.fee, Math.min(sessionsInFirstMonth, c.totalSessions), c.totalSessions);
}
/** Ngày cuối (không tính) của tháng đầu tính từ ngày bắt đầu. */
export const firstMonthEnd = (startDay: string): string => addMonths(startDay, 1);
export const referralAmount = (base: number, percent: number): number => prorate(base, percent, 100);

// ---------- giảm trừ nghỉ có phép với học phí tháng (BR-38)
/** Kỳ tháng trước của YYYY-MM. */
export function prevPeriod(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
/**
 * Số tiền giảm trừ: số buổi nghỉ có phép (chưa học bù) tối đa `cap` buổi, mỗi buổi = học phí tháng ÷ số buổi của tháng có
 * buổi nghỉ. Không vượt số tiền của kỳ đang lập.
 */
export function excusedDeduction(monthFee: number, excused: number, cap: number, sessionsInMonth: number, limit: number): number {
  const n = Math.min(excused, cap);
  if (n <= 0 || sessionsInMonth <= 0) return 0;
  return Math.min(limit, prorate(monthFee, n, sessionsInMonth));
}

// ---------- phiếu báo học phí (BR-40)
export interface FeeNoticeLine {
  label: string;
  sessions: number;
  amount: number;
  discount: number;
  discountReason: string;
  net: number;
}
export interface FeeNoticeDto {
  period: string;
  shopName: string;
  shopPhone: string;
  student: { id: string; code: string; name: string; parentName: string; parentPhone: string; grade: string };
  lines: FeeNoticeLine[];
  /** Nợ kỳ trước (dương) hoặc tiền thừa (âm), tính đến lúc lập phiếu, không gồm các dòng của kỳ. */
  previous: number;
  /** Tổng phải đóng = nợ kỳ trước + các dòng của kỳ. */
  due: number;
  /** Số buổi điểm danh trong kỳ. */
  attendance: Record<AttStatus, number>;
  bank: { bin: string; accountNo: string; accountName: string } | null;
  transferNote: string;
  sent: { channel: string; at: number; by: string | null }[];
}
export const NoticeLogInput = z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), channel: z.enum(['print', 'copy']) });

const vnd = (n: number): string => `${Math.round(n).toLocaleString('vi-VN')}đ`;
const monthLabel = (period: string): string => `${period.slice(5, 7)}/${period.slice(0, 4)}`;
const dayLabel = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const WD = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const weekdayLabel = (day: string): string => {
  const w = new Date(`${day}T00:00:00Z`).getUTCDay();
  return WD[w === 0 ? 7 : w]!;
};

/** Nội dung chuyển khoản gợi ý: HP MÃHS MMYYYY (không dấu, ngắn để ngân hàng không cắt). */
export const transferNoteOf = (studentCode: string, period: string): string => `HP ${studentCode} ${period.slice(5, 7)}${period.slice(0, 4)}`;

/** BR-40: tin nhắn báo học phí gửi phụ huynh. */
export function feeNoticeText(n: FeeNoticeDto): string {
  const out: string[] = [];
  out.push(`${n.shopName} kính gửi phụ huynh em ${n.student.name}${n.student.grade ? ` (${n.student.grade})` : ''}`);
  out.push(`Thông báo học phí tháng ${monthLabel(n.period)}:`);
  const a = n.attendance;
  const studied = a.present + a.late;
  if (studied || a.excused || a.absent) out.push(`- Số buổi đã học: ${studied}${a.excused ? `, nghỉ có phép ${a.excused}` : ''}${a.absent ? `, nghỉ không phép ${a.absent}` : ''}`);
  for (const l of n.lines) {
    out.push(`- ${l.label}${l.sessions ? ` (${l.sessions} buổi)` : ''}: ${vnd(l.amount)}`);
    if (l.discount) out.push(`  Giảm ${vnd(l.discount)}${l.discountReason ? ` (${l.discountReason})` : ''}`);
  }
  if (n.previous > 0) out.push(`- Nợ kỳ trước: ${vnd(n.previous)}`);
  if (n.previous < 0) out.push(`- Tiền thừa kỳ trước: ${vnd(-n.previous)}`);
  if (n.due > 0) out.push(`Tổng cần đóng: ${vnd(n.due)}`);
  else if (n.due < 0) out.push(`Phụ huynh đang thừa ${vnd(-n.due)}, chưa cần đóng thêm.`);
  else out.push('Phụ huynh đã đóng đủ học phí. Xin cảm ơn!');
  if (n.due > 0 && n.bank) out.push(`Chuyển khoản: ${n.bank.accountNo} - ${n.bank.accountName}, nội dung: ${n.transferNote}`);
  if (n.shopPhone) out.push(`Liên hệ: ${n.shopPhone}`);
  return out.join('\n');
}

// ---------- nhận xét buổi học (BR-41)
export const ATT_TEXT: Record<AttStatus, string> = { present: 'có mặt', late: 'đi muộn', excused: 'nghỉ có phép', absent: 'nghỉ không phép' };
export interface SessionReportInput {
  shopName: string;
  studentName: string;
  className: string;
  day: string;
  startMin: number;
  status: AttStatus | null;
  content: string;
  homework: string;
  note: string;
}
export function sessionReportText(r: SessionReportInput): string {
  const out = [`${r.shopName} gửi phụ huynh em ${r.studentName}`, `Buổi học ${r.className} ${weekdayLabel(r.day)} ${dayLabel(r.day)} lúc ${minToHm(r.startMin)}:`];
  if (r.status) out.push(`- Chuyên cần: ${ATT_TEXT[r.status]}`);
  if (r.content.trim()) out.push(`- Nội dung: ${r.content.trim()}`);
  if (r.homework.trim()) out.push(`- Bài tập về nhà: ${r.homework.trim()}`);
  if (r.note.trim()) out.push(`- Nhận xét: ${r.note.trim()}`);
  return out.join('\n');
}

/** Kết quả học tập một khoảng thời gian: chuyên cần, điểm kiểm tra, nhận xét gần nhất (BR-41). */
export interface ProgressInput {
  shopName: string;
  studentName: string;
  from: string;
  to: string;
  attendance: { day: string; status: AttStatus; note: string; classCode: string }[];
  tests: { day: string; kindLabel: string; score: number | null; maxScore: number | null; comment: string }[];
}
export function progressText(p: ProgressInput): string {
  const att = p.attendance.filter((a) => a.day >= p.from && a.day <= p.to);
  const cnt = { present: 0, late: 0, excused: 0, absent: 0 } as Record<AttStatus, number>;
  for (const a of att) cnt[a.status]++;
  const out = [`${p.shopName} gửi phụ huynh em ${p.studentName}`, `Kết quả học tập từ ${dayLabel(p.from)} đến ${dayLabel(p.to)}:`];
  out.push(`- Chuyên cần: học ${cnt.present + cnt.late} buổi${cnt.late ? ` (muộn ${cnt.late})` : ''}, nghỉ có phép ${cnt.excused}, nghỉ không phép ${cnt.absent}`);
  for (const t of p.tests.filter((x) => x.day >= p.from && x.day <= p.to))
    out.push(`- ${t.kindLabel} ${dayLabel(t.day)}: ${t.score ?? '-'}${t.maxScore ? `/${t.maxScore}` : ''}${t.comment.trim() ? `. ${t.comment.trim()}` : ''}`);
  const notes = att.filter((a) => a.note.trim()).slice(0, 3);
  if (notes.length) {
    out.push('- Nhận xét của giáo viên:');
    for (const a of notes) out.push(`  ${dayLabel(a.day)}: ${a.note.trim()}`);
  }
  return out.join('\n');
}

// ---------- thông báo đổi / hủy lịch (BR-42)
export interface ScheduleChangeInput {
  shopName: string;
  className: string;
  before: { day: string; startMin: number; endMin: number };
  /** null = buổi bị hủy. */
  after: { day: string; startMin: number; endMin: number; place?: string | null } | null;
  reason: string;
  replacement?: { day: string; startMin: number; endMin: number } | null;
}
const slotText = (s: { day: string; startMin: number; endMin: number }) => `${weekdayLabel(s.day)} ${dayLabel(s.day)} ${minToHm(s.startMin)}-${minToHm(s.endMin)}`;
export function scheduleChangeText(c: ScheduleChangeInput): string {
  const out = [`${c.shopName} thông báo lớp ${c.className}:`];
  if (c.after) {
    out.push(`Buổi học ${slotText(c.before)} chuyển sang ${slotText(c.after)}${c.after.place ? `, tại ${c.after.place}` : ''}.`);
  } else {
    out.push(`Nghỉ buổi học ${slotText(c.before)}.`);
    if (c.replacement) out.push(`Học bù vào ${slotText(c.replacement)}.`);
  }
  if (c.reason.trim()) out.push(`Lý do: ${c.reason.trim()}.`);
  out.push('Mong phụ huynh thông cảm và sắp xếp cho các em. Xin cảm ơn!');
  return out.join('\n');
}

/** Số ngày giữa hai ngày (b − a). */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
export { addDays };
