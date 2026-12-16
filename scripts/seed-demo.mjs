// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để thử phần mềm, tạo qua API như người dùng thật (không ghi thẳng vào DB).
//   node scripts/seed-demo.mjs http://127.0.0.1:48170 [tệp-tài-khoản]
// Máy chủ chưa thiết lập: script tạo tài khoản chủ với mật khẩu ngẫu nhiên.
// Đã thiết lập: đặt TU_SEED_USER và TU_SEED_PASS là tài khoản chủ.
// Mật khẩu các tài khoản mẫu chỉ ghi vào tệp (mặc định .devdata/tai-khoan-mau.txt), không in ra màn hình.
// CHỈ DÙNG ĐỂ THỬ: đừng chạy trên dữ liệu thật của trung tâm.
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const base = (process.argv[2] || 'http://127.0.0.1:48170').replace(/\/$/, '');
const outFile = resolve(process.argv[3] || '.devdata/tai-khoan-mau.txt');
const API = `${base}/api/v1`;
const pw = () => randomBytes(9).toString('base64url');

let cookie = '';
let csrf = '';
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf, origin: base },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return data;
}
const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b ?? {});
const put = (p, b) => call('PUT', p, b ?? {});
const key = () => randomBytes(12).toString('hex');

const accounts = [];
const status = await get('/setup/status');
let ownerUser = process.env.TU_SEED_USER;
let ownerPass = process.env.TU_SEED_PASS;
if (!status.setup) {
  ownerUser = 'chulop';
  ownerPass = pw();
  await post('/setup', { fullName: 'Chủ lớp (mẫu)', username: ownerUser, password: ownerPass, setupToken: process.env.TU_SETUP_TOKEN });
  accounts.push(['Chủ lớp', ownerUser, ownerPass]);
} else if (!ownerUser || !ownerPass) {
  console.error('Máy chủ đã thiết lập: đặt TU_SEED_USER và TU_SEED_PASS (tài khoản chủ) rồi chạy lại.');
  process.exit(1);
}
const me = await post('/auth/login', { username: ownerUser, password: ownerPass });
csrf = me.csrfToken;
const { day: today } = await get('/today');
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

// ---------- trung tâm, phòng
await put('/shop', { ...(await get('/shop')), name: 'Lớp học thêm & Gia sư HOLO (mẫu)', address: '25 Lê Văn Lương, Thanh Xuân, Hà Nội', phone: '0904 555 010' });
const [branch] = await get('/branches');
const rooms = {};
for (const [name, capacity] of [
  ['Phòng 1', 12],
  ['Phòng 2', 10],
])
  rooms[name] = (await post('/rooms', { branchId: branch.id, name, capacity, active: true })).id;

// ---------- môn học
const course = async (code, name, level, feeMode, fee) => (await post('/courses', { code, name, level, totalSessions: 48, sessionMinutes: 90, feeMode, fee, description: '', active: true })).id;
const cToan = await course('TOAN', 'Toán', 'THCS - THPT', 'month', 1_200_000);
const cVan = await course('VAN', 'Ngữ văn', 'THCS', 'session', 120_000);
const cAnh = await course('ANH', 'Tiếng Anh', 'THCS - THPT', 'month', 1_000_000);
const cLy = await course('LY', 'Vật lý', 'THPT', 'session', 250_000);

// ---------- giáo viên, gia sư + tài khoản
const user = async (username, fullName, role) => {
  const password = pw();
  const u = await post('/users', { username, fullName, role, branchId: null, password, active: true });
  accounts.push([fullName, username, password]);
  return u.id;
};
const teacher = async (name, phone, payRate, userId = null) => (await post('/staff', { name, phone, userId, isTeacher: true, payKind: 'session', payRate, sort: 0, active: true })).id;
const tHung = await teacher('Thầy Nguyễn Văn Hùng', '0912000111', 300_000, await user('thayhung', 'Thầy Nguyễn Văn Hùng', 'teacher'));
const tMai = await teacher('Cô Lê Thị Mai', '0912000222', 250_000);
const gsNam = await teacher('Gia sư Trần Hoài Nam (SV Bách khoa)', '0912000333', 150_000, await user('giasunam', 'Gia sư Trần Hoài Nam', 'teacher'));
const gsLinh = await teacher('Gia sư Phạm Khánh Linh (SV Sư phạm)', '0912000444', 140_000);
await post('/staff', { name: 'Đỗ Thu Trang', phone: '0912000555', userId: await user('dieuphoi', 'Đỗ Thu Trang', 'academic'), isTeacher: false, payKind: 'session', payRate: 0, sort: 0, active: true });

// ---------- lớp: mở 5 tuần trước để có buổi đã dạy
const start = addDays(today, -35);
const cls = async (b) => {
  const body = { branchId: branch.id, teacherRate: null, note: '', totalSessions: 48, sessionMinutes: 90, startDay: start, roomId: null, ...b };
  const c = await post('/classes', { ...body, status: body.startDay > today ? 'planned' : 'open' });
  await post(`/classes/${c.id}/generate`, { replace: false });
  return c.id;
};
const kToan9 = await cls({ code: 'TOAN9-A', name: 'Toán 9 ôn thi vào 10', courseId: cToan, grade: 'Lớp 9', roomId: rooms['Phòng 1'], teacherId: tHung, capacity: 12, feeMode: 'month', fee: 1_200_000, pattern: [{ weekday: 2, start: '18:00' }, { weekday: 5, start: '18:00' }] });
const kToan12 = await cls({ code: 'TOAN12-A', name: 'Toán 12 luyện thi', courseId: cToan, grade: 'Lớp 12', roomId: rooms['Phòng 1'], teacherId: tHung, capacity: 12, feeMode: 'month', fee: 1_500_000, pattern: [{ weekday: 3, start: '19:30' }, { weekday: 7, start: '08:00' }] });
const kVan8 = await cls({ code: 'VAN8-A', name: 'Văn 8 cuối tuần', courseId: cVan, grade: 'Lớp 8', roomId: rooms['Phòng 2'], teacherId: tMai, capacity: 10, feeMode: 'session', fee: 120_000, pattern: [{ weekday: 6, start: '15:00' }] });
const kAnh7 = await cls({ code: 'ANH7-A', name: 'Tiếng Anh 7', courseId: cAnh, grade: 'Lớp 7', roomId: rooms['Phòng 2'], teacherId: tMai, capacity: 10, feeMode: 'month', fee: 1_000_000, pattern: [{ weekday: 2, start: '19:45' }, { weekday: 4, start: '19:45' }] });
// Gia sư 1-1 tại nhà
const gs1 = await cls({ code: 'GS-001', name: 'Gia sư Toán 6 tại nhà', courseId: cToan, grade: 'Lớp 6', teacherId: gsNam, capacity: 1, kind: 'private', address: '18 ngõ 102 Trường Chinh, Đống Đa', payFlow: 'center', referralPercent: 30, feeMode: 'session', fee: 200_000, pattern: [{ weekday: 3, start: '17:30' }, { weekday: 6, start: '09:00' }] });
const gs2 = await cls({ code: 'GS-002', name: 'Gia sư Lý 11', courseId: cLy, grade: 'Lớp 11', teacherId: gsLinh, capacity: 1, kind: 'private', address: 'Chung cư Golden Palace, Mễ Trì', payFlow: 'direct', referralPercent: 40, feeMode: 'month', fee: 2_400_000, pattern: [{ weekday: 2, start: '20:00' }, { weekday: 4, start: '20:00' }] });
await cls({ code: 'GS-003', name: 'Gia sư Anh 3 (chờ ghép gia sư)', courseId: cAnh, grade: 'Lớp 3', teacherId: null, capacity: 1, kind: 'private', address: '7 Nguyễn Tuân, Thanh Xuân', referralPercent: 30, feeMode: 'session', fee: 180_000, pattern: [{ weekday: 7, start: '16:00' }], startDay: addDays(today, 7) });

// ---------- học sinh
const people = [
  ['Nguyễn Minh Anh', 'Lớp 9', 'Hoàng Thị Mai', 'Mẹ', '0903111001'],
  ['Trần Đức Huy', 'Lớp 9', 'Trần Văn Hùng', 'Bố', '0903111002'],
  ['Lê Phương Linh', 'Lớp 9', 'Nguyễn Thu Hà', 'Mẹ', '0903111003'],
  ['Phạm Gia Bảo', 'Lớp 9', 'Phạm Quang Vinh', 'Bố', '0903111004'],
  ['Đỗ Khánh Vy', 'Lớp 12', 'Đỗ Thị Hương', 'Mẹ', '0903111005'],
  ['Vũ Hoàng Long', 'Lớp 12', 'Vũ Văn Sơn', 'Bố', '0903111006'],
  ['Bùi Thanh Tâm', 'Lớp 12', 'Bùi Thị Hạnh', 'Mẹ', '0903111007'],
  ['Ngô Bảo Ngọc', 'Lớp 8', 'Ngô Văn Thành', 'Bố', '0903111008'],
  ['Hoàng Nhật Minh', 'Lớp 8', 'Hoàng Thu Thủy', 'Mẹ', '0903111009'],
  ['Đặng Thùy Dung', 'Lớp 7', 'Đặng Văn Tú', 'Bố', '0903111010'],
  ['Phan Quốc Khánh', 'Lớp 7', 'Phan Thị Yến', 'Mẹ', '0903111011'],
  ['Mai Hải Yến', 'Lớp 6', 'Mai Thị Lan', 'Mẹ', '0903111012'],
  ['Trịnh Công Sơn', 'Lớp 11', 'Trịnh Văn Bình', 'Bố', '0903111013'],
  ['Cao Minh Quân', 'Lớp 9', 'Cao Thị Nga', 'Mẹ', '0903111014'],
];
const S = [];
for (const [i, [name, grade, parentName, parentRelation, parentPhone]] of people.entries()) {
  const s = await post('/students', { name, grade, parentName, parentRelation, parentPhone, school: grade === 'Lớp 12' || grade === 'Lớp 11' ? 'THPT Nhân Chính' : 'THCS Thanh Xuân', branchId: branch.id, source: ['Facebook', 'Phụ huynh giới thiệu', 'Zalo nhóm lớp'][i % 3], status: 'lead' });
  S.push(s.id);
}
const enroll = (studentId, classId, extra = {}) => post('/enrollments', { clientKey: key(), studentId, classId, startDay: start, ...extra });
const E = {};
for (const i of [0, 1, 2, 3]) E[i] = await enroll(S[i], kToan9);
for (const i of [4, 5, 6]) E[i] = await enroll(S[i], kToan12);
for (const i of [7, 8]) E[i] = await enroll(S[i], kVan8, { sessions: 0 });
for (const i of [9, 10]) E[i] = await enroll(S[i], kAnh7);
E[11] = await enroll(S[11], gs1, { sessions: 0 });
E[12] = await enroll(S[12], gs2);
// Học thử lớp Toán 9 từ hôm nay
E[13] = await enroll(S[13], kToan9, { trial: true, startDay: today });

// ---------- điểm danh các buổi đã qua
const pick = (seed) => (seed % 13 === 0 ? 'excused' : seed % 29 === 0 ? 'absent' : seed % 11 === 0 ? 'late' : 'present');
let seed = 1;
for (const classId of [kToan9, kToan12, kVan8, kAnh7, gs1, gs2]) {
  const ss = await get(`/sessions?from=${start}&to=${addDays(today, -1)}&classId=${classId}`);
  for (const s of ss) {
    const d = await get(`/sessions/${s.id}`);
    const items = d.roster.map((r) => {
      const status = pick(seed++);
      return { studentId: r.studentId, status, note: status === 'present' && seed % 5 === 0 ? 'Làm bài tốt, cần trình bày cẩn thận hơn' : '' };
    });
    await put(`/sessions/${s.id}/attendance`, { items, content: `Buổi ${s.seq}: chữa đề và bài mới`, homework: `Bài tập buổi ${s.seq} trong vở` });
  }
}

// ---------- học phí tháng, thu tiền, phí giới thiệu
const thisMonth = today.slice(0, 7);
const prevMonth = addDays(`${thisMonth}-01`, -1).slice(0, 7);
await post('/fees/monthly', { period: prevMonth, classId: null });
await post('/fees/monthly', { period: thisMonth, classId: null });
const pay = async (i, amount, method = 'cash') => post('/fees/receipts', { clientKey: key(), studentId: S[i], enrollmentId: null, amount, method, note: '' });
await pay(0, 2_400_000, 'transfer');
await pay(1, 1_200_000);
await pay(4, 3_000_000, 'transfer');
await pay(5, 1_500_000);
await pay(7, 480_000);
await pay(9, 2_000_000, 'transfer');
await pay(11, 1_000_000);
const refs = await get('/referrals?status=open');
const r1 = refs.find((r) => r.classId === gs1);
if (r1) await post(`/referrals/${r1.id}/pay`, { clientKey: key(), method: 'cash', note: '' });

// ---------- bảo lưu, kiểm tra
await post(`/enrollments/${E[10].id}/reserve`, { from: today, until: addDays(today, 14), reason: 'Ôn thi học kỳ ở trường' });
for (const i of [0, 1, 2, 3, 4, 5, 6])
  await post(`/students/${S[i]}/tests`, { day: addDays(today, -7), kind: 'quiz', classId: i < 4 ? kToan9 : kToan12, score: 6 + ((i * 7) % 8) / 2, maxScore: 10, resultLevel: '', comment: 'Bài kiểm tra 45 phút' });

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(
  outFile,
  `Tài khoản mẫu HOLO Tutor (${base}) — CHỈ ĐỂ THỬ, xóa tệp này sau khi dùng.\n\n` + accounts.map(([n, u, p]) => `${n}\n  tên đăng nhập: ${u}\n  mật khẩu: ${p}\n`).join('\n'),
  { mode: 0o600 },
);
console.log(`Đã tạo dữ liệu mẫu: 7 lớp (3 gia sư 1-1), ${S.length} học sinh, điểm danh, học phí, phí giới thiệu.`);
console.log(`Tài khoản và mật khẩu ghi ở: ${outFile}`);
