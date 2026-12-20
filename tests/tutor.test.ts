// SPDX-License-Identifier: GPL-3.0-or-later
// Phần riêng HOLO Tutor theo mã quy tắc BR-34..BR-42 trong docs/02-dac-ta.md mục 14.
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, excusedDeduction, feeNoticeText, firstMonthBase, prevPeriod, progressText, scheduleChangeText, sessionReportText, type FeeNoticeDto } from '@tutor/shared';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';

let t: TestApp;
let owner: Client;
let clock = 0;
let branch = '';
const teacher: Record<string, string> = {};
const course: Record<string, string> = {};

const setDay = (d: string) => {
  clock = Date.parse(`${d}T02:00:00Z`);
};
const key = () => randomUUID();

async function privateClass(code: string, body: Record<string, unknown> = {}) {
  return owner.ok('POST', '/classes', {
    code,
    name: `Gia sư ${code}`,
    courseId: course.math,
    branchId: branch,
    teacherId: teacher.an,
    capacity: 5,
    startDay: '2026-12-14',
    totalSessions: 40,
    sessionMinutes: 90,
    feeMode: 'session',
    fee: 200_000,
    kind: 'private',
    grade: 'Lớp 9',
    address: '12 Lê Lợi',
    referralPercent: 30,
    pattern: [
      { weekday: 1, start: '19:00' },
      { weekday: 3, start: '19:00' },
    ],
    ...body,
  });
}
async function groupClass(code: string, body: Record<string, unknown> = {}) {
  return owner.ok('POST', '/classes', {
    code,
    name: `Nhóm ${code}`,
    courseId: course.math,
    branchId: branch,
    teacherId: teacher.binh,
    capacity: 10,
    startDay: '2026-12-01',
    totalSessions: 30,
    sessionMinutes: 90,
    feeMode: 'month',
    fee: 1_200_000,
    pattern: [
      { weekday: 2, start: '18:00' },
      { weekday: 4, start: '18:00' },
    ],
    ...body,
  });
}
const student = async (name: string) => owner.ok('POST', '/students', { name, parentName: `PH ${name}`, parentPhone: '0912345678', grade: 'Lớp 9' });
const enroll = (studentId: string, classId: string, extra: Record<string, unknown> = {}) => owner.req('POST', '/enrollments', { clientKey: key(), studentId, classId, ...extra });
const sessionsOf = async (classId: string) => owner.ok('GET', `/sessions?from=2026-01-01&to=2028-12-31&classId=${classId}`);
const mark = (sessionId: string, items: { studentId: string; status: string; note?: string }[]) => owner.req('PUT', `/sessions/${sessionId}/attendance`, { items });
const detail = (id: string) => owner.ok('GET', `/students/${id}`);
const referrals = (classId: string) => owner.ok('GET', `/referrals?classId=${classId}`);

beforeEach(async () => {
  setDay('2026-12-14');
  t = await makeApp();
  (t.ctx.opts as { now?: () => number }).now = () => clock++;
  owner = await setupOwner(t.app);
  await owner.ok('PUT', '/shop', { name: 'Lớp thầy Hùng', timezone: 'Asia/Ho_Chi_Minh', phone: '0909000111' });
  branch = (await owner.ok('GET', '/branches'))[0].id;
  teacher.an = (await owner.ok('POST', '/staff', { name: 'Cô An', payKind: 'session', payRate: 150_000 })).id;
  teacher.binh = (await owner.ok('POST', '/staff', { name: 'Thầy Bình', payKind: 'session', payRate: 250_000 })).id;
  course.math = (await owner.ok('POST', '/courses', { name: 'Toán', level: 'THCS', totalSessions: 40, sessionMinutes: 90, feeMode: 'session', fee: 200_000 })).id;
});
afterEach(async () => {
  await t.app.close();
});

describe('lớp gia sư 1-1', () => {
  it('BR-34 lớp gia sư bắt buộc địa chỉ, sĩ số luôn là 1', async () => {
    const r = await owner.req('POST', '/classes', { code: 'X', name: 'X', courseId: course.math, branchId: branch, capacity: 3, startDay: '2026-12-14', totalSessions: 10, sessionMinutes: 90, feeMode: 'session', fee: 1, kind: 'private' });
    expect(r.statusCode).toBe(422);
    const c = await privateClass('GS1');
    expect(c.capacity).toBe(1);
    expect(c.kind).toBe('private');
    const a = await student('Minh');
    const b = await student('Lan');
    expect((await enroll(a.id, c.id)).statusCode).toBe(200);
    const r2 = await enroll(b.id, c.id);
    expect(r2.statusCode).toBe(409);
    expect(r2.json().code).toBe('CLASS_FULL');
    // lớp nhóm không có phí giới thiệu, luôn thu qua trung tâm
    const g = await groupClass('N1', { payFlow: 'direct', referralPercent: 50 });
    expect(g.payFlow).toBe('center');
    expect(g.referralPercent).toBe(0);
  });

  it('BR-34 gia sư dạy tại nhà vẫn bị chặn trùng giờ (BR-02)', async () => {
    const c = await privateClass('GS1');
    await owner.ok('POST', `/classes/${c.id}/generate`, {});
    const g = await groupClass('N1', { teacherId: teacher.an, startDay: '2026-12-14', pattern: [{ weekday: 1, start: '19:30' }] });
    const r = await owner.req('POST', `/classes/${g.id}/generate`, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('TEACHER_CONFLICT');
  });

  it('BR-35 phụ huynh trả thẳng gia sư: không lập học phí, không tính tiền dạy', async () => {
    const c = await privateClass('GS1', { payFlow: 'direct' });
    await owner.ok('POST', `/classes/${c.id}/generate`, {});
    const a = await student('Minh');
    expect((await enroll(a.id, c.id)).statusCode).toBe(200);
    const s = (await sessionsOf(c.id))[0];
    expect((await mark(s.id, [{ studentId: a.id, status: 'present' }])).statusCode).toBe(200);
    const d = await detail(a.id);
    expect(d.charges).toHaveLength(0);
    expect(d.totals.balance).toBe(0);
    const ss = await owner.ok('GET', `/sessions/${s.id}`);
    expect(ss.teacherPay).toBe(0);
    // vẫn có phí giới thiệu của gia sư
    expect((await referrals(c.id))[0].amount).toBe(600_000);
  });
});

describe('phí giới thiệu gia sư', () => {
  it('BR-36 báo cáo tính phí giới thiệu theo ngày giờ trung tâm (lập lúc 6:30 sáng giờ VN vẫn thuộc hôm đó)', async () => {
    const c = await privateClass('GS0');
    const a = await student('Sớm');
    clock = Date.parse('2026-12-14T23:30:00Z'); // 06:30 ngày 15/12 giờ Việt Nam
    expect((await enroll(a.id, c.id)).statusCode).toBe(200);
    expect(await referrals(c.id)).toHaveLength(1);
    expect((await owner.ok('GET', '/reports?from=2026-12-15&to=2026-12-15')).referral.count).toBe(1);
    expect((await owner.ok('GET', '/reports?from=2026-12-14&to=2026-12-14')).referral.count).toBe(0);
  });
  it('BR-36 tự lập % học phí tháng đầu khi có học sinh học chính thức, không lập trùng', async () => {
    const c = await privateClass('GS1');
    expect(await referrals(c.id)).toHaveLength(0);
    const a = await student('Minh');
    await enroll(a.id, c.id, { startDay: '2026-12-14' });
    const r = await referrals(c.id);
    // Thứ 2 + thứ 4 từ 14/12 đến trước 14/01: 10 buổi × 200.000 = 2.000.000; 30% = 600.000
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ baseAmount: 2_000_000, percent: 30, amount: 600_000, status: 'open', staffId: teacher.an });
    // Sửa lớp không đổi gia sư: không lập thêm
    await owner.ok('PUT', `/classes/${c.id}`, { ...c, note: 'sửa' });
    expect(await referrals(c.id)).toHaveLength(1);
  });

  it('BR-36 đổi gia sư: khoản chưa thu của gia sư cũ tự hủy, lập khoản cho gia sư mới', async () => {
    const c = await privateClass('GS1');
    const a = await student('Minh');
    await enroll(a.id, c.id);
    await owner.ok('PUT', `/classes/${c.id}`, { ...c, teacherId: teacher.binh });
    const r = await referrals(c.id);
    expect(r.find((x: any) => x.staffId === teacher.an).status).toBe('void');
    expect(r.find((x: any) => x.staffId === teacher.binh).status).toBe('open');
  });

  it('BR-36 lớp tháng: phí giới thiệu = % học phí tháng; học thử chưa lập', async () => {
    const c = await privateClass('GS2', { feeMode: 'month', fee: 2_400_000, referralPercent: 50 });
    const a = await student('Minh');
    await enroll(a.id, c.id, { trial: true });
    expect(await referrals(c.id)).toHaveLength(0);
    const e = (await detail(a.id)).enrollments[0];
    await owner.ok('POST', `/enrollments/${e.id}/convert`, {});
    expect((await referrals(c.id))[0].amount).toBe(1_200_000);
  });

  it('BR-37 thu tiền mặt vào sổ quỹ, gửi lại không thu hai lần; hủy thì bỏ phiếu thu chi', async () => {
    const c = await privateClass('GS1');
    const a = await student('Minh');
    await enroll(a.id, c.id);
    const r = (await referrals(c.id))[0];
    const k = key();
    const p1 = await owner.ok('POST', `/referrals/${r.id}/pay`, { clientKey: k, method: 'cash' });
    const p2 = await owner.ok('POST', `/referrals/${r.id}/pay`, { clientKey: k, method: 'cash' });
    expect(p1.status).toBe('paid');
    expect(p2.id).toBe(p1.id);
    const again = await owner.req('POST', `/referrals/${r.id}/pay`, { clientKey: key(), method: 'cash' });
    expect(again.statusCode).toBe(409);
    const book = await owner.ok('GET', '/cash?day=2026-12-14');
    expect(book.cashIn).toBe(600_000);
    await owner.ok('POST', `/referrals/${r.id}/void`, { reason: 'Nhập nhầm' });
    expect((await owner.ok('GET', '/cash?day=2026-12-14')).cashIn).toBe(0);
  });

  it('BR-37 trừ vào tiền công: bảng tiền công trừ phí giới thiệu; kỳ đã chốt thì không thu được', async () => {
    const c = await privateClass('GS1');
    const a = await student('Minh');
    await enroll(a.id, c.id);
    const r = (await referrals(c.id))[0];
    await owner.ok('POST', `/referrals/${r.id}/pay`, { clientKey: key(), method: 'payroll' });
    const p = await owner.ok('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    const row = p.rows.find((x: any) => x.staffId === teacher.an);
    expect(row.referral).toBe(600_000);
    expect(row.net).toBe(-600_000);
    // Lớp khác, kỳ đã chốt
    const c2 = await privateClass('GS2', { teacherId: teacher.binh, pattern: [{ weekday: 5, start: '19:00' }] });
    const b = await student('Lan');
    await enroll(b.id, c2.id);
    await owner.ok('POST', '/payroll/periods', { from: '2026-12-01', to: '2026-12-31' });
    const r2 = (await referrals(c2.id))[0];
    const res = await owner.req('POST', `/referrals/${r2.id}/pay`, { clientKey: key(), method: 'payroll' });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('PERIOD_CLOSED');
  });
});

describe('học phí tháng, học thử', () => {
  it('BR-38 thu trước: giảm trừ buổi nghỉ có phép chưa bù của tháng trước, tối đa theo Cài đặt', async () => {
    await owner.ok('PUT', '/policy', { excusedDeductMax: 2 });
    const g = await groupClass('N1');
    await owner.ok('POST', `/classes/${g.id}/generate`, {});
    const a = await student('Minh');
    setDay('2026-12-01');
    await enroll(a.id, g.id, { startDay: '2026-12-01' });
    setDay('2026-12-10');
    const ss = await sessionsOf(g.id);
    for (const d of ['2026-12-03', '2026-12-08', '2026-12-10']) {
      const s = ss.find((x: any) => x.day === d);
      expect((await mark(s.id, [{ studentId: a.id, status: 'excused' }])).statusCode).toBe(200);
    }
    setDay('2027-01-02');
    await owner.ok('POST', '/fees/monthly', { period: '2027-01' });
    const jan = (await detail(a.id)).charges.find((c: any) => c.period === '2027-01');
    // Tháng 12 có 10 buổi; 3 buổi nghỉ có phép, giảm tối đa 2 → 1.200.000 × 2 / 10
    expect(jan.amount).toBe(1_200_000);
    expect(jan.discount).toBe(240_000);
    expect(jan.discountReason).toContain('2 buổi nghỉ có phép');
  });

  it('BR-38 tắt giảm trừ (0) thì không giảm; trả sau không lập lúc ghi danh', async () => {
    await owner.ok('PUT', '/policy', { excusedDeductMax: 0, monthBilling: 'postpaid' });
    const g = await groupClass('N1');
    await owner.ok('POST', `/classes/${g.id}/generate`, {});
    const a = await student('Minh');
    setDay('2026-12-01');
    await enroll(a.id, g.id, { startDay: '2026-12-01' });
    expect((await detail(a.id)).charges).toHaveLength(0);
    setDay('2026-12-10');
    const s = (await sessionsOf(g.id)).find((x: any) => x.day === '2026-12-08');
    await mark(s.id, [{ studentId: a.id, status: 'excused' }]);
    setDay('2026-12-31');
    await owner.ok('POST', '/fees/monthly', { period: '2026-12' });
    const dec = (await detail(a.id)).charges.find((c: any) => c.period === '2026-12');
    expect(dec.discount).toBe(0);
    expect(dec.net).toBe(1_200_000);
  });

  it('BR-39 học thử không lập học phí; hết buổi thử thì không còn trong danh sách; chuyển chính thức lập học phí, buổi thử miễn phí', async () => {
    const g = await groupClass('N1', { feeMode: 'session', fee: 150_000, startDay: '2026-12-14', pattern: [{ weekday: 1, start: '18:00' }] });
    await owner.ok('POST', `/classes/${g.id}/generate`, {});
    const a = await student('Minh');
    const e = (await enroll(a.id, g.id, { trial: true })).json();
    expect(e.trial).toBe(true);
    expect(e.sessions).toBe(1);
    expect((await detail(a.id)).charges).toHaveLength(0);
    const ss = await sessionsOf(g.id);
    await mark(ss[0].id, [{ studentId: a.id, status: 'present' }]);
    setDay('2026-12-21');
    const s2 = await owner.ok('GET', `/sessions/${ss[1].id}`);
    expect(s2.roster.find((r: any) => r.studentId === a.id)).toBeUndefined();
    const conv = await owner.ok('POST', `/enrollments/${e.id}/convert`, { sessions: 8 });
    expect(conv.trial).toBe(false);
    expect(conv.freeSessions).toBe(1);
    expect(conv.used).toBe(0);
    expect(conv.remaining).toBe(8);
    const d = await detail(a.id);
    expect(d.charges).toHaveLength(1);
    expect(d.charges[0].net).toBe(1_200_000);
    await mark(ss[1].id, [{ studentId: a.id, status: 'present' }]);
    expect((await detail(a.id)).enrollments[0].remaining).toBe(7);
    // chuyển lần nữa bị chặn
    expect((await owner.req('POST', `/enrollments/${e.id}/convert`, {})).statusCode).toBe(409);
  });

  it('BR-16 học theo buổi thực học trả sau (0 buổi mua trước): mỗi buổi có mặt lập một khoản, buổi phép không tính', async () => {
    const g = await groupClass('N1', { feeMode: 'session', fee: 150_000, startDay: '2026-12-14', pattern: [{ weekday: 1, start: '18:00' }] });
    await owner.ok('POST', `/classes/${g.id}/generate`, {});
    const a = await student('Minh');
    const b = await student('Lan');
    await enroll(a.id, g.id, { sessions: 0 });
    await enroll(b.id, g.id, { sessions: 0 });
    const ss = await sessionsOf(g.id);
    await mark(ss[0].id, [
      { studentId: a.id, status: 'present' },
      { studentId: b.id, status: 'excused' },
    ]);
    expect((await detail(a.id)).totals.balance).toBe(150_000);
    expect((await detail(b.id)).totals.balance).toBe(0);
  });
});

describe('phiếu báo, tin nhắn phụ huynh', () => {
  it('BR-40 phiếu báo học phí: dòng của kỳ + nợ cũ = tổng cần đóng; ghi nhật ký gửi', async () => {
    const g = await groupClass('N1');
    await owner.ok('POST', `/classes/${g.id}/generate`, {});
    const a = await student('Minh');
    setDay('2026-12-01');
    await enroll(a.id, g.id, { startDay: '2026-12-01' });
    await owner.ok('POST', '/fees/receipts', { clientKey: key(), studentId: a.id, amount: 1_000_000, method: 'cash' });
    setDay('2027-01-02');
    await owner.ok('POST', '/fees/monthly', { period: '2027-01' });
    const n = await owner.ok('GET', `/students/${a.id}/notice?period=2027-01`);
    expect(n.lines).toHaveLength(1);
    expect(n.lines[0].net).toBe(1_200_000);
    expect(n.previous).toBe(200_000);
    expect(n.due).toBe(1_400_000);
    expect(n.transferNote).toBe(`HP ${a.code} 012027`);
    const txt = feeNoticeText(n);
    expect(txt).toContain('Tổng cần đóng: 1.400.000đ');
    expect(txt).toContain('Nợ kỳ trước: 200.000đ');
    const list = await owner.ok('GET', '/notices?period=2027-01');
    expect(list.find((x: any) => x.studentId === a.id).sentAt).toBeNull();
    const after = await owner.ok('POST', `/students/${a.id}/notice`, { period: '2027-01', channel: 'copy' });
    expect(after.sent).toHaveLength(1);
    expect((await owner.ok('GET', '/notices?period=2027-01')).find((x: any) => x.studentId === a.id).sentAt).not.toBeNull();
  });

  it('BR-40 phụ huynh đóng đủ thì tin nhắn cảm ơn, không ghi số cần đóng', () => {
    const n: FeeNoticeDto = {
      period: '2026-12',
      shopName: 'Lớp cô Hoa',
      shopPhone: '',
      student: { id: 'x', code: 'HS00001', name: 'Minh', parentName: '', parentPhone: '', grade: '' },
      lines: [{ label: 'Học phí tháng N1', sessions: 8, amount: 800_000, discount: 0, discountReason: '', net: 800_000 }],
      previous: -800_000,
      due: 0,
      attendance: { present: 8, late: 0, excused: 0, absent: 0 },
      bank: { bin: '970436', accountNo: '0123', accountName: 'NGUYEN HOA' },
      transferNote: 'HP HS00001 122026',
      sent: [],
    };
    const s = feeNoticeText(n);
    expect(s).toContain('đã đóng đủ');
    expect(s).not.toContain('Chuyển khoản');
    expect(s).toContain('Tiền thừa kỳ trước: 800.000đ');
  });

  it('BR-41 nhận xét buổi học và kết quả học tập gửi phụ huynh', () => {
    const s = sessionReportText({ shopName: 'Lớp cô Hoa', studentName: 'Minh', className: 'Toán 9', day: '2026-12-14', startMin: 1140, status: 'late', content: 'Phương trình bậc hai', homework: 'Bài 1-5', note: 'Cần tập trung hơn' });
    expect(s).toContain('Thứ 2 14/12/2026 lúc 19:00');
    expect(s).toContain('Chuyên cần: đi muộn');
    expect(s).toContain('Bài tập về nhà: Bài 1-5');
    expect(s).toContain('Nhận xét: Cần tập trung hơn');
    const p = progressText({
      shopName: 'Lớp cô Hoa',
      studentName: 'Minh',
      from: '2026-12-01',
      to: '2026-12-31',
      attendance: [
        { day: '2026-12-02', status: 'present', note: 'Tốt', classCode: 'N1' },
        { day: '2026-12-04', status: 'excused', note: '', classCode: 'N1' },
        { day: '2025-12-04', status: 'absent', note: '', classCode: 'N1' },
      ],
      tests: [{ day: '2026-12-20', kindLabel: 'Kiểm tra', score: 8.5, maxScore: 10, comment: 'Khá' }],
    });
    expect(p).toContain('học 1 buổi, nghỉ có phép 1, nghỉ không phép 0');
    expect(p).toContain('Kiểm tra 20/12/2026: 8.5/10. Khá');
    expect(p).toContain('02/12/2026: Tốt');
  });

  it('BR-42 thông báo đổi lịch và nghỉ buổi cho phụ huynh', () => {
    const moved = scheduleChangeText({ shopName: 'Lớp cô Hoa', className: 'Toán 9', before: { day: '2026-12-14', startMin: 1140, endMin: 1230 }, after: { day: '2026-12-15', startMin: 1080, endMin: 1170 }, reason: 'Cô bận họp' });
    expect(moved).toContain('Thứ 2 14/12/2026 19:00-20:30 chuyển sang Thứ 3 15/12/2026 18:00-19:30');
    expect(moved).toContain('Lý do: Cô bận họp.');
    const off = scheduleChangeText({ shopName: 'X', className: 'Toán 9', before: { day: '2026-12-14', startMin: 1140, endMin: 1230 }, after: null, reason: 'Mưa bão', replacement: { day: '2026-12-21', startMin: 1140, endMin: 1230 } });
    expect(off).toContain('Nghỉ buổi học Thứ 2 14/12/2026');
    expect(off).toContain('Học bù vào Thứ 2 21/12/2026');
  });
});

describe('hàm thuần', () => {
  it('BR-36 tháng đầu và học phí tháng đầu', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-14', 1)).toBe('2027-01-14');
    expect(firstMonthBase({ feeMode: 'month', fee: 2_000_000, totalSessions: 0 }, 8)).toBe(2_000_000);
    expect(firstMonthBase({ feeMode: 'session', fee: 200_000, totalSessions: 40 }, 9)).toBe(1_800_000);
    expect(firstMonthBase({ feeMode: 'course', fee: 3_000_000, totalSessions: 24 }, 8)).toBe(1_000_000);
  });
  it('BR-38 giảm trừ có trần và không vượt số tiền kỳ', () => {
    expect(prevPeriod('2027-01')).toBe('2026-12');
    expect(excusedDeduction(1_200_000, 3, 2, 10, 1_200_000)).toBe(240_000);
    expect(excusedDeduction(1_200_000, 3, 0, 10, 1_200_000)).toBe(0);
    expect(excusedDeduction(1_200_000, 5, 5, 4, 300_000)).toBe(300_000);
  });
});
