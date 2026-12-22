// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất Excel danh sách đơn hằng ngày, cất cạnh bản sao lưu (tùy chọn trong Sao lưu, mặc định bật).
// File Excel đọc được bằng Excel/Google Sheets mà không cần phần mềm: phòng khi máy hỏng hoặc cần đối chiếu nhanh.
//
// KHUÔN CHUNG cho các app HOLO (mẫu: HOLO POS): phần riêng của từng ngành chỉ là hàm dailyOrderSheets() bên dưới
// (đơn là gì, cột nào). Phần còn lại (lịch xuất, tên file, giữ 5 bản, tải về) giữ nguyên.
// Ứng dụng này chưa có thư mục sao lưu ngoài nên chỉ lưu trong <thư mục sao lưu>/excel.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { addDays, CHARGE_KIND_LABELS, PAY_METHOD_LABELS, type ChargeKind, type PayMethod } from '@tutor/shared';
import type { AppContext } from '../core/context.ts';
import { backupOptions } from '../core/backup.ts';
import { badRequest, notFound } from '../core/errors.ts';
import type { Row } from '../db/database.ts';
import { getShop, shopDay } from './shop.ts';

/** Số file Excel giữ lại. */
export const ORDERS_EXCEL_KEEP = 5;
/** Khi máy tắt nhiều ngày, lúc bật lại xuất bù tối đa từng này ngày gần nhất. */
const CATCH_UP_DAYS = ORDERS_EXCEL_KEEP;
const SETTING = 'backupOrdersExcel';
const NAME_RE = /^DonHang_\d{4}-\d{2}-\d{2}\.xlsx$/;
const fileName = (day: string) => `DonHang_${day}.xlsx`;

type ColType = 'text' | 'money' | 'number' | 'datetime';
export interface Sheet {
  title: string;
  columns: { key: string; header: string; type?: ColType }[];
  rows: Record<string, unknown>[];
}

export function ordersExcelEnabled(ctx: AppContext): boolean {
  return ctx.getSetting<boolean>(SETTING, true);
}
export function setOrdersExcelEnabled(ctx: AppContext, on: boolean): void {
  ctx.setSetting(SETTING, on);
}

export function ordersExcelDir(ctx: AppContext): string {
  const d = path.join(backupOptions(ctx.opts.dataDir).dir, 'excel');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const status = (s: unknown) => (s === 'void' ? 'Đã hủy' : 'Hoàn tất');

/**
 * PHẦN RIÊNG TỪNG APP: các trang tính cho đơn của một ngày (yyyy-mm-dd, theo cột ngày nghiệp vụ `day`).
 * HOLO Tutor: trang Phiếu thu (phiếu thu và phiếu hoàn học phí, cả phiếu đã hủy)
 * + trang Khoản phí (học phí ghi danh, học phí tháng / buổi, điều chỉnh lập trong ngày).
 */
export function dailyOrderSheets(ctx: AppContext, day: string): Sheet[] {
  const payments = ctx.db.all<Row>(
    `SELECT p.code, p.kind, p.created_at, p.status, p.method, p.amount, p.note, p.void_reason,
            s.code AS student_code, s.name AS student_name, c.code AS class_code, u.full_name AS by_name
     FROM fee_payments p JOIN students s ON s.id = p.student_id
       LEFT JOIN enrollments e ON e.id = p.enrollment_id LEFT JOIN classes c ON c.id = e.class_id
       LEFT JOIN users u ON u.id = p.created_by
     WHERE p.day = ? ORDER BY p.created_at`,
    day,
  );
  const charges = ctx.db.all<Row>(
    `SELECT f.kind, f.period, f.sessions, f.amount, f.discount, f.discount_reason, f.net, f.note, f.status, f.void_reason, f.created_at,
            s.code AS student_code, s.name AS student_name, c.code AS class_code
     FROM fee_charges f JOIN students s ON s.id = f.student_id
       LEFT JOIN enrollments e ON e.id = f.enrollment_id LEFT JOIN classes c ON c.id = e.class_id
     WHERE f.day = ? ORDER BY f.created_at`,
    day,
  );
  return [
    {
      title: 'Phiếu thu',
      columns: [
        { key: 'code', header: 'Số phiếu' },
        { key: 'at', header: 'Giờ lập', type: 'datetime' },
        { key: 'kind', header: 'Loại' },
        { key: 'status', header: 'Trạng thái' },
        { key: 'studentCode', header: 'Mã học sinh' },
        { key: 'student', header: 'Học sinh' },
        { key: 'cls', header: 'Lớp' },
        { key: 'method', header: 'Hình thức' },
        { key: 'amount', header: 'Số tiền', type: 'money' },
        { key: 'by', header: 'Người lập' },
        { key: 'note', header: 'Ghi chú' },
        { key: 'voidReason', header: 'Lý do hủy' },
      ],
      rows: payments.map((p) => ({
        code: p.code,
        at: p.created_at,
        kind: p.kind === 'refund' ? 'Phiếu hoàn' : 'Phiếu thu',
        status: status(p.status),
        studentCode: p.student_code,
        student: p.student_name,
        cls: p.class_code ?? '',
        method: PAY_METHOD_LABELS[p.method as PayMethod] ?? p.method,
        amount: p.kind === 'refund' ? -(p.amount as number) : p.amount,
        by: p.by_name ?? '',
        note: p.note,
        voidReason: p.void_reason ?? '',
      })),
    },
    {
      title: 'Khoản phí',
      columns: [
        { key: 'at', header: 'Giờ lập', type: 'datetime' },
        { key: 'studentCode', header: 'Mã học sinh' },
        { key: 'student', header: 'Học sinh' },
        { key: 'cls', header: 'Lớp' },
        { key: 'kind', header: 'Loại' },
        { key: 'period', header: 'Kỳ' },
        { key: 'sessions', header: 'Số buổi', type: 'number' },
        { key: 'amount', header: 'Số tiền', type: 'money' },
        { key: 'discount', header: 'Giảm giá', type: 'money' },
        { key: 'discountReason', header: 'Lý do giảm' },
        { key: 'net', header: 'Phải thu', type: 'money' },
        { key: 'status', header: 'Trạng thái' },
        { key: 'note', header: 'Ghi chú' },
        { key: 'voidReason', header: 'Lý do hủy' },
      ],
      rows: charges.map((f) => ({
        at: f.created_at,
        studentCode: f.student_code,
        student: f.student_name,
        cls: f.class_code ?? '',
        kind: CHARGE_KIND_LABELS[f.kind as ChargeKind] ?? f.kind,
        period: f.period ?? '',
        sessions: f.sessions,
        amount: f.amount,
        discount: f.discount,
        discountReason: f.discount_reason,
        net: f.net,
        status: f.status === 'void' ? 'Đã hủy' : 'Hiệu lực',
        note: f.note,
        voidReason: f.void_reason ?? '',
      })),
    },
  ];
}

/** Giờ dạng hh:mm dd/mm/yyyy theo múi giờ cửa hàng (không có thì theo máy). */
function fmtTime(ctx: AppContext, ms: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: getShop(ctx).timezone || undefined,
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const g = (k: string) => parts.find((x) => x.type === k)!.value;
  return `${g('hour')}:${g('minute')} ${g('day')}/${g('month')}/${g('year')}`;
}

async function toXlsx(ctx: AppContext, sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = getShop(ctx).name;
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.title.slice(0, 31));
    ws.addRow(s.columns.map((c) => c.header));
    ws.getRow(1).font = { bold: true };
    for (const r of s.rows) ws.addRow(s.columns.map((c) => (c.type === 'datetime' ? fmtTime(ctx, r[c.key] as number) : (r[c.key] ?? ''))));
    s.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.type === 'money' ? 16 : c.type === 'datetime' ? 18 : Math.max(12, c.header.length + 2);
      if (c.type === 'money') col.numFmt = '#,##0';
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function prune(dir: string): void {
  const files = fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse();
  for (const f of files.slice(ORDERS_EXCEL_KEEP)) fs.rmSync(path.join(dir, f), { force: true });
}

/** Ghi file Excel của một ngày (ghi đè nếu đã có). Ngày không có đơn thì không tạo file. Trả tên file hoặc null. */
export async function exportOrdersExcel(ctx: AppContext, day: string): Promise<string | null> {
  const sheets = dailyOrderSheets(ctx, day);
  if (sheets.every((s) => s.rows.length === 0)) return null;
  const name = fileName(day);
  const dir = ordersExcelDir(ctx);
  fs.writeFileSync(path.join(dir, name), await toXlsx(ctx, sheets));
  prune(dir);
  return name;
}

/**
 * Gọi định kỳ (cùng nhịp sao lưu hằng ngày). Xuất các ngày đã kết thúc chưa xuất, tối đa CATCH_UP_DAYS ngày gần nhất.
 * Ngày hôm nay chưa xuất vì còn đang thu tiền.
 */
export async function runDailyOrdersExcel(ctx: AppContext): Promise<string[]> {
  if (!ordersExcelEnabled(ctx)) return [];
  const today = shopDay(ctx);
  const yesterday = addDays(today, -1);
  const last = ctx.getMeta('orders_excel_last_day') ?? '';
  if (last >= yesterday) return [];
  const done: string[] = [];
  for (let back = CATCH_UP_DAYS; back >= 1; back--) {
    const day = addDays(today, -back);
    if (day <= last) continue;
    const name = await exportOrdersExcel(ctx, day);
    if (name) done.push(name);
  }
  ctx.setMeta('orders_excel_last_day', yesterday);
  return done;
}

/** Kiểm tra mỗi giờ (lần đầu sau 1 phút). */
export function scheduleDailyOrdersExcel(ctx: AppContext, log: (msg: string, err?: unknown) => void): NodeJS.Timeout {
  const tick = () => {
    runDailyOrdersExcel(ctx).then(
      (names) => names.length && log(`orders excel ok: ${names.join(', ')}`),
      (e) => log('orders excel failed', e),
    );
  };
  setTimeout(tick, 60_000).unref();
  const t = setInterval(tick, 3600_000);
  t.unref();
  return t;
}

export function listOrdersExcel(ctx: AppContext) {
  const dir = ordersExcelDir(ctx);
  return fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse()
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f, size: st.size, createdAt: st.mtimeMs };
    });
}

export function readOrdersExcel(ctx: AppContext, name: string): Buffer {
  if (!NAME_RE.test(name)) throw badRequest('Tên file không hợp lệ');
  const f = path.join(ordersExcelDir(ctx), name);
  if (!fs.existsSync(f)) throw notFound('File');
  return fs.readFileSync(f);
}
