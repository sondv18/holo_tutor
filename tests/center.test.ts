// SPDX-License-Identifier: GPL-3.0-or-later
// Lõi giáo dục theo mã quy tắc BR trong docs/02-dac-ta.md.
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';

let t: TestApp;
let owner: Client;
let clock = 0;
let branch = '';
const room: Record<string, string> = {};
const teacher: Record<string, string> = {};
const course: Record<string, string> = {};

/** Đặt "hôm nay" (giờ Việt Nam 9h sáng). */
const setDay = (d: string) => {
  clock = Date.parse(`${d}T02:00:00Z`);
};
const key = () => randomUUID();
const ok = async (p: Promise<{ statusCode: number; body: string; json: () => any }>) => {
  const r = await p;
  if (r.statusCode >= 300) throw new Error(`${r.statusCode} ${r.body}`);
  return r.json();
};

async function newClass(code: string, body: Record<string, unknown> = {}) {
  return owner.ok('POST', '/classes', {
    code,
    name: `Lớp ${code}`,
    courseId: course.en,
    branchId: branch,
    roomId: room.r1,
    teacherId: teacher.an,
    capacity: 3,
    startDay: '2026-12-14',
    totalSessions: 10,
    sessionMinutes: 90,
    feeMode: 'course',
    fee: 3_000_000,
    pattern: [
      { weekday: 1, start: '18:00' },
      { weekday: 3, start: '18:00' },
    ],
    ...body,
  });
}
const student = async (name: string, extra: Record<string, unknown> = {}) => owner.ok('POST', '/students', { name, parentName: `PH ${name}`, parentPhone: '0912345678', ...extra });
const enroll = (studentId: string, classId: string, extra: Record<string, unknown> = {}) => owner.req('POST', '/enrollments', { clientKey: key(), studentId, classId, ...extra });
const sessionsOf = async (classId: string, cancelled = false) => owner.ok('GET', `/sessions?from=2026-01-01&to=2028-12-31&classId=${classId}${cancelled ? '&cancelled=1' : ''}`);
const mark = (c: Client, sessionId: string, items: { studentId: string; status: string }[]) => c.req('PUT', `/sessions/${sessionId}/attendance`, { items });
const detail = (id: string) => owner.ok('GET', `/students/${id}`);

beforeEach(async () => {
  setDay('2026-12-14');
  t = await makeApp();
  (t.ctx.opts as { now?: () => number }).now = () => clock++;
  owner = await setupOwner(t.app);
  await owner.ok('PUT', '/shop', { name: 'Trung tâm Thử', timezone: 'Asia/Ho_Chi_Minh' });
  branch = (await owner.ok('GET', '/branches'))[0].id;
  room.r1 = (await owner.ok('POST', '/rooms', { branchId: branch, name: 'P101', capacity: 20 })).id;
  room.r2 = (await owner.ok('POST', '/rooms', { branchId: branch, name: 'P102', capacity: 20 })).id;
  teacher.an = (await owner.ok('POST', '/staff', { name: 'Cô An', payKind: 'session', payRate: 200_000 })).id;
  teacher.binh = (await owner.ok('POST', '/staff', { name: 'Thầy Bình', payKind: 'hour', payRate: 150_000 })).id;
  course.en = (await owner.ok('POST', '/courses', { name: 'Tiếng Anh A1', totalSessions: 10, sessionMinutes: 90, feeMode: 'course', fee: 3_000_000 })).id;
  course.ielts = (await owner.ok('POST', '/courses', { name: 'IELTS', totalSessions: 20, sessionMinutes: 120, feeMode: 'course', fee: 8_000_000 })).id;
});
afterEach(async () => {
  await t.app.close();
});

describe('lớp & lịch học', () => {
  it('BR-03 sinh đủ số buổi theo mẫu tuần, bỏ ngày lễ', async () => {
    await owner.ok('PUT', '/policy', { holidays: ['2026-12-16'] });
    const a = await newClass('A1');
    const c = await owner.ok('POST', `/classes/${a.id}/generate`, {});
    expect(c.sessionsPlanned).toBe(10);
    const s = await sessionsOf(a.id);
    expect(s.map((x: any) => x.day).slice(0, 3)).toEqual(['2026-12-14', '2026-12-21', '2026-12-23']);
    expect(s.map((x: any) => x.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Sinh lại không tạo thêm
    expect((await owner.ok('POST', `/classes/${a.id}/generate`, {})).sessionsPlanned).toBe(10);
  });

  it('BR-01 trùng phòng, BR-02 trùng giáo viên: chặn, không sinh buổi nào', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const b = await newClass('B1', { teacherId: teacher.binh, pattern: [{ weekday: 3, start: '19:00' }] });
    const r = await owner.req('POST', `/classes/${b.id}/generate`, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('ROOM_CONFLICT');
    expect((await sessionsOf(b.id)).length).toBe(0);
    await owner.ok('PUT', `/classes/${b.id}`, { ...b, roomId: room.r2, teacherId: teacher.an, teacherRate: null });
    const r2 = await owner.req('POST', `/classes/${b.id}/generate`, {});
    expect(r2.json().code).toBe('TEACHER_CONFLICT');
    await owner.ok('PUT', `/classes/${b.id}`, { ...b, roomId: room.r2, teacherId: teacher.binh, teacherRate: null });
    // Chạm mép (19:30 bắt đầu khi lớp A kết thúc 19:30) không tính trùng
    await owner.ok('PUT', `/classes/${b.id}`, { ...b, roomId: room.r1, teacherId: teacher.binh, teacherRate: null, pattern: [{ weekday: 3, start: '19:30' }] });
    expect((await owner.ok('POST', `/classes/${b.id}/generate`, {})).sessionsPlanned).toBe(10);
  });

  it('BR-04 đổi lịch có lý do, kiểm trùng, buổi đã dạy không đổi', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const b = await newClass('B1', { roomId: room.r2, teacherId: teacher.binh, pattern: [{ weekday: 2, start: '18:00' }] });
    await owner.ok('POST', `/classes/${b.id}/generate`, {});
    const s = (await sessionsOf(a.id))[1];
    const move = { day: '2026-12-15', start: '18:30', minutes: 90, roomId: room.r2, teacherId: teacher.an };
    expect((await owner.req('PUT', `/sessions/${s.id}`, { ...move, reason: '' })).statusCode).toBe(422);
    expect((await owner.req('PUT', `/sessions/${s.id}`, { ...move, reason: 'Giáo viên bận' })).json().code).toBe('ROOM_CONFLICT');
    const moved = await owner.ok('PUT', `/sessions/${s.id}`, { ...move, roomId: room.r1, reason: 'Giáo viên bận' });
    expect(moved).toMatchObject({ day: '2026-12-15', startMin: 1110, endMin: 1200 });
    const first = (await sessionsOf(a.id))[0];
    await ok(mark(owner, first.id, []));
    expect((await owner.req('PUT', `/sessions/${first.id}`, { ...move, roomId: room.r1, day: '2026-12-18', reason: 'x' })).json().code).toBe('SESSION_LOCKED');
  });

  it('BR-05 hủy buổi có lý do, thêm buổi bù cuối khóa; BR-28 buổi hủy không tính tiền dạy', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const s = await sessionsOf(a.id);
    expect((await owner.req('POST', `/sessions/${s[0].id}/cancel`, { reason: '' })).statusCode).toBe(422);
    const r = await owner.ok('POST', `/sessions/${s[0].id}/cancel`, { reason: 'Giáo viên ốm', addReplacement: true });
    expect(r.cancelled.status).toBe('cancelled');
    expect(r.replacement.day > s[9].day).toBe(true);
    expect(r.replacement.kind).toBe('extra');
    const after = await sessionsOf(a.id);
    expect(after.length).toBe(10);
    expect(after[0].seq).toBe(1);
    const p = await owner.ok('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    expect(p.rows.find((x: any) => x.staffId === teacher.an).sessions).toBe(0);
  });
});

describe('ghi danh', () => {
  it('BR-07 lớp đủ sĩ số, BR-08 ghi danh trùng, BR-09 gửi trùng, BR-11 tiềm năng thành đang học', async () => {
    const a = await newClass('A1');
    const ss = await Promise.all(['An', 'Bình', 'Chi', 'Dũng'].map((n) => student(n)));
    expect(ss[0].status).toBe('lead');
    const k = key();
    const e1 = await owner.ok('POST', '/enrollments', { clientKey: k, studentId: ss[0].id, classId: a.id });
    const again = await owner.ok('POST', '/enrollments', { clientKey: k, studentId: ss[0].id, classId: a.id });
    expect(again.id).toBe(e1.id);
    expect((await detail(ss[0].id)).charges.length).toBe(1);
    expect((await detail(ss[0].id)).student.status).toBe('active');
    expect((await enroll(ss[0].id, a.id)).json().code).toBe('ALREADY_ENROLLED');
    await ok(enroll(ss[1].id, a.id));
    await ok(enroll(ss[2].id, a.id));
    expect((await enroll(ss[3].id, a.id)).json().code).toBe('CLASS_FULL');
  });

  it('BR-10 vào lớp giữa khóa: số buổi còn lại, học phí theo tỷ lệ; BR-21 đổi giá sau không đổi khoản đã lập', async () => {
    const a = await newClass('A1', { capacity: 10 });
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    setDay('2026-12-28');
    const s = await student('An');
    const e = await ok(enroll(s.id, a.id));
    expect(e.sessions).toBe(6);
    expect(e.startDay).toBe('2026-12-28');
    await owner.ok('PUT', `/classes/${a.id}`, { ...a, fee: 9_000_000, teacherRate: null });
    const d = await detail(s.id);
    expect(d.charges[0]).toMatchObject({ kind: 'course', amount: 1_800_000, net: 1_800_000, sessions: 6 });
    expect(d.totals.balance).toBe(1_800_000);
  });
});

describe('điểm danh, học bù', () => {
  it('BR-12 điểm danh lại cập nhật một dòng, buổi đã dạy; BR-13 trừ buổi theo chính sách', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const [x, y] = [await student('An'), await student('Bình')];
    const ex = await ok(enroll(x.id, a.id));
    await ok(enroll(y.id, a.id));
    const s = await sessionsOf(a.id);
    // Chưa đến ngày thì chưa điểm danh
    expect((await mark(owner, s[1].id, [])).json().code).toBe('FUTURE_SESSION');
    const d1 = await ok(mark(owner, s[0].id, [{ studentId: x.id, status: 'absent' }, { studentId: y.id, status: 'excused' }]));
    expect(d1.status).toBe('done');
    await ok(mark(owner, s[0].id, [{ studentId: x.id, status: 'late' }]));
    const d2 = await owner.ok('GET', `/sessions/${s[0].id}`);
    expect(d2.roster.length).toBe(2);
    expect(d2.roster.find((r: any) => r.studentId === x.id).status).toBe('late');
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM attendance')!.n).toBe(2);
    const list = await owner.ok('GET', `/enrollments?classId=${a.id}`);
    expect(list.find((e: any) => e.id === ex.id)).toMatchObject({ used: 1, remaining: 9 });
    expect(list.find((e: any) => e.studentId === y.id)).toMatchObject({ used: 0, remaining: 10, makeupDue: 1 });
    // Tắt "vắng không phép trừ buổi"
    await ok(mark(owner, s[0].id, [{ studentId: x.id, status: 'absent' }]));
    await owner.ok('PUT', '/policy', { absentCounts: false });
    expect((await owner.ok('GET', `/enrollments?classId=${a.id}`)).find((e: any) => e.id === ex.id).used).toBe(0);
  });

  it('BR-14 học bù: chỉ vắng có phép, cùng khóa, mỗi buổi vắng bù một lần', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const b = await newClass('B1', { roomId: room.r2, teacherId: teacher.binh, pattern: [{ weekday: 2, start: '18:00' }] });
    await owner.ok('POST', `/classes/${b.id}/generate`, {});
    const other = await newClass('IE1', { courseId: course.ielts, roomId: room.r2, teacherId: teacher.binh, pattern: [{ weekday: 4, start: '18:00' }] });
    await owner.ok('POST', `/classes/${other.id}/generate`, {});
    const x = await student('An');
    const ex = await ok(enroll(x.id, a.id));
    const sa = await sessionsOf(a.id);
    const sb = await sessionsOf(b.id);
    const so = await sessionsOf(other.id);
    await ok(mark(owner, sa[0].id, [{ studentId: x.id, status: 'absent' }]));
    const absentId = (await owner.ok('GET', `/sessions/${sa[0].id}`)).roster[0].attendanceId;
    expect((await owner.req('POST', `/sessions/${sb[0].id}/makeup`, { attendanceId: absentId })).json().code).toBe('NOT_EXCUSED');
    await ok(mark(owner, sa[0].id, [{ studentId: x.id, status: 'excused' }]));
    expect((await owner.ok('GET', `/sessions/${sb[0].id}/makeup-candidates`)).length).toBe(1);
    expect((await owner.req('POST', `/sessions/${so[0].id}/makeup`, { attendanceId: absentId })).json().code).toBe('OTHER_COURSE');
    const roster = await owner.ok('POST', `/sessions/${sb[0].id}/makeup`, { attendanceId: absentId });
    expect(roster.roster[0]).toMatchObject({ studentId: x.id, makeupOf: absentId });
    expect((await owner.req('POST', `/sessions/${sb[1].id}/makeup`, { attendanceId: absentId })).json().code).toBe('ALREADY_MADE_UP');
    setDay('2026-12-15');
    await ok(mark(owner, sb[0].id, [{ studentId: x.id, status: 'present' }]));
    const e = (await owner.ok('GET', `/enrollments?studentId=${x.id}`))[0];
    expect(e).toMatchObject({ id: ex.id, used: 1, remaining: 9, makeupDue: 0 });
    // Buổi vắng đã bù thì không sửa thành có mặt
    expect((await mark(owner, sa[0].id, [{ studentId: x.id, status: 'present' }])).json().code).toBe('MADE_UP');
  });

  it('BR-15, BR-18 bảo lưu: không có trong điểm danh, giữ số buổi; học lại', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const x = await student('An');
    const e = await ok(enroll(x.id, a.id));
    expect((await owner.req('POST', `/enrollments/${e.id}/reserve`, { from: '2026-12-20', until: '2027-01-10', reason: '' })).statusCode).toBe(422);
    const r = await owner.ok('POST', `/enrollments/${e.id}/reserve`, { from: '2026-12-20', until: '2027-01-10', reason: 'Đi du lịch' });
    expect(r.status).toBe('reserved');
    const s = await sessionsOf(a.id);
    expect((await owner.ok('GET', `/sessions/${s[0].id}`)).roster.length).toBe(1);
    expect((await owner.ok('GET', `/sessions/${s[2].id}`)).roster.length).toBe(0);
    setDay('2027-01-04');
    const back = await owner.ok('POST', `/enrollments/${e.id}/resume`, {});
    expect(back).toMatchObject({ status: 'active', remaining: 10 });
    expect((await owner.ok('GET', `/sessions/${s[2].id}`)).roster.length).toBe(0);
    const jan4 = s.find((x: any) => x.day === '2027-01-04');
    expect((await owner.ok('GET', `/sessions/${jan4.id}`)).roster.length).toBe(1);
  });

  it('BR-16 gói buổi dùng vượt tự lập phải thu, sửa vắng có phép thì hủy', async () => {
    const pack = await newClass('P1', { feeMode: 'session', fee: 150_000 });
    await owner.ok('POST', `/classes/${pack.id}/generate`, {});
    const x = await student('An');
    const e = await ok(enroll(x.id, pack.id, { sessions: 2 }));
    expect((await detail(x.id)).totals.charged).toBe(300_000);
    const s = await sessionsOf(pack.id);
    setDay('2026-12-23');
    for (const ss of s.slice(0, 3)) await ok(mark(owner, ss.id, [{ studentId: x.id, status: 'present' }]));
    let d = await detail(x.id);
    expect(d.totals.charged).toBe(450_000);
    expect(d.enrollments[0]).toMatchObject({ id: e.id, used: 3, remaining: 0 });
    await ok(mark(owner, s[2].id, [{ studentId: x.id, status: 'excused' }]));
    d = await detail(x.id);
    expect(d.totals.charged).toBe(300_000);
  });
});

describe('thôi học, chuyển lớp, hoàn phí', () => {
  async function twoUsed() {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const x = await student('An');
    const e = await ok(enroll(x.id, a.id));
    const s = await sessionsOf(a.id);
    setDay('2026-12-16');
    await ok(mark(owner, s[0].id, [{ studentId: x.id, status: 'present' }]));
    await ok(mark(owner, s[1].id, [{ studentId: x.id, status: 'absent' }]));
    return { a, x, e };
  }

  it('BR-17 thôi học: ghi có giá trị buổi còn lại theo tỷ lệ hoàn; BR-20 hoàn tiền chỉ khi dư', async () => {
    const { x, e } = await twoUsed();
    await owner.ok('PUT', '/policy', { refundPercent: 80 });
    await owner.ok('POST', '/fees/receipts', { clientKey: key(), studentId: x.id, amount: 3_000_000, method: 'cash' });
    expect((await owner.req('POST', '/fees/refunds', { clientKey: key(), studentId: x.id, amount: 1, method: 'cash', reason: 'x' })).json().code).toBe('NO_CREDIT');
    const academic = await makeUser('giaovu', 'academic');
    expect((await academic.req('POST', `/enrollments/${e.id}/withdraw`, { day: '2026-12-17', reason: 'Chuyển nhà' })).statusCode).toBe(403);
    const w = await owner.ok('POST', `/enrollments/${e.id}/withdraw`, { day: '2026-12-17', reason: 'Chuyển nhà' });
    expect(w).toMatchObject({ status: 'withdrawn', endDay: '2026-12-17' });
    const d = await detail(x.id);
    expect(d.charges.find((c: any) => c.kind === 'credit').net).toBe(-1_920_000);
    expect(d.totals.balance).toBe(-1_920_000);
    expect((await owner.req('POST', '/fees/refunds', { clientKey: key(), studentId: x.id, amount: 2_000_000, method: 'cash', reason: 'Hoàn phí' })).json().code).toBe('OVER_CREDIT');
    await owner.ok('POST', '/fees/refunds', { clientKey: key(), studentId: x.id, amount: 1_920_000, method: 'cash', reason: 'Hoàn phí' });
    expect((await detail(x.id)).totals.balance).toBe(0);
    // Thôi học rồi thì không còn trong danh sách buổi sau
    const s = await sessionsOf(w.classId);
    expect((await owner.ok('GET', `/sessions/${s[2].id}`)).roster.length).toBe(0);
  });

  it('BR-19 chuyển lớp: mang số buổi còn lại, chênh lệch học phí thành công nợ, hai ghi danh liên kết', async () => {
    const { x, e } = await twoUsed();
    const c = await newClass('C1', { roomId: room.r2, teacherId: teacher.binh, fee: 3_500_000, pattern: [{ weekday: 2, start: '18:00' }], startDay: '2026-12-15' });
    await owner.ok('POST', `/classes/${c.id}/generate`, {});
    const n = await owner.ok('POST', `/enrollments/${e.id}/transfer`, { clientKey: key(), toClassId: c.id, day: '2026-12-17', reason: 'Đổi giờ học' });
    expect(n).toMatchObject({ classId: c.id, sessions: 8, fromEnrollmentId: e.id, status: 'active' });
    const d = await detail(x.id);
    const old = d.enrollments.find((z: any) => z.id === e.id);
    expect(old).toMatchObject({ status: 'transferred', toEnrollmentId: n.id });
    expect(d.charges.find((z: any) => z.kind === 'credit').net).toBe(-2_400_000);
    expect(d.charges.find((z: any) => z.enrollmentId === n.id).net).toBe(2_800_000);
    expect(d.totals.balance).toBe(3_000_000 - 2_400_000 + 2_800_000);
  });

  it('BR-06 hủy lớp: hủy buổi chưa dạy, thôi học hoàn 100%', async () => {
    const { a, x } = await twoUsed();
    await owner.ok('PUT', '/policy', { refundPercent: 50 });
    const c = await owner.ok('POST', `/classes/${a.id}/cancel`, { reason: 'Không đủ học sinh' });
    expect(c.status).toBe('cancelled');
    expect(c.sessionsPlanned).toBe(2);
    expect((await detail(x.id)).totals.balance).toBe(600_000);
  });
});

describe('học phí', () => {
  it('BR-22 học phí tháng theo tỷ lệ buổi, không lập trùng', async () => {
    const m = await newClass('M1', { feeMode: 'month', fee: 1_200_000 });
    await owner.ok('POST', `/classes/${m.id}/generate`, {});
    setDay('2026-12-21');
    const x = await student('An');
    await ok(enroll(x.id, m.id));
    // Tháng 12 có 6 buổi (14, 16, 21, 23, 28, 30), học từ 21 → 4 buổi
    let d = await detail(x.id);
    expect(d.charges[0]).toMatchObject({ kind: 'month', period: '2026-12', sessions: 4, net: 800_000 });
    const g1 = await owner.ok('POST', '/fees/monthly', { period: '2027-01' });
    expect(g1.created).toBe(1);
    const g2 = await owner.ok('POST', '/fees/monthly', { period: '2027-01' });
    expect(g2.created).toBe(0);
    d = await detail(x.id);
    expect(d.charges.length).toBe(2);
  });

  it('BR-23 giảm giá cần lý do, giáo vụ giảm quá mức bị chặn', async () => {
    const a = await newClass('A1');
    const academic = await makeUser('giaovu', 'academic');
    const x = await student('An');
    expect((await academic.req('POST', '/enrollments', { clientKey: key(), studentId: x.id, classId: a.id, discount: 600_000, discountReason: 'Anh em ruột' })).statusCode).toBe(403);
    expect((await academic.req('POST', '/enrollments', { clientKey: key(), studentId: x.id, classId: a.id, discount: 150_000 })).statusCode).toBe(422);
    await ok(academic.req('POST', '/enrollments', { clientKey: key(), studentId: x.id, classId: a.id, discount: 150_000, discountReason: 'Ưu đãi khai giảng' }));
    const y = await student('Bình');
    await ok(enroll(y.id, a.id, { discount: 600_000, discountReason: 'Anh em ruột' }));
    expect((await detail(x.id)).charges[0]).toMatchObject({ discount: 150_000, net: 2_850_000, discountReason: 'Ưu đãi khai giảng' });
  });

  it('BR-24 thu nhiều lần, BR-09 phiếu thu gửi trùng, BR-25 hủy phiếu trước / sau kiểm két, BR-33 sổ quỹ', async () => {
    const a = await newClass('A1');
    const x = await student('An');
    await ok(enroll(x.id, a.id));
    const k = key();
    const p1 = await owner.ok('POST', '/fees/receipts', { clientKey: k, studentId: x.id, amount: 1_000_000, method: 'cash' });
    const p1b = await owner.ok('POST', '/fees/receipts', { clientKey: k, studentId: x.id, amount: 1_000_000, method: 'cash' });
    expect(p1b.id).toBe(p1.id);
    expect(p1.code).toBe('PT261214001');
    await owner.ok('POST', '/fees/receipts', { clientKey: key(), studentId: x.id, amount: 500_000, method: 'transfer' });
    expect((await detail(x.id)).totals.balance).toBe(1_500_000);
    expect((await owner.req('POST', `/fees/payments/${p1.id}/void`, { reason: '' })).statusCode).toBe(422);
    const cashier = await makeUser('thungan', 'cashier');
    expect((await cashier.req('POST', `/fees/payments/${p1.id}/void`, { reason: 'Nhầm' })).statusCode).toBe(403);
    const book = await cashier.ok('GET', '/cash?day=2026-12-14');
    expect(book).toMatchObject({ feeCash: 1_000_000, feeTransfer: 500_000, expected: 1_000_000 });
    await owner.ok('POST', `/fees/payments/${p1.id}/void`, { reason: 'Nhập nhầm số tiền' });
    expect((await detail(x.id)).totals.balance).toBe(2_500_000);
    const p2 = await owner.ok('POST', '/fees/receipts', { clientKey: key(), studentId: x.id, amount: 2_500_000, method: 'cash' });
    await cashier.ok('POST', '/cash/count', { day: '2026-12-14', counted: 2_500_000 });
    expect((await owner.req('POST', `/fees/payments/${p2.id}/void`, { reason: 'Nhầm' })).json().code).toBe('DAY_CLOSED');
  });

  it('BR-26 hủy khoản phải thu cần lý do; điều chỉnh tăng giảm; công nợ', async () => {
    const a = await newClass('A1');
    const x = await student('An');
    await ok(enroll(x.id, a.id));
    const ch = (await detail(x.id)).charges[0];
    expect((await owner.req('POST', `/fees/charges/${ch.id}/void`, { reason: '' })).statusCode).toBe(422);
    await owner.ok('POST', '/fees/adjust', { studentId: x.id, amount: -200_000, reason: 'Bù học phí buổi khai giảng' });
    expect((await owner.ok('GET', '/fees/debts')).find((r: any) => r.studentId === x.id).balance).toBe(2_800_000);
    await owner.ok('POST', `/fees/charges/${ch.id}/void`, { reason: 'Lập sai lớp' });
    expect((await detail(x.id)).totals.balance).toBe(-200_000);
  });
});

describe('tiền công, phân quyền, nhật ký', () => {
  it('BR-27 tiền dạy chốt theo buổi / giờ, dạy thay tính cho người dạy thực tế; BR-29 kỳ đã chốt', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const s = await sessionsOf(a.id);
    setDay('2026-12-16');
    await ok(mark(owner, s[0].id, []));
    // Buổi 2 thầy Bình dạy thay (theo giờ: 150.000 × 1,5h)
    await owner.ok('PUT', `/sessions/${s[1].id}`, { day: s[1].day, start: '18:00', minutes: 90, roomId: room.r1, teacherId: teacher.binh, reason: 'Dạy thay' });
    await ok(mark(owner, s[1].id, []));
    await owner.ok('PUT', `/staff/${teacher.an}`, { name: 'Cô An', payKind: 'session', payRate: 999_000 });
    const p = await owner.ok('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    expect(p.rows.find((r: any) => r.staffId === teacher.an)).toMatchObject({ sessions: 1, teachPay: 200_000, net: 200_000 });
    expect(p.rows.find((r: any) => r.staffId === teacher.binh)).toMatchObject({ sessions: 1, minutes: 90, teachPay: 225_000 });
    await owner.ok('POST', '/payroll/periods', { from: '2026-12-01', to: '2026-12-31' });
    expect((await mark(owner, s[0].id, [])).json().code).toBe('PERIOD_CLOSED');
    expect((await owner.req('POST', `/sessions/${s[2].id}/cancel`, { reason: 'x' })).statusCode).toBe(409);
  });

  it('BR-30 giáo viên chỉ thấy và điểm danh buổi của mình', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const b = await newClass('B1', { roomId: room.r2, teacherId: teacher.binh, pattern: [{ weekday: 1, start: '18:00' }] });
    await owner.ok('POST', `/classes/${b.id}/generate`, {});
    const gv = await makeUser('coan', 'teacher');
    const u = (await owner.ok('GET', '/users')).find((x: any) => x.username === 'coan');
    await owner.ok('PUT', `/staff/${teacher.an}`, { name: 'Cô An', payKind: 'session', payRate: 200_000, userId: u.id });
    await gv.login('coan', 'matkhau123');
    const mine = await gv.ok('GET', '/sessions?from=2026-12-14&to=2026-12-14');
    expect(mine.map((x: any) => x.classCode)).toEqual(['A1']);
    expect((await gv.ok('GET', '/classes')).map((x: any) => x.code)).toEqual(['A1']);
    const sb = (await sessionsOf(b.id))[0];
    expect((await mark(gv, sb.id, [])).statusCode).toBe(403);
    const sa = (await sessionsOf(a.id))[0];
    await ok(mark(gv, sa.id, []));
    expect((await gv.req('GET', '/payroll?from=2026-12-01&to=2026-12-31')).json().rows.length).toBe(1);
  });

  it('BR-31 tài khoản gắn chi nhánh chỉ thấy dữ liệu chi nhánh đó', async () => {
    const b2 = await owner.ok('POST', '/branches', { name: 'Cơ sở 2' });
    const r3 = await owner.ok('POST', '/rooms', { branchId: b2.id, name: 'P201' });
    await newClass('A1');
    const c2 = await newClass('Q1', { branchId: b2.id, roomId: r3.id, teacherId: teacher.binh });
    await owner.ok('POST', '/users', { username: 'ql2', fullName: 'QL2', role: 'manager', password: 'matkhau123', branchId: b2.id });
    const ql = new Client(t.app);
    await ql.login('ql2', 'matkhau123');
    expect((await ql.ok('GET', '/classes')).map((x: any) => x.code)).toEqual(['Q1']);
    expect((await ql.ok('GET', '/rooms')).map((x: any) => x.name)).toEqual(['P201']);
    const a1 = (await owner.ok('GET', '/classes')).find((x: any) => x.code === 'A1');
    expect((await ql.req('GET', `/classes/${a1.id}`)).statusCode).toBe(403);
    const s = await ql.ok('POST', '/students', { name: 'Học sinh CS2' });
    expect(s.branchId).toBe(b2.id);
    expect((await ql.req('POST', '/enrollments', { clientKey: key(), studentId: s.id, classId: a1.id })).statusCode).toBe(403);
    await ok(ql.req('POST', '/enrollments', { clientKey: key(), studentId: s.id, classId: c2.id }));
  });

  it('BR-32 nhật ký lưu người, lý do của thao tác nhạy cảm', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const s = await sessionsOf(a.id);
    await owner.ok('POST', `/sessions/${s[3].id}/cancel`, { reason: 'Mất điện' });
    const log = await owner.ok('GET', '/audit?from=2026-12-14&to=2026-12-14&action=session.cancel');
    expect(log[0]).toMatchObject({ user: 'Chủ', action: 'session.cancel' });
    expect(log[0].meta.reason).toBe('Mất điện');
    const cashier = await makeUser('ketoan', 'cashier');
    expect((await cashier.req('GET', '/audit?from=2026-12-14&to=2026-12-14')).statusCode).toBe(403);
  });

  it('xuất Excel học sinh, công nợ, báo cáo; báo cáo tuyển sinh và chuyên cần', async () => {
    const a = await newClass('A1');
    await owner.ok('POST', `/classes/${a.id}/generate`, {});
    const x = await student('An');
    await ok(enroll(x.id, a.id));
    const s = await sessionsOf(a.id);
    await ok(mark(owner, s[0].id, [{ studentId: x.id, status: 'present' }]));
    const r = await owner.ok('GET', '/reports?from=2026-12-01&to=2026-12-31');
    expect(r).toMatchObject({ newEnrollments: 1, newStudents: 1, charged: 3_000_000, debtTotal: 3_000_000 });
    expect(r.attendance.rate).toBe(100);
    expect(r.classes[0]).toMatchObject({ code: 'A1', enrolled: 1, sessionsDone: 1 });
    for (const url of ['/students/export', '/fees/debts/export', '/reports/export?from=2026-12-01&to=2026-12-31', '/payroll/export?from=2026-12-01&to=2026-12-31']) {
      const res = await owner.req('GET', url);
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('spreadsheetml');
    }
  });
});

async function makeUser(username: string, role: string): Promise<Client> {
  await owner.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau123' });
  const c = new Client(t.app);
  await c.login(username, 'matkhau123');
  return c;
}
