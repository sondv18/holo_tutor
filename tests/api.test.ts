// SPDX-License-Identifier: GPL-3.0-or-later
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, makeApp, setupOwner, type TestApp } from './helpers.ts';

describe('API', () => {
  let t: TestApp;
  let owner: Client;

  beforeAll(async () => {
    t = await makeApp();
    owner = await setupOwner(t.app);
  });
  afterAll(async () => {
    await t.app.close();
  });

  it('thiết lập lần đầu tạo sẵn một chi nhánh', async () => {
    expect((await owner.ok('GET', '/branches')).length).toBe(1);
  });

  it('khởi tạo một lần, chặn khởi tạo lại, chặn sai CSRF, sai Host', async () => {
    const again = await t.app.inject({ method: 'POST', url: '/api/v1/setup', headers: { host: '127.0.0.1' }, payload: { fullName: 'X', username: 'xxx', password: 'xxxxxxxx1' } });
    expect(again.statusCode).toBe(409);
    const me = await owner.ok('GET', '/auth/me');
    expect(me.role).toBe('owner');
    expect(me.permissions).toContain('settings.manage');
    const noCsrf = await t.app.inject({ method: 'PUT', url: '/api/v1/shop', headers: { host: '127.0.0.1', cookie: owner.cookie }, payload: { name: 'A' } });
    expect(noCsrf.statusCode).toBe(403);
    const badHost = await t.app.inject({ method: 'GET', url: '/api/v1/health', headers: { host: 'evil.com' } });
    expect(badHost.statusCode).toBe(421);
  });

  it('thông tin trung tâm: mặc định, chủ trung tâm sửa được', async () => {
    expect((await owner.ok('GET', '/shop')).name).toBe('HOLO Tutor');
    const s = await owner.ok('PUT', '/shop', { name: 'Anh Ngữ Sao Mai', address: '68 Lê Lợi', phone: '0900000000' });
    expect(s.name).toBe('Anh Ngữ Sao Mai');
    expect((await owner.req('PUT', '/shop', { name: '' })).statusCode).toBe(422);
  });

  it('tài khoản theo vai trò và phân quyền (đặc tả mục 9)', async () => {
    for (const [username, role] of [
      ['quanly', 'manager'],
      ['giaovu', 'academic'],
      ['thungan', 'cashier'],
      ['gvan', 'teacher'],
    ] as const) {
      const u = await owner.ok('POST', '/users', { username, fullName: username, role, password: 'matkhau123' });
      expect(u.role).toBe(role);
    }
    expect((await owner.req('POST', '/users', { username: 'x1', fullName: 'X', role: 'owner', password: 'matkhau123' })).statusCode).toBe(422);
    expect((await owner.req('POST', '/users', { username: 'quanly', fullName: 'Trùng', role: 'cashier', password: 'matkhau123' })).statusCode).toBe(409);

    // Thu ngân chưa gắn nhân sự mở màn Tiền công (luôn có trên menu): bảng rỗng, không 403
    const tn = new Client(t.app);
    await tn.login('thungan', 'matkhau123');
    const pr = await tn.req('GET', '/payroll?from=2026-12-01&to=2026-12-31');
    expect(pr.statusCode).toBe(200);
    expect(pr.json().rows).toEqual([]);

    const ql = new Client(t.app);
    const me = await ql.login('quanly', 'matkhau123');
    expect(me.permissions).toContain('fee.refund');
    expect(me.permissions).not.toContain('settings.manage');
    // Quản lý không sửa thông tin trung tâm, không quản lý tài khoản
    expect((await ql.req('PUT', '/shop', { name: 'X' })).statusCode).toBe(403);
    expect((await ql.req('GET', '/users')).statusCode).toBe(403);
    // Quản lý sửa hồ sơ nhân sự (màn Nhân sự) không gỡ, không đổi tài khoản đăng nhập đang gắn
    const gvUser = (await owner.ok('GET', '/users')).find((u: { username: string }) => u.username === 'gvan');
    const st = await owner.ok('POST', '/staff', { name: 'Cô Vân', phone: '', userId: gvUser.id, sort: 0, active: true, isTeacher: true, payKind: 'session', payRate: 0 });
    const edited = await ql.ok('PUT', `/staff/${st.id}`, { name: 'Cô Vân (sửa)', phone: '0900000000', userId: null, sort: 0, active: true, isTeacher: true, payKind: 'session', payRate: 0 });
    expect(edited.userId).toBe(gvUser.id);
    expect(edited.phone).toBe('0900000000');
    const created = await ql.ok('POST', '/staff', { name: 'Thầy mới', phone: '', userId: gvUser.id, sort: 0, active: true, isTeacher: true, payKind: 'session', payRate: 0 });
    expect(created.userId).toBeNull();

    const gv = new Client(t.app);
    expect((await gv.login('gvan', 'matkhau123')).permissions).toEqual(['class.view', 'attendance.mark']);
    expect((await gv.ok('GET', '/shop')).name).toBe('Anh Ngữ Sao Mai');
    expect((await gv.req('GET', '/students')).statusCode).toBe(403);

    // Không khóa được tài khoản chủ trung tâm
    const list = await owner.ok('GET', '/users');
    const own = list.find((u: { role: string }) => u.role === 'owner');
    expect((await owner.req('PUT', `/users/${own.id}`, { username: 'owner', fullName: 'Chủ', role: 'manager', active: false })).statusCode).toBe(403);
  });
});
