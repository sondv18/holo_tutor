// SPDX-License-Identifier: GPL-3.0-or-later
// Excel đơn hàng hằng ngày (phiếu thu học phí trong ngày): tùy chọn trong Sao lưu, mặc định bật, giữ 5 bản gần nhất.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';
import { exportOrdersExcel, ordersExcelDir, runDailyOrdersExcel } from '../apps/server/src/app/ordersExcel.ts';

// exceljs là phụ thuộc của apps/server, nạp từ đó để đọc lại file đã xuất.
const ExcelJS = createRequire(new URL('../apps/server/package.json', import.meta.url))('exceljs') as typeof import('exceljs');
const DAY = 86400_000;
let t: TestApp;
let owner: Client;
let clock = 0;
let dir = '';

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tu-oxl-'));
  process.env.TU_BACKUP_DIR = path.join(dir, 'backups');
  clock = Date.parse('2026-12-14T02:00:00Z'); // 9h sáng giờ Việt Nam
  t = await makeApp();
  (t.ctx.opts as { now?: () => number }).now = () => clock++;
  owner = await setupOwner(t.app);
  await owner.ok('PUT', '/shop', { name: 'Lớp học thêm Thử', timezone: 'Asia/Ho_Chi_Minh' });
});
afterEach(async () => {
  await t.app.close();
  delete process.env.TU_BACKUP_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

async function collect() {
  const s = await owner.ok('POST', '/students', { name: 'Nguyễn An', parentName: 'PH An', parentPhone: '0912345678' });
  await owner.ok('POST', '/fees/receipts', { clientKey: randomUUID(), studentId: s.id, amount: 1_000_000, method: 'cash', note: 'Học phí tháng 12' });
  const p2 = await owner.ok('POST', '/fees/receipts', { clientKey: randomUUID(), studentId: s.id, amount: 200_000, method: 'transfer' });
  await owner.ok('POST', `/fees/payments/${p2.id}/void`, { reason: 'Nhập nhầm' });
}
const nextDay = async () => {
  clock += DAY;
  owner = new Client(t.app);
  await owner.login('owner', 'owner12345'); // phiên cũ có thể hết hạn khi đồng hồ qua ngày
};

describe('Excel đơn hàng hằng ngày', () => {
  it('mặc định bật; hôm nay chưa xuất, qua ngày thì xuất đúng 1 file có phiếu thu (cả phiếu hủy); chạy lại không xuất trùng', async () => {
    expect((await owner.ok('GET', '/backups/orders-excel')).enabled).toBe(true);
    await collect();
    expect(await runDailyOrdersExcel(t.ctx)).toEqual([]); // ngày đang thu tiền chưa xuất
    await nextDay();
    expect(await runDailyOrdersExcel(t.ctx)).toEqual(['DonHang_2026-12-14.xlsx']);
    expect(await runDailyOrdersExcel(t.ctx)).toEqual([]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(ordersExcelDir(t.ctx), 'DonHang_2026-12-14.xlsx'));
    const ws = wb.getWorksheet('Phiếu thu')!;
    expect(ws.rowCount).toBe(3);
    const r = ws.getRow(2);
    expect(r.getCell(1).value).toBe('PT261214001');
    expect(r.getCell(2).value).toBe('09:00 14/12/2026');
    expect(r.getCell(4).value).toBe('Hoàn tất');
    expect(r.getCell(6).value).toBe('Nguyễn An');
    expect(r.getCell(8).value).toBe('Tiền mặt');
    expect(r.getCell(9).value).toBe(1_000_000);
    expect(ws.getColumn(9).numFmt).toBe('#,##0');
    expect(ws.getRow(3).getCell(4).value).toBe('Đã hủy');
    expect(ws.getRow(3).getCell(12).value).toBe('Nhập nhầm');
    expect(wb.getWorksheet('Khoản phí')).toBeTruthy();
  });

  it('API liệt kê và tải về; quản lý không có quyền; tên file lạ bị chặn', async () => {
    await collect();
    await nextDay();
    await runDailyOrdersExcel(t.ctx);
    const list = await owner.ok('GET', '/backups/orders-excel');
    expect(list.keep).toBe(5);
    expect(list.items.map((f: { name: string }) => f.name)).toEqual(['DonHang_2026-12-14.xlsx']);
    const dl = await owner.req('GET', '/backups/orders-excel/DonHang_2026-12-14.xlsx/download');
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toContain('spreadsheetml');
    expect((await owner.req('GET', '/backups/orders-excel/..%2Ftutor.db/download')).statusCode).toBe(422);
    expect((await owner.req('GET', '/backups/orders-excel/DonHang_2020-01-01.xlsx/download')).statusCode).toBe(404);
    await owner.ok('POST', '/users', { username: 'quanly', fullName: 'Quản lý', role: 'manager', password: 'matkhau123' });
    const m = new Client(t.app);
    await m.login('quanly', 'matkhau123');
    expect((await m.req('GET', '/backups/orders-excel')).statusCode).toBe(403);
    expect((await m.req('PUT', '/backups/orders-excel', { enabled: false })).statusCode).toBe(403);
    expect((await m.req('GET', '/backups/orders-excel/DonHang_2026-12-14.xlsx/download')).statusCode).toBe(403);
  });

  it('giữ 5 bản gần nhất, không xóa file khác', async () => {
    await collect();
    const d = ordersExcelDir(t.ctx);
    for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(d, `DonHang_2026-12-0${i}.xlsx`), 'x');
    fs.writeFileSync(path.join(d, 'ghi-chu.txt'), 'không phải file Excel đơn, không được xóa');
    expect(await exportOrdersExcel(t.ctx, '2026-12-14')).toBe('DonHang_2026-12-14.xlsx');
    expect(fs.readdirSync(d).filter((f) => f.startsWith('DonHang_')).sort()).toEqual([
      'DonHang_2026-12-03.xlsx',
      'DonHang_2026-12-04.xlsx',
      'DonHang_2026-12-05.xlsx',
      'DonHang_2026-12-06.xlsx',
      'DonHang_2026-12-14.xlsx',
    ]);
    expect(fs.existsSync(path.join(d, 'ghi-chu.txt'))).toBe(true);
  });

  it('máy tắt nhiều ngày: lúc bật lại xuất bù các ngày còn trong 5 ngày gần nhất, ngày không có đơn không tạo file', async () => {
    await collect(); // ngày 14
    clock += 2 * DAY;
    await owner.login('owner', 'owner12345');
    await collect(); // ngày 16
    clock += 2 * DAY; // bật lại ngày 18: xét 13 → 17
    expect(await runDailyOrdersExcel(t.ctx)).toEqual(['DonHang_2026-12-14.xlsx', 'DonHang_2026-12-16.xlsx']);
    expect(await exportOrdersExcel(t.ctx, '2026-12-15')).toBeNull();
    clock += 10 * DAY; // tắt máy lâu: ngày cũ hơn 5 ngày không xuất, không có đơn thì không tạo file
    expect(await runDailyOrdersExcel(t.ctx)).toEqual([]);
    expect(t.ctx.getMeta('orders_excel_last_day')).toBe('2026-12-27');
  });

  it('tắt tùy chọn thì không xuất', async () => {
    expect((await owner.ok('PUT', '/backups/orders-excel', { enabled: false })).enabled).toBe(false);
    expect((await owner.ok('GET', '/backups/orders-excel')).enabled).toBe(false);
    await collect();
    await nextDay();
    expect(await runDailyOrdersExcel(t.ctx)).toEqual([]);
    expect(fs.readdirSync(ordersExcelDir(t.ctx))).toEqual([]);
  });
});
