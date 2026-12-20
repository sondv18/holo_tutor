// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo theo khoảng ngày (ngày, tuần, tháng) và xuất Excel cho báo cáo, bảng tiền công.
import ExcelJS from 'exceljs';
import { PAY_METHODS, PAY_METHOD_LABELS, STUDENT_STATUS_LABELS, translate, type Lang, type PayMethod, type ReportDto } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { requirePerm } from './perm.ts';
import { payroll } from './payroll.ts';
import { getShop, shopDay } from './shop.ts';
import { listDebts } from './fees.ts';
import { listStudents } from './students.ts';

export function report(ctx: AppContext, actor: Actor, from: string, to: string): ReportDto {
  requirePerm(actor, 'report.view');
  const br = actor.branchId;
  const one = (sql: string, ...p: (string | number | null)[]) => ctx.db.get<Row>(sql, ...p)!;
  const all = (sql: string, ...p: (string | number | null)[]) => ctx.db.all<Row>(sql, ...p);
  const inBranch = '(? IS NULL OR c.branch_id = ?)';
  // Tuyển sinh: ghi danh tạo trong kỳ (theo ngày bắt đầu), không tính ghi danh sinh ra do chuyển lớp
  const enr = one(
    `SELECT COUNT(*) AS n FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.from_enrollment_id IS NULL AND e.start_day >= ? AND e.start_day <= ? AND ${inBranch}`,
    from,
    to,
    br,
    br,
  ).n as number;
  const newStudents = one(
    `SELECT COUNT(*) AS n FROM (SELECT e.student_id, MIN(e.start_day) AS d FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE ${inBranch} GROUP BY e.student_id) WHERE d >= ? AND d <= ?`,
    br,
    br,
    from,
    to,
  ).n as number;
  const ended = (st: string) =>
    one(`SELECT COUNT(*) AS n FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.status = ? AND e.end_day >= ? AND e.end_day <= ? AND ${inBranch}`, st, from, to, br, br).n as number;
  // Chuyên cần
  const att = { total: 0, present: 0, late: 0, excused: 0, absent: 0, rate: 0 };
  for (const r of all(
    `SELECT a.status, COUNT(*) AS n FROM attendance a JOIN class_sessions s ON s.id = a.session_id JOIN classes c ON c.id = s.class_id WHERE s.day >= ? AND s.day <= ? AND ${inBranch} GROUP BY a.status`,
    from,
    to,
    br,
    br,
  )) {
    att[r.status as 'present'] = r.n;
    att.total += r.n;
  }
  att.rate = att.total ? Math.round(((att.present + att.late) * 1000) / att.total) / 10 : 0;
  // Tái đăng ký: học sinh có ghi danh hoàn thành / thôi học trong kỳ và đã có ghi danh mới (không phải do chuyển lớp) bắt đầu từ ngày đó
  const endedRows = all(
    `SELECT DISTINCT e.student_id, e.end_day FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.status IN ('completed','withdrawn') AND e.end_day >= ? AND e.end_day <= ? AND ${inBranch}`,
    from,
    to,
    br,
    br,
  );
  const students = new Map<string, string>();
  for (const r of endedRows) if (!students.has(r.student_id) || students.get(r.student_id)! > r.end_day) students.set(r.student_id, r.end_day);
  let renewed = 0;
  for (const [sid, d] of students)
    if (ctx.db.get('SELECT 1 FROM enrollments WHERE student_id = ? AND from_enrollment_id IS NULL AND (end_day IS NULL OR end_day > ?)', sid, d)) renewed++;
  const renewal = { ended: students.size, renewed, rate: students.size ? Math.round((renewed * 1000) / students.size) / 10 : 0 };
  // Học phí
  const chg = `FROM fee_charges f JOIN students st ON st.id = f.student_id WHERE f.status = 'open' AND f.day >= ? AND f.day <= ? AND (? IS NULL OR st.branch_id = ? OR st.branch_id IS NULL)`;
  const tot = one(`SELECT COALESCE(SUM(f.net),0) AS net, COALESCE(SUM(f.discount),0) AS discount ${chg}`, from, to, br, br);
  const byCourse = all(
    `SELECT co.id, co.name, COUNT(DISTINCT f.enrollment_id) AS n, SUM(f.net) AS s FROM fee_charges f JOIN enrollments e ON e.id = f.enrollment_id JOIN classes c ON c.id = e.class_id
     JOIN courses co ON co.id = c.course_id WHERE f.status = 'open' AND f.day >= ? AND f.day <= ? AND ${inBranch} GROUP BY co.id ORDER BY s DESC`,
    from,
    to,
    br,
    br,
  ).map((r) => ({ courseId: r.id as string, name: r.name as string, enrollments: r.n as number, charged: r.s as number }));
  const pay = `FROM fee_payments p JOIN students st ON st.id = p.student_id WHERE p.status = 'done' AND p.day >= ? AND p.day <= ? AND (? IS NULL OR st.branch_id = ? OR st.branch_id IS NULL)`;
  const byMethod = Object.fromEntries(PAY_METHODS.map((m) => [m, 0])) as Record<PayMethod, number>;
  let collected = 0;
  let refunded = 0;
  for (const r of all(`SELECT p.kind, p.method, SUM(p.amount) AS s ${pay} GROUP BY p.kind, p.method`, from, to, br, br)) {
    const v = r.kind === 'receipt' ? r.s : -r.s;
    byMethod[r.method as PayMethod] += v;
    if (r.kind === 'receipt') collected += r.s;
    else refunded += r.s;
  }
  const byDay = all(
    `SELECT p.day, SUM(CASE WHEN p.kind = 'receipt' THEN p.amount ELSE 0 END) AS c, SUM(CASE WHEN p.kind = 'refund' THEN p.amount ELSE 0 END) AS r ${pay} GROUP BY p.day ORDER BY p.day`,
    from,
    to,
    br,
    br,
  ).map((r) => ({ day: r.day as string, collected: r.c as number, refunded: r.r as number }));
  const debts = listDebts(ctx, { ...actor, role: 'owner' }, {}).filter((d) => d.balance > 0);
  // Sĩ số, chuyên cần từng lớp đang mở
  const classes = all(
    `SELECT c.id, c.code, c.name, c.capacity, c.total_sessions,
       (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id AND e.status IN ('active','reserved')) AS enrolled,
       (SELECT COUNT(*) FROM class_sessions x WHERE x.class_id = c.id AND x.status = 'done') AS done,
       (SELECT COUNT(*) FROM attendance a JOIN class_sessions x ON x.id = a.session_id WHERE x.class_id = c.id AND x.day >= ? AND x.day <= ?) AS att_total,
       (SELECT COUNT(*) FROM attendance a JOIN class_sessions x ON x.id = a.session_id WHERE x.class_id = c.id AND x.day >= ? AND x.day <= ? AND a.status IN ('present','late')) AS att_ok
     FROM classes c WHERE c.status IN ('open','planned') AND ${inBranch} ORDER BY c.code`,
    from,
    to,
    from,
    to,
    br,
    br,
  ).map((r) => ({
    classId: r.id as string,
    code: r.code as string,
    name: r.name as string,
    enrolled: r.enrolled as number,
    capacity: r.capacity as number,
    sessionsDone: r.done as number,
    totalSessions: r.total_sessions as number,
    attendanceRate: r.att_total ? Math.round(((r.att_ok as number) * 1000) / (r.att_total as number)) / 10 : 0,
  }));
  const teachers = payroll(ctx, actor, from, to)
    .rows.filter((r) => r.sessions)
    .map((r) => ({ staffId: r.staffId, name: r.name, sessions: r.sessions, minutes: r.minutes, teachPay: r.teachPay }))
    .sort((a, b) => b.sessions - a.sessions);
  const cash = all('SELECT kind, category, SUM(amount) AS amount FROM cash_entries WHERE deleted_at IS NULL AND day >= ? AND day <= ? GROUP BY kind, category ORDER BY kind, amount DESC', from, to).map(
    (r) => ({ kind: r.kind as 'in' | 'out', category: r.category as string, amount: r.amount as number }),
  );
  // Buổi thực học theo học sinh trong kỳ (BR-41 báo cáo), học phí còn thiếu hiện tại
  const balances = new Map(listDebts(ctx, { ...actor, role: 'owner' }, { all: true }).map((d) => [d.studentId, d.balance]));
  const studentRows = all(
    `SELECT st.id, st.code, st.name,
       SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS studied,
       SUM(CASE WHEN a.status = 'excused' THEN 1 ELSE 0 END) AS excused,
       SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent
     FROM attendance a JOIN class_sessions s ON s.id = a.session_id JOIN classes c ON c.id = s.class_id JOIN students st ON st.id = a.student_id
     WHERE s.day >= ? AND s.day <= ? AND ${inBranch} GROUP BY st.id ORDER BY st.name COLLATE NOCASE`,
    from,
    to,
    br,
    br,
  ).map((r) => ({ studentId: r.id as string, code: r.code as string, name: r.name as string, studied: r.studied as number, excused: r.excused as number, absent: r.absent as number, balance: balances.get(r.id) ?? 0 }));
  // Phí giới thiệu lập trong kỳ: ngày theo múi giờ trung tâm (không dùng date(..., 'unixepoch') là ngày UTC)
  const ref = { n: 0, paid: 0, open: 0 };
  for (const r of all(`SELECT f.amount, f.status, f.created_at FROM referral_fees f JOIN classes c ON c.id = f.class_id WHERE f.status <> 'void' AND ${inBranch}`, br, br)) {
    const d = shopDay(ctx, r.created_at as number);
    if (d < from || d > to) continue;
    ref.n++;
    if (r.status === 'paid') ref.paid += r.amount as number;
    else if (r.status === 'open') ref.open += r.amount as number;
  }
  return {
    from,
    to,
    students: studentRows,
    referral: { count: ref.n, paid: ref.paid, open: ref.open },
    newEnrollments: enr,
    newStudents,
    transfers: ended('transferred'),
    withdrawals: ended('withdrawn'),
    attendance: att,
    renewal,
    byCourse,
    charged: tot.net,
    discount: tot.discount,
    collected,
    refunded,
    byMethod,
    byDay,
    debtTotal: debts.reduce((a, d) => a + d.balance, 0),
    debtStudents: debts.length,
    classes,
    teachers,
    cash,
    cashIn: cash.filter((c) => c.kind === 'in').reduce((a, c) => a + c.amount, 0),
    cashOut: cash.filter((c) => c.kind === 'out').reduce((a, c) => a + c.amount, 0),
  };
}

// ---------- Excel
const MONEY = '#,##0';

function sheet(wb: ExcelJS.Workbook, name: string, title: string, head: string[], rows: (string | number)[][], moneyCols: number[]) {
  const ws = wb.addWorksheet(name.slice(0, 31));
  ws.addRow([title]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const h = ws.addRow(head);
  h.font = { bold: true };
  h.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  });
  for (const r of rows) ws.addRow(r);
  ws.columns.forEach((c, i) => {
    c.width = i === 0 ? 24 : 15;
    if (moneyCols.includes(i)) c.numFmt = MONEY;
  });
  return ws;
}

export async function reportXlsx(ctx: AppContext, actor: Actor, from: string, to: string, lang: Lang): Promise<Buffer> {
  const r = report(ctx, actor, from, to);
  const tr = (s: string) => translate(lang, s);
  const range = `${getShop(ctx).name} · ${from} → ${to}`;
  const wb = new ExcelJS.Workbook();
  sheet(
    wb,
    tr('Tổng quan'),
    `${tr('Báo cáo')} ${range}`,
    [tr('Chỉ tiêu'), tr('Giá trị')],
    [
      [tr('Ghi danh mới'), r.newEnrollments],
      [tr('Học sinh mới'), r.newStudents],
      [tr('Chuyển lớp'), r.transfers],
      [tr('Thôi học'), r.withdrawals],
      [tr('Tỷ lệ chuyên cần (%)'), r.attendance.rate],
      [tr('Tỷ lệ tái đăng ký (%)'), r.renewal.rate],
      [tr('Phải thu thuần'), r.charged],
      [tr('Giảm giá'), r.discount],
      [tr('Đã thu'), r.collected],
      [tr('Đã hoàn'), r.refunded],
      ...PAY_METHODS.map((m) => [tr(PAY_METHOD_LABELS[m]), r.byMethod[m]] as [string, number]),
      [tr('Công nợ hiện tại'), r.debtTotal],
      [tr('Phí giới thiệu gia sư đã thu'), r.referral.paid],
      [tr('Phí giới thiệu gia sư chưa thu'), r.referral.open],
      [tr('Thu khác'), r.cashIn],
      [tr('Chi'), r.cashOut],
    ],
    [1],
  );
  sheet(wb, tr('Theo khóa'), range, [tr('Môn học'), tr('Ghi danh'), tr('Phải thu thuần')], r.byCourse.map((c) => [c.name, c.enrollments, c.charged]), [2]);
  sheet(
    wb,
    tr('Lớp'),
    range,
    [tr('Mã lớp'), tr('Tên lớp'), tr('Sĩ số'), tr('Tối đa'), tr('Buổi đã dạy'), tr('Tổng số buổi'), tr('Chuyên cần (%)')],
    r.classes.map((c) => [c.code, c.name, c.enrolled, c.capacity, c.sessionsDone, c.totalSessions, c.attendanceRate]),
    [],
  );
  sheet(
    wb,
    tr('Học sinh'),
    range,
    [tr('Mã'), tr('Học sinh'), tr('Buổi thực học'), tr('Nghỉ có phép'), tr('Nghỉ không phép'), tr('Học phí còn thiếu')],
    r.students.map((x) => [x.code, x.name, x.studied, x.excused, x.absent, Math.max(0, x.balance)]),
    [5],
  );
  sheet(wb, tr('Giáo viên'), range, [tr('Giáo viên'), tr('Buổi dạy'), tr('Số giờ'), tr('Tiền dạy')], r.teachers.map((t) => [t.name, t.sessions, Math.round(t.minutes / 6) / 10, t.teachPay]), [3]);
  sheet(wb, tr('Thực thu'), range, [tr('Ngày'), tr('Đã thu'), tr('Đã hoàn')], r.byDay.map((d) => [d.day, d.collected, d.refunded]), [1, 2]);
  sheet(wb, tr('Thu chi'), range, [tr('Nhóm'), tr('Loại'), tr('Số tiền')], r.cash.map((c) => [c.category, tr(c.kind === 'in' ? 'Thu' : 'Chi'), c.amount]), [2]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function payrollXlsx(ctx: AppContext, actor: Actor, from: string, to: string, lang: Lang): Promise<Buffer> {
  const p = payroll(ctx, actor, from, to);
  const tr = (s: string) => translate(lang, s);
  const wb = new ExcelJS.Workbook();
  const head = [tr('Nhân sự'), tr('Buổi dạy'), tr('Số giờ'), tr('Tiền dạy'), tr('Thưởng'), tr('Lương cứng'), tr('Phạt'), tr('Tạm ứng'), tr('Phí giới thiệu'), tr('Còn nhận')];
  const line = (n: string, r: Omit<(typeof p.rows)[number], 'staffId' | 'name'>) => [n, r.sessions, Math.round(r.minutes / 6) / 10, r.teachPay, r.bonus, r.salary, r.penalty, r.advance, r.referral, r.net];
  const ws = sheet(wb, tr('Tiền công'), `${tr('Bảng tiền công')} ${getShop(ctx).name} · ${from} → ${to}`, head, [...p.rows.map((r) => line(r.name, r)), line(tr('Tổng'), p.total)], [3, 4, 5, 6, 7, 8, 9]);
  ws.lastRow!.font = { bold: true };
  sheet(
    wb,
    tr('Khoản điều chỉnh'),
    `${from} → ${to}`,
    [tr('Ngày'), tr('Nhân sự'), tr('Loại'), tr('Số tiền'), tr('Ghi chú')],
    p.items.map((i) => [i.day, i.staffName, tr({ bonus: 'Thưởng', penalty: 'Phạt', advance: 'Tạm ứng', salary: 'Lương cứng' }[i.kind]), i.amount, i.note]),
    [3],
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function studentsXlsx(ctx: AppContext, actor: Actor, lang: Lang): Promise<Buffer> {
  const tr = (s: string) => translate(lang, s);
  const wb = new ExcelJS.Workbook();
  const list = listStudents(ctx, actor, { all: true });
  sheet(
    wb,
    tr('Học sinh'),
    `${tr('Danh sách học sinh')} ${getShop(ctx).name}`,
    [tr('Mã'), tr('Họ tên'), tr('Ngày sinh'), tr('SĐT'), tr('Phụ huynh'), tr('SĐT phụ huynh'), tr('Trạng thái'), tr('Lớp đang học'), tr('Công nợ')],
    list.map((s) => [s.code, s.name, s.birthDay, s.phone, s.parentName, s.parentPhone, tr(STUDENT_STATUS_LABELS[s.status]), s.activeClasses.join(', '), s.balance]),
    [8],
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function debtsXlsx(ctx: AppContext, actor: Actor, lang: Lang): Promise<Buffer> {
  const tr = (s: string) => translate(lang, s);
  const wb = new ExcelJS.Workbook();
  sheet(
    wb,
    tr('Công nợ'),
    `${tr('Công nợ học phí')} ${getShop(ctx).name}`,
    [tr('Mã'), tr('Họ tên'), tr('SĐT'), tr('SĐT phụ huynh'), tr('Phải thu'), tr('Đã thu'), tr('Đã hoàn'), tr('Còn nợ')],
    listDebts(ctx, actor, {}).map((d) => [d.code, d.name, d.phone, d.parentPhone, d.charged, d.paid, d.refunded, d.balance]),
    [4, 5, 6, 7],
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}
