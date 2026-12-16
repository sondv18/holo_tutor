// SPDX-License-Identifier: GPL-3.0-or-later
// Thu chi, kiểm két, tiền công, báo cáo (docs/02-dac-ta.md mục 8, 10, 11). Tiền là số nguyên đồng.
import { z } from 'zod';
import { type PayMethod, PAY_METHODS } from './edu.ts';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(1_000_000_000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');

// ---------- thu chi
export const CASH_KINDS = ['in', 'out'] as const;
export type CashKind = (typeof CASH_KINDS)[number];
/** Nhóm gợi ý; người dùng gõ nhóm khác được. */
export const CASH_CATEGORIES: Record<CashKind, string[]> = {
  in: ['Bán giáo trình', 'Thu khác'],
  out: ['Mặt bằng', 'Điện nước', 'Giáo trình, tài liệu', 'Lương', 'Tạm ứng', 'Marketing', 'Nộp ngân hàng', 'Chi khác'],
};
export const CashEntryInput = z.object({
  kind: z.enum(CASH_KINDS),
  category: str(60).min(1, 'Chọn nhóm thu chi'),
  amount: money.min(1, 'Nhập số tiền'),
  method: z.enum(PAY_METHODS).default('cash'),
  note: str(300).default(''),
  day: day.optional(),
});
export interface CashEntryDto {
  id: string;
  day: string;
  kind: CashKind;
  category: string;
  amount: number;
  method: PayMethod;
  note: string;
  createdBy: string | null;
  createdAt: number;
}
export const CashCountInput = z.object({ day, counted: money, note: str(300).default('') });
export interface CashBookDto {
  day: string;
  /** Tồn đầu ngày = số kiểm két gần nhất trước ngày này (0 nếu chưa kiểm lần nào). */
  opening: number;
  openingFrom: string | null;
  /** Thu học phí tiền mặt − hoàn tiền mặt trong ngày. */
  feeCash: number;
  cashIn: number;
  cashOut: number;
  expected: number;
  count: { counted: number; expected: number; diff: number; note: string; by: string | null; at: number } | null;
  entries: CashEntryDto[];
  /** Ngoài tiền mặt: chuyển khoản, thẻ thu học phí trong ngày (để đối chiếu sao kê). */
  feeTransfer: number;
  feeCard: number;
  /** Phiếu thu, phiếu hoàn trong ngày. */
  payments: { code: string; kind: 'receipt' | 'refund'; studentName: string; method: PayMethod; amount: number; status: 'done' | 'void' }[];
}

// ---------- tiền công
export const PAYROLL_KINDS = ['bonus', 'penalty', 'advance', 'salary'] as const;
export type PayrollKind = (typeof PAYROLL_KINDS)[number];
export const PAYROLL_KIND_LABELS: Record<PayrollKind, string> = { bonus: 'Thưởng', penalty: 'Phạt', advance: 'Tạm ứng', salary: 'Lương cứng' };
/** Lương cứng mỗi tháng của nhân sự, áp dụng từ ngày `from`. Bảng tiền công chia theo số ngày của kỳ trong tháng. */
export const StaffSalaryInput = z.object({ amount: money, from: day });
export interface StaffSalaryDto {
  /** Mức đang áp dụng hôm nay (0 = không có lương cứng). */
  amount: number;
  history: { from: string; amount: number; by: string | null }[];
}

export const PayrollItemInput = z.object({
  staffId: z.string().min(1).max(64),
  day,
  kind: z.enum(PAYROLL_KINDS),
  amount: money.min(1, 'Nhập số tiền'),
  note: str(300).default(''),
});
export interface PayrollItemDto {
  id: string;
  staffId: string;
  staffName: string;
  day: string;
  kind: PayrollKind;
  amount: number;
  note: string;
  createdBy: string | null;
  createdAt: number;
}
export interface PayrollRowDto {
  staffId: string;
  name: string;
  /** BR-27: số buổi đã dạy, số phút, tiền dạy chốt theo buổi. */
  sessions: number;
  minutes: number;
  teachPay: number;
  bonus: number;
  penalty: number;
  advance: number;
  salary: number;
  /** BR-37: phí giới thiệu gia sư trừ vào tiền công. */
  referral: number;
  /** Còn nhận = tiền dạy + thưởng + lương cứng − phạt − tạm ứng − phí giới thiệu. */
  net: number;
}
export interface PayrollDto {
  from: string;
  to: string;
  rows: PayrollRowDto[];
  total: Omit<PayrollRowDto, 'staffId' | 'name'>;
  items: PayrollItemDto[];
  /** Kỳ đã chốt giao với khoảng đang xem. */
  closed: PayrollPeriodDto[];
}
export const PeriodInput = z.object({ from: day, to: day }).refine((p) => p.from <= p.to, { message: 'Ngày bắt đầu phải trước ngày kết thúc' });
export const ReopenInput = z.object({ reason: str(300).min(1, 'Nhập lý do mở chốt') });
export interface PayrollPeriodDto {
  id: string;
  from: string;
  to: string;
  status: 'closed' | 'reopened';
  closedBy: string | null;
  closedAt: number;
  reopenedBy: string | null;
  reopenedAt: number | null;
  reopenReason: string | null;
}

export function payrollNet(r: Pick<PayrollRowDto, 'teachPay' | 'bonus' | 'salary' | 'penalty' | 'advance'> & { referral?: number }): number {
  return r.teachPay + r.bonus + r.salary - r.penalty - r.advance - (r.referral ?? 0);
}

// ---------- báo cáo (mục 11)
export interface ReportDto {
  from: string;
  to: string;
  /** Tuyển sinh: ghi danh mới (không tính ghi danh do chuyển lớp), học sinh lần đầu ghi danh. */
  newEnrollments: number;
  newStudents: number;
  transfers: number;
  withdrawals: number;
  /** Chuyên cần: lượt có mặt + muộn trên tổng lượt điểm danh. */
  attendance: { total: number; present: number; late: number; excused: number; absent: number; rate: number };
  /** Tái đăng ký: học sinh có ghi danh kết thúc trong kỳ / trong số đó đã có ghi danh mới sau đó. */
  renewal: { ended: number; renewed: number; rate: number };
  /** Phải thu thuần (sau giảm giá, gồm ghi có) theo khóa. */
  byCourse: { courseId: string; name: string; enrollments: number; charged: number }[];
  charged: number;
  discount: number;
  collected: number;
  refunded: number;
  byMethod: Record<PayMethod, number>;
  byDay: { day: string; collected: number; refunded: number }[];
  /** Công nợ hiện tại (toàn bộ, không theo kỳ). */
  debtTotal: number;
  debtStudents: number;
  classes: { classId: string; code: string; name: string; enrolled: number; capacity: number; sessionsDone: number; totalSessions: number; attendanceRate: number }[];
  /** Số buổi thực học (có mặt + muộn) trong kỳ theo học sinh và học phí còn thiếu hiện tại. */
  students: { studentId: string; code: string; name: string; studied: number; excused: number; absent: number; balance: number }[];
  /** Phí giới thiệu gia sư lập trong kỳ: đã thu / chưa thu. */
  referral: { count: number; paid: number; open: number };
  teachers: { staffId: string; name: string; sessions: number; minutes: number; teachPay: number }[];
  cash: { kind: CashKind; category: string; amount: number }[];
  cashIn: number;
  cashOut: number;
}
