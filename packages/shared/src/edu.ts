// SPDX-License-Identifier: GPL-3.0-or-later
// Lõi giáo dục (docs/02-dac-ta.md): danh mục, lớp & buổi, học sinh, ghi danh, điểm danh, học phí.
// Tiền là số nguyên đồng; lịch học = ngày YYYY-MM-DD + phút trong ngày.
import { z } from 'zod';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(10_000_000_000);
const id = z.string().min(1).max(64);
const optId = z
  .string()
  .max(64)
  .nullish()
  .transform((v) => v || null);
export const DayStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');
const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ không hợp lệ (HH:MM)');
const reason = (msg: string) => str(300).min(1, msg);
const clientKey = z.string().min(8).max(64);

// ---------- thanh toán
export const PAY_METHODS = ['cash', 'transfer', 'card'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_METHOD_LABELS: Record<PayMethod, string> = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };

// ---------- danh mục
export const FEE_MODES = ['course', 'month', 'session'] as const;
export type FeeMode = (typeof FEE_MODES)[number];
export const FEE_MODE_LABELS: Record<FeeMode, string> = { course: 'Trọn khóa', month: 'Theo tháng', session: 'Theo buổi' };

export const BranchInput = z.object({ name: str(120).min(1, 'Nhập tên chi nhánh'), address: str(300).default(''), active: z.boolean().default(true) });
export interface BranchDto extends z.infer<typeof BranchInput> {
  id: string;
}

export const RoomInput = z.object({
  branchId: id,
  name: str(80).min(1, 'Nhập tên phòng'),
  capacity: z.number().int().min(0).max(1000).default(0),
  active: z.boolean().default(true),
});
export interface RoomDto extends z.infer<typeof RoomInput> {
  id: string;
  branchName: string;
}

export const CourseInput = z.object({
  code: str(30).default(''),
  name: str(120).min(1, 'Nhập tên môn học'),
  level: str(60).default(''),
  totalSessions: z.number().int().min(1, 'Số buổi tối thiểu 1').max(1000),
  sessionMinutes: z.number().int().min(10).max(600),
  feeMode: z.enum(FEE_MODES),
  fee: money,
  description: str(1000).default(''),
  active: z.boolean().default(true),
});
export interface CourseDto extends z.infer<typeof CourseInput> {
  id: string;
}

export const PAY_KINDS = ['session', 'hour'] as const;
export type PayKind = (typeof PAY_KINDS)[number];
export const StaffInput = z.object({
  name: str(80).min(1, 'Nhập tên'),
  phone: str(30).default(''),
  userId: optId,
  isTeacher: z.boolean().default(true),
  /** BR-27: tiền dạy theo buổi hoặc theo giờ. */
  payKind: z.enum(PAY_KINDS).default('session'),
  payRate: money.default(0),
  sort: z.number().int().min(0).max(100000).default(0),
  active: z.boolean().default(true),
});
export interface StaffDto extends z.infer<typeof StaffInput> {
  id: string;
}

// ---------- lớp & buổi
/** Lớp nhóm theo môn + khối, hay gia sư 1-1 tại nhà (BR-34). */
export const CLASS_KINDS = ['group', 'private'] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];
export const CLASS_KIND_LABELS: Record<ClassKind, string> = { group: 'Lớp nhóm', private: 'Gia sư 1-1' };
/** Ai thu học phí lớp gia sư: trung tâm thu rồi trả lương gia sư, hay phụ huynh trả thẳng gia sư (BR-35). */
export const PAY_FLOWS = ['center', 'direct'] as const;
export type PayFlow = (typeof PAY_FLOWS)[number];
export const PAY_FLOW_LABELS: Record<PayFlow, string> = { center: 'Phụ huynh đóng trung tâm', direct: 'Phụ huynh trả thẳng gia sư' };
export const GRADE_SUGGESTIONS = ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5', 'Lớp 6', 'Lớp 7', 'Lớp 8', 'Lớp 9', 'Lớp 10', 'Lớp 11', 'Lớp 12', 'Ôn thi vào 10', 'Ôn thi đại học'];
export const PatternItem = z.object({ weekday: z.number().int().min(1).max(7), start: hm });
export type PatternItem = z.infer<typeof PatternItem>;
export const CLASS_STATUSES = ['planned', 'open', 'finished', 'cancelled'] as const;
export type ClassStatus = (typeof CLASS_STATUSES)[number];
export const ClassInput = z.object({
  code: str(30).min(1, 'Nhập mã lớp'),
  name: str(120).min(1, 'Nhập tên lớp'),
  courseId: id,
  branchId: id,
  roomId: optId,
  teacherId: optId,
  capacity: z.number().int().min(1).max(1000),
  startDay: DayStr,
  totalSessions: z.number().int().min(1).max(1000),
  sessionMinutes: z.number().int().min(10).max(600),
  feeMode: z.enum(FEE_MODES),
  fee: money,
  /** Đơn giá dạy riêng của lớp; null = theo giáo viên. */
  teacherRate: money.nullish().transform((v) => (v === undefined ? null : v)),
  pattern: z.array(PatternItem).max(14).default([]),
  status: z.enum(['planned', 'open', 'finished']).default('open'),
  note: str(1000).default(''),
  kind: z.enum(CLASS_KINDS).default('group'),
  /** Khối / lớp của học sinh, vd. Lớp 9. */
  grade: str(40).default(''),
  /** Địa chỉ dạy tại nhà (gia sư 1-1, bắt buộc). */
  address: str(300).default(''),
  payFlow: z.enum(PAY_FLOWS).default('center'),
  /** BR-36: % học phí tháng đầu trung tâm thu của gia sư (0 = không thu). */
  referralPercent: z.number().int().min(0).max(100).default(0),
});
export interface ClassDto extends Omit<z.infer<typeof ClassInput>, 'status'> {
  id: string;
  status: ClassStatus;
  courseName: string;
  branchName: string;
  roomName: string | null;
  teacherName: string | null;
  /** Sĩ số đang chiếm chỗ (đang học + bảo lưu). */
  enrolled: number;
  sessionsDone: number;
  sessionsPlanned: number;
  cancelReason: string | null;
  /** Học sinh đang học (lớp gia sư 1-1 hiện tên học sinh). */
  studentNames: string[];
}

export const SESSION_STATUSES = ['scheduled', 'done', 'cancelled'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export type SessionKind = 'regular' | 'extra' | 'makeup';
export interface SessionDto {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  courseId: string;
  branchId: string;
  seq: number;
  day: string;
  startMin: number;
  endMin: number;
  roomId: string | null;
  roomName: string | null;
  teacherId: string | null;
  teacherName: string | null;
  kind: SessionKind;
  status: SessionStatus;
  content: string;
  homework: string;
  teacherPay: number;
  cancelReason: string | null;
  /** Số lượt đã điểm danh có mặt / muộn. */
  present: number;
  marked: number;
}
export const GenerateInput = z.object({ replace: z.boolean().default(false) });
export const SessionEditInput = z.object({
  day: DayStr,
  start: hm,
  minutes: z.number().int().min(10).max(600),
  roomId: optId,
  teacherId: optId,
  reason: reason('Nhập lý do đổi lịch'),
});
export const SessionCancelInput = z.object({ reason: reason('Nhập lý do hủy buổi'), addReplacement: z.boolean().default(false) });
export const SessionAddInput = z.object({
  day: DayStr,
  start: hm,
  minutes: z.number().int().min(10).max(600),
  roomId: optId,
  teacherId: optId,
  kind: z.enum(['extra', 'makeup']).default('extra'),
});
export const ClassCancelInput = z.object({ reason: reason('Nhập lý do hủy lớp') });

export const ATT_STATUSES = ['present', 'late', 'excused', 'absent'] as const;
export type AttStatus = (typeof ATT_STATUSES)[number];
export const ATT_LABELS: Record<AttStatus, string> = { present: 'Có mặt', late: 'Muộn', excused: 'Vắng có phép', absent: 'Vắng không phép' };
export const AttendanceInput = z.object({
  items: z
    .array(z.object({ studentId: id, status: z.enum(ATT_STATUSES), note: str(500).default('') }))
    .max(500),
  content: str(2000).default(''),
  homework: str(2000).default(''),
});
export const MakeupInput = z.object({ attendanceId: id });
export interface RosterItemDto {
  studentId: string;
  studentCode: string;
  studentName: string;
  enrollmentId: string;
  status: AttStatus | null;
  note: string;
  attendanceId: string | null;
  /** Học bù cho buổi vắng (id điểm danh gốc). */
  makeupOf: string | null;
  makeupInfo: string | null;
  remaining: number | null;
}
export interface SessionDetailDto extends SessionDto {
  roster: RosterItemDto[];
  canMark: boolean;
  locked: boolean;
}

// ---------- học sinh
export const STUDENT_STATUSES = ['lead', 'active', 'inactive'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = { lead: 'Tiềm năng', active: 'Đang học', inactive: 'Ngừng học' };
const phone = str(20)
  .default('')
  .transform((v) => v.replace(/[^\d+]/g, ''));
export const StudentInput = z.object({
  name: str(100).min(1, 'Nhập họ tên học sinh'),
  birthDay: z.union([DayStr, z.literal('')]).default(''),
  phone,
  email: str(120).default(''),
  school: str(120).default(''),
  parentName: str(100).default(''),
  parentRelation: str(40).default(''),
  parentPhone: phone,
  branchId: optId,
  source: str(80).default(''),
  level: str(60).default(''),
  /** Khối / lớp đang học ở trường. */
  grade: str(40).default(''),
  address: str(300).default(''),
  status: z.enum(STUDENT_STATUSES).default('lead'),
  note: str(1000).default(''),
});
export interface StudentDto extends z.infer<typeof StudentInput> {
  id: string;
  code: string;
  /** Công nợ: dương = còn nợ, âm = đang dư. */
  balance: number;
  activeClasses: string[];
  createdAt: number;
}
export const TEST_KINDS = ['placement', 'quiz', 'midterm', 'final'] as const;
export type TestKind = (typeof TEST_KINDS)[number];
export const TEST_KIND_LABELS: Record<TestKind, string> = { placement: 'Đầu vào', quiz: 'Kiểm tra', midterm: 'Giữa kỳ', final: 'Cuối kỳ' };
export const TestInput = z.object({
  day: DayStr,
  kind: z.enum(TEST_KINDS),
  classId: optId,
  score: z.number().min(0).max(10000).nullish(),
  maxScore: z.number().min(0).max(10000).nullish(),
  resultLevel: str(60).default(''),
  comment: str(1000).default(''),
});

// ---------- ghi danh
export const ENROLL_STATUSES = ['active', 'reserved', 'transferred', 'withdrawn', 'completed'] as const;
export type EnrollStatus = (typeof ENROLL_STATUSES)[number];
export const ENROLL_STATUS_LABELS: Record<EnrollStatus, string> = {
  active: 'Đang học',
  reserved: 'Bảo lưu',
  transferred: 'Đã chuyển lớp',
  withdrawn: 'Thôi học',
  completed: 'Hoàn thành',
};
export const EnrollInput = z.object({
  clientKey,
  studentId: id,
  classId: id,
  startDay: DayStr.optional(),
  /** Trọn khóa: số buổi tính phí (mặc định số buổi còn lại, BR-10). Theo buổi: số buổi mua trước (0 = trả sau). */
  sessions: z.number().int().min(0).max(1000).optional(),
  discount: money.default(0),
  discountReason: str(300).default(''),
  note: str(500).default(''),
  /** BR-39: học thử, không lập học phí. */
  trial: z.boolean().default(false),
});
/** BR-39: chuyển học thử thành chính thức. */
export const ConvertTrialInput = z.object({
  sessions: z.number().int().min(0).max(1000).optional(),
  discount: money.default(0),
  discountReason: str(300).default(''),
});
export const ReserveInput = z.object({ from: DayStr, until: DayStr, reason: reason('Nhập lý do bảo lưu') }).refine((v) => v.from <= v.until, {
  message: 'Ngày bắt đầu phải trước ngày kết thúc',
});
export const ResumeInput = z.object({ day: DayStr.optional() });
export const TransferInput = z.object({ clientKey, toClassId: id, day: DayStr, reason: reason('Nhập lý do chuyển lớp') });
export const WithdrawInput = z.object({ day: DayStr, reason: reason('Nhập lý do thôi học') });
export interface EnrollmentDto {
  id: string;
  code: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  classId: string;
  classCode: string;
  className: string;
  feeMode: FeeMode;
  unitPrice: number;
  sessions: number;
  used: number;
  /** Buổi còn lại (trọn khóa / gói buổi); null với học phí tháng. */
  remaining: number | null;
  /** Giá trị buổi còn lại, dùng khi chuyển lớp / thôi học. */
  remainingValue: number;
  startDay: string;
  endDay: string | null;
  status: EnrollStatus;
  reserveFrom: string | null;
  reserveUntil: string | null;
  fromEnrollmentId: string | null;
  toEnrollmentId: string | null;
  endReason: string | null;
  attendance: { present: number; late: number; excused: number; absent: number };
  /** Buổi vắng có phép chưa học bù. */
  makeupDue: number;
  /** BR-39: đang học thử; số buổi học thử đã dùng (miễn phí). */
  trial: boolean;
  freeSessions: number;
  createdAt: number;
}

// ---------- học phí
export const CHARGE_KINDS = ['course', 'month', 'session', 'adjust', 'credit'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];
export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = {
  course: 'Học phí trọn khóa',
  month: 'Học phí tháng',
  session: 'Học phí buổi',
  adjust: 'Điều chỉnh',
  credit: 'Ghi có hoàn phí',
};
export const MonthlyInput = z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ không hợp lệ (YYYY-MM)'), classId: optId });
export const AdjustInput = z.object({
  studentId: id,
  enrollmentId: optId,
  amount: z
    .number()
    .int()
    .min(-10_000_000_000)
    .max(10_000_000_000)
    .refine((v) => v !== 0, 'Nhập số tiền'),
  reason: reason('Nhập lý do điều chỉnh'),
});
export const VoidInput = z.object({ reason: reason('Nhập lý do hủy') });
export const ReceiptInput = z.object({
  clientKey,
  studentId: id,
  enrollmentId: optId,
  amount: money.min(1, 'Nhập số tiền'),
  method: z.enum(PAY_METHODS).default('cash'),
  note: str(300).default(''),
});
export const RefundInput = z.object({
  clientKey,
  studentId: id,
  amount: money.min(1, 'Nhập số tiền'),
  method: z.enum(PAY_METHODS).default('cash'),
  reason: reason('Nhập lý do hoàn tiền'),
});
export interface ChargeDto {
  id: string;
  studentId: string;
  enrollmentId: string | null;
  enrollmentCode: string | null;
  className: string | null;
  kind: ChargeKind;
  period: string | null;
  sessions: number;
  amount: number;
  discount: number;
  discountReason: string;
  net: number;
  note: string;
  day: string;
  status: 'open' | 'void';
  voidReason: string | null;
  createdBy: string | null;
  createdAt: number;
}
export interface PaymentDto {
  id: string;
  code: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  kind: 'receipt' | 'refund';
  day: string;
  method: PayMethod;
  amount: number;
  note: string;
  status: 'done' | 'void';
  voidReason: string | null;
  createdBy: string | null;
  createdAt: number;
}
export interface StudentDetailDto {
  student: StudentDto;
  enrollments: EnrollmentDto[];
  charges: ChargeDto[];
  payments: PaymentDto[];
  tests: { id: string; day: string; kind: TestKind; className: string | null; score: number | null; maxScore: number | null; resultLevel: string; comment: string; createdBy: string | null }[];
  attendance: { id: string; day: string; startMin: number; classCode: string; status: AttStatus; note: string; makeupOf: string | null; madeUp: boolean }[];
  totals: { charged: number; paid: number; refunded: number; balance: number };
}
export interface DebtRowDto {
  studentId: string;
  code: string;
  name: string;
  phone: string;
  parentPhone: string;
  charged: number;
  paid: number;
  refunded: number;
  balance: number;
}

// ---------- chính sách
export const PolicySchema = z.object({
  /** BR-13: vắng không phép vẫn trừ buổi. */
  absentCounts: z.boolean().default(true),
  /** BR-17: tỷ lệ hoàn (%) giá trị buổi còn lại khi học sinh thôi học. */
  refundPercent: z.number().int().min(0).max(100).default(100),
  /** BR-23: giảm giá tối đa (%) không cần quyền quản lý. */
  maxDiscountPercent: z.number().int().min(0).max(100).default(10),
  /** BR-03: ngày nghỉ lễ, bỏ qua khi sinh lịch. */
  holidays: z.array(DayStr).max(366).default([]),
  /** BR-38: học phí tháng thu trước (đầu tháng) hay trả sau (cuối tháng). */
  monthBilling: z.enum(['prepaid', 'postpaid']).default('prepaid'),
  /** BR-38: số buổi nghỉ có phép tối đa được giảm trừ mỗi tháng (0 = không giảm). */
  excusedDeductMax: z.number().int().min(0).max(31).default(2),
  /** BR-39: số buổi học thử miễn phí. */
  trialSessions: z.number().int().min(1).max(10).default(1),
  /** BR-36: % phí giới thiệu gia sư mặc định cho lớp gia sư mới. */
  referralPercent: z.number().int().min(0).max(100).default(30),
});
export type Policy = z.infer<typeof PolicySchema>;

// ---------- hàm thuần (dùng chung server, giao diện, test)
/** Ngày yyyy-mm-dd theo múi giờ (không phụ thuộc múi giờ của máy). */
export function dayOf(ms: number, timeZone?: string): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const get = (k: string) => p.find((x) => x.type === k)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export const hmToMin = (s: string): number => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const minToHm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Thứ trong tuần: 1 = thứ Hai … 7 = Chủ nhật. */
export function weekdayOf(day: string): number {
  const w = new Date(`${day}T00:00:00Z`).getUTCDay();
  return w === 0 ? 7 : w;
}
/** Hai khoảng giờ [a1,a2) và [b1,b2) có giao nhau không (BR-01/02). Chạm mép không tính trùng. */
export const overlaps = (a1: number, a2: number, b1: number, b2: number): boolean => a1 < b2 && b1 < a2;
/** Ngày đầu / cuối của kỳ YYYY-MM. */
export function monthRange(period: string): [string, string] {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${period}-01`, `${period}-${String(last).padStart(2, '0')}`];
}
/**
 * BR-03: ngày giờ các buổi theo mẫu tuần, từ ngày bắt đầu đến đủ `count` buổi, bỏ ngày nghỉ lễ.
 * Không có mẫu thì trả rỗng. Giới hạn 3 năm để không lặp vô hạn.
 */
export function planDates(startDay: string, pattern: PatternItem[], count: number, minutes: number, holidays: string[] = []): { day: string; startMin: number; endMin: number }[] {
  const out: { day: string; startMin: number; endMin: number }[] = [];
  if (!pattern.length || count <= 0) return out;
  const skip = new Set(holidays);
  const sorted = [...pattern].sort((a, b) => a.weekday - b.weekday || hmToMin(a.start) - hmToMin(b.start));
  for (let d = startDay, i = 0; out.length < count && i < 366 * 3; d = addDays(d, 1), i++) {
    if (skip.has(d)) continue;
    const wd = weekdayOf(d);
    for (const p of sorted) {
      if (p.weekday !== wd || out.length >= count) continue;
      const s = hmToMin(p.start);
      out.push({ day: d, startMin: s, endMin: s + minutes });
    }
  }
  return out;
}
/** Chia tiền theo tỷ lệ, làm tròn đến đồng. */
export const prorate = (amount: number, part: number, whole: number): number => (whole <= 0 ? 0 : Math.round((amount * part) / whole));
