// SPDX-License-Identifier: GPL-3.0-or-later
// Kiểm thử module Hướng dẫn: lưu trữ, lọc vai trò, checklist, What's New, bản dịch và selector data-tour.
// Chỉ nạp các file thuần (không React, không Driver.js).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { permissionsOf, type SystemRole } from '@tutor/shared';
import { OnbStorage, normalize, storageKey, type KV } from './storage.ts';
import {
  autoStartJourney,
  autoStartTour,
  canView,
  checklistProgress,
  computeChecklist,
  journeySegments,
  nextPos,
  prevPos,
  resumePosition,
  routeAt,
  routeMatches,
  segmentForRoute,
  startStepForRoute,
  stepCounter,
  stepsForDevice,
  tourStatus,
  toursForRoute,
  visibleTours,
} from './registry.ts';
import { compareVersions, pendingWhatsNew } from './version.ts';
import { CHECKLIST, CHECKLIST_PERM, FULL_JOURNEY, JOURNEYS, TOURS } from './tours/index.ts';
import EN from './i18n.en.ts';
import type { TourDef, Viewer } from './types.ts';

const memKV = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const viewer = (role: SystemRole): Viewer => ({ role, permissions: permissionsOf(role) });

describe('Storage (localStorage theo tài khoản + cửa hàng)', () => {
  it('khóa tách theo app, cửa hàng, tài khoản', () => {
    expect(storageKey('center', 'S1', 'U1')).toBe('holo.onb.v1:center:S1:U1');
    const kv = memKV();
    const a = new OnbStorage('center', 'S1', 'U1', kv);
    const b = new OnbStorage('center', 'S1', 'U2', kv);
    a.markSeen('sales', 1, true, 100);
    expect(a.isSeen('sales')).toBe(true);
    expect(b.isSeen('sales')).toBe(false);
    expect(new OnbStorage('center', 'S1', 'U1', kv).get().seen.sales).toEqual({ at: 100, v: 1, completed: true });
  });

  it('dữ liệu hỏng / thiếu trường / sai kiểu => mặc định, không ném lỗi', () => {
    const kv = memKV();
    kv.setItem(storageKey('center', 'S', 'U'), '{không phải json');
    const s = new OnbStorage('center', 'S', 'U', kv);
    expect(s.get().enabled).toBe(true);
    expect(normalize({ enabled: 'x', seen: { a: { at: 'x' }, b: { at: 5 } }, events: { e: 'x', f: 3 }, checklist: null, lastVersion: 3 })).toEqual({
      enabled: true,
      seen: { b: { at: 5, v: 1, completed: false } },
      events: { f: 3 },
      checklist: { hidden: false, collapsed: false },
      lastVersion: null,
      resume: null,
    });
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: -1 } }).resume).toBeNull();
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: 2, at: 5 } }).resume).toEqual({ journeyId: 'j', tourId: 't', step: 2, at: 5 });
  });

  it('ghi lỗi (hết dung lượng) vẫn giữ trạng thái trong phiên', () => {
    const kv = memKV();
    kv.setItem = () => {
      throw new Error('QuotaExceeded');
    };
    const s = new OnbStorage('center', 'S', 'U', kv);
    s.setEnabled(false);
    expect(s.get().enabled).toBe(false);
  });

  it('sự kiện chỉ ghi lần đầu; reset giữ công tắc bật và phiên bản', () => {
    const s = new OnbStorage('center', 'S', 'U', memKV());
    s.recordEvent('visit:/reports', 1);
    s.recordEvent('visit:/reports', 2);
    expect(s.get().events['visit:/reports']).toBe(1);
    s.setLastVersion('2.0.2');
    s.setEnabled(false);
    s.setChecklist({ hidden: true });
    s.markSeen('welcome');
    s.setResume({ journeyId: 'j', tourId: 'sales', step: 1, at: 1 });
    let calls = 0;
    s.subscribe(() => calls++);
    s.reset();
    expect(calls).toBe(1);
    expect(s.get()).toEqual({ enabled: true, seen: {}, events: {}, checklist: { hidden: false, collapsed: false }, lastVersion: '2.0.2', resume: null });
  });

  it('phiên bản nội dung tour: xem bản cũ => "Có cập nhật"', () => {
    const s = new OnbStorage('center', 'S', 'U', memKV());
    const t: TourDef = { id: 'x', title: 'X', summary: '', steps: [], version: 2 };
    expect(tourStatus(t, s.get())).toBe('new');
    s.markSeen('x', 1);
    expect(tourStatus(t, s.get())).toBe('updated');
    expect(s.isSeen('x', 2)).toBe(false);
    s.markSeen('x', 2);
    expect(tourStatus(t, s.get())).toBe('seen');
  });
});

describe('Registry: lọc theo vai trò / quyền / màn', () => {
  const ids = (v: Viewer) => visibleTours(TOURS, v).map((t) => t.id);

  it('giáo viên / gia sư chỉ thấy Chào mừng, Lịch học, Điểm danh; thu ngân thêm học sinh, học phí', () => {
    expect(ids(viewer('teacher'))).toEqual(['welcome', 'schedule', 'attendance', 'payroll']);
    expect(ids(viewer('cashier'))).toEqual(['welcome', 'students', 'schedule', 'fees', 'cash', 'payroll']);
    expect(ids(viewer('academic'))).toEqual(['welcome', 'classes', 'students', 'schedule', 'attendance', 'fees', 'payroll']);
  });
  it('quản lý không thấy tour cần quyền cài đặt', () => {
    const m = ids(viewer('manager'));
    expect(m).toEqual(expect.arrayContaining(['catalog', 'staff', 'classes', 'students', 'schedule', 'attendance', 'fees', 'cash', 'payroll', 'reports']));
    expect(m).not.toContain('center-info');
  });
  it('chủ trung tâm thấy tất cả', () => {
    expect(ids(viewer('owner')).length).toBe(TOURS.length);
  });
  it('vai trò + quyền phải thỏa cả hai; chưa đăng nhập => không thấy gì', () => {
    const t: TourDef = { id: 'a', title: '', summary: '', roles: ['manager'], perms: ['report.view'], steps: [] };
    expect(canView(t, viewer('manager'))).toBe(true);
    expect(canView(t, viewer('owner'))).toBe(false);
    expect(canView(t, { role: 'manager', permissions: [] })).toBe(false);
    expect(canView(t, null)).toBe(false);
  });
  it('khớp màn theo từng đoạn đường dẫn', () => {
    expect(routeMatches('/', '/')).toBe(true);
    expect(routeMatches('/', '/schedule')).toBe(false);
    expect(routeMatches('/students', '/students')).toBe(true);
    expect(routeMatches('/students', '/students/abc')).toBe(true);
    expect(routeMatches('/students', '/students-x')).toBe(false);
  });
  it('nút ❓: tour của màn hiện tại, đã lọc quyền, không gồm What\'s New', () => {
    expect(toursForRoute(TOURS, '/schedule', viewer('teacher')).map((t) => t.id)).toEqual(['schedule']);
    expect(toursForRoute(TOURS, '/classes', viewer('cashier'))).toEqual([]);
    expect(toursForRoute(TOURS, '/classes', viewer('owner')).map((t) => t.id)).toEqual(['classes']);
    expect(toursForRoute(TOURS, '/students/abc', viewer('cashier')).map((t) => t.id)).toEqual(['students']);
    expect(toursForRoute(TOURS, '/dashboard', viewer('owner')).map((t) => t.id)).toEqual(['welcome', 'reports']);
  });
  it('hành trình đầy đủ tự hiện lần đầu cho chủ trung tâm, không cho nhân viên; tắt hướng dẫn => không tự hiện', () => {
    const s = new OnbStorage('center', 'S', 'U', memKV());
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())?.id).toBe(FULL_JOURNEY.id);
    for (const r of ['manager', 'academic', 'cashier', 'teacher'] as const) expect(autoStartJourney(JOURNEYS, TOURS, viewer(r), s.get()), r).toBeNull();
    expect(autoStartTour(TOURS, viewer('owner'), s.get())).toBeNull(); // tour lẻ không tự hiện nữa
    s.markSeen(FULL_JOURNEY.id);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())).toBeNull();
    s.reset();
    s.setEnabled(false);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('owner'), s.get())).toBeNull();
  });
});

describe('Hành trình liền mạch qua nhiều màn', () => {
  const ids = (v: Viewer) => journeySegments(FULL_JOURNEY, TOURS, v).map((t) => t.id);
  const tourOf = (id: string) => TOURS.find((x) => x.id === id)!;

  it('thứ tự nghiệp vụ lớp học thêm, gia sư; màn không có quyền bị bỏ qua', () => {
    expect(ids(viewer('owner'))).toEqual(['welcome', 'center-info', 'catalog', 'staff', 'classes', 'students', 'schedule', 'attendance', 'fees', 'cash', 'payroll', 'reports']);
    expect(ids(viewer('manager'))).toEqual(['welcome', 'catalog', 'staff', 'classes', 'students', 'schedule', 'attendance', 'fees', 'cash', 'payroll', 'reports']);
    expect(ids(viewer('academic'))).toEqual(['welcome', 'classes', 'students', 'schedule', 'attendance', 'fees', 'payroll']);
    expect(ids(viewer('cashier'))).toEqual(['welcome', 'students', 'schedule', 'fees', 'cash', 'payroll']);
    expect(ids(viewer('teacher'))).toEqual(['welcome', 'schedule', 'attendance', 'payroll']);
    expect(journeySegments({ id: 'x', title: '', summary: '', tourIds: ['khong-co', 'schedule'] }, TOURS, viewer('teacher')).map((x) => x.id)).toEqual(['schedule']);
  });

  it('chuyển bước qua màn: hết màn này sang bước đầu màn kế; lùi ở bước đầu về bước cuối màn trước; màn rỗng bị nhảy qua', () => {
    const lens = [3, 0, 2];
    expect(nextPos(lens, { seg: 0, step: 1 })).toEqual({ seg: 0, step: 2 });
    expect(nextPos(lens, { seg: 0, step: 2 })).toEqual({ seg: 2, step: 0 });
    expect(nextPos(lens, { seg: 2, step: 1 })).toBeNull();
    expect(prevPos(lens, { seg: 2, step: 0 })).toEqual({ seg: 0, step: 2 });
    expect(prevPos(lens, { seg: 0, step: 0 })).toBeNull();
  });

  it('bắt đầu từ màn hiện tại (nút ❓ ở màn 4 chạy màn 4 → hết)', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('owner'));
    expect(segmentForRoute(segs, '/catalog')).toBe(2);
    expect(segmentForRoute(segs, '/staff')).toBe(3);
    expect(segmentForRoute(segs, '/classes')).toBe(4);
    expect(segmentForRoute(segs, '/students/abc')).toBe(5);
    expect(segmentForRoute(segs, '/attendance')).toBe(7);
    expect(segmentForRoute(segs, '/dashboard')).toBe(0);
    expect(segmentForRoute(segs, '/audit')).toBe(-1);
    const st = tourOf('students');
    expect(startStepForRoute(st, stepsForDevice(st, true), '/students')).toBe(0);
    expect(routeAt(tourOf('welcome'), stepsForDevice(tourOf('welcome'), true), 0)).toBe('/dashboard');
    expect(routeAt(st, stepsForDevice(st, true), 2)).toBe('/students');
  });

  it('tiếp tục từ chỗ dừng; màn không còn (đổi quyền) => từ đầu', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('owner'));
    const r = (tourId: string, step: number) => ({ journeyId: FULL_JOURNEY.id, tourId, step, at: 1 });
    expect(resumePosition(segs, r('students', 2), true, FULL_JOURNEY.id)).toEqual({ seg: 5, step: 2 });
    expect(resumePosition(segs, r('fees', 1), false, FULL_JOURNEY.id)).toEqual({ seg: 8, step: 1 });
    const teacher = journeySegments(FULL_JOURNEY, TOURS, viewer('teacher'));
    expect(resumePosition(teacher, r('schedule', 1), true, FULL_JOURNEY.id)).toEqual({ seg: 1, step: 1 });
    expect(resumePosition(teacher, r('fees', 1), true, FULL_JOURNEY.id)).toBeNull();
    expect(resumePosition(segs, r('students', 1), true, 'khac')).toBeNull();
    expect(resumePosition(segs, null, true, FULL_JOURNEY.id)).toBeNull();
  });

  it('bộ đếm bước không tính bước bị bỏ qua', () => {
    // vd. tour Học sinh với tài khoản không được thêm học sinh: bước 0 bị bỏ
    expect(stepCounter(9, new Set([0]), 1)).toEqual({ current: 1, total: 8 });
    expect(stepCounter(9, new Set(), 0)).toEqual({ current: 1, total: 9 });
    expect(stepCounter(5, new Set([4]), 3)).toEqual({ current: 4, total: 4 });
  });

  it('mỗi màn trong hành trình có tên ngắn (nút "Tiếp: <màn> →") và màn đầu', () => {
    for (const id of FULL_JOURNEY.tourIds) {
      expect(tourOf(id).screen, id).toBeTruthy();
      expect(tourOf(id).routes?.length, id).toBeGreaterThan(0);
    }
  });
});

describe('Checklist người mới (tính từ dữ liệu thật)', () => {
  it('6 việc theo nghiệp vụ trung tâm, chỉ chủ trung tâm thấy', () => {
    expect(CHECKLIST.map((c) => c.id)).toEqual(['center-info', 'first-course', 'first-class', 'first-enroll', 'attendance', 'first-payment']);
    expect(permissionsOf('owner')).toContain(CHECKLIST_PERM);
    for (const r of ['manager', 'academic', 'cashier', 'teacher'] as const) expect(permissionsOf(r), r).not.toContain(CHECKLIST_PERM);
  });

  it('chỉ xong theo dữ liệu, xem tour không tính', () => {
    const s = new OnbStorage('center', 'S', 'U', memKV());
    s.markSeen('classes');
    const rows = computeChecklist(CHECKLIST, { hasClass: false, centerInfo: undefined }, s.get());
    expect(rows.find((r) => r.id === 'first-class')!.done).toBe(false);
    expect(checklistProgress(rows)).toEqual({ done: 0, total: 6, complete: false });
    const all = { centerInfo: true, hasCourse: true, hasClass: true, hasEnrollment: true, hasAttendance: true, hasPayment: true };
    const rows2 = computeChecklist(CHECKLIST, all, s.get());
    expect(rows2.every((r) => r.done && r.source === 'data')).toBe(true);
    expect(checklistProgress(rows2).complete).toBe(true);
  });

  it('việc không có dữ kiện (nếu thêm sau): xong khi xem tour hoặc quan sát điều hướng', () => {
    const s = new OnbStorage('center', 'S', 'U', memKV());
    const list = [{ id: 'r', title: 'R', tourId: 'reports', events: ['visit:/dashboard'] }];
    expect(computeChecklist(list, {}, s.get())[0]!.done).toBe(false);
    s.recordEvent('visit:/dashboard');
    expect(computeChecklist(list, {}, s.get())[0]).toMatchObject({ done: true, source: 'event' });
  });
});

describe("What's New theo số phiên bản", () => {
  const wn = (v: string): TourDef => ({ id: 'wn-' + v, title: '', summary: '', whatsNewVersion: v, steps: [] });
  const list = [wn('2.0.2'), wn('2.1.0'), wn('2.0.10')];
  it('so sánh phiên bản theo số', () => {
    expect(compareVersions('2.0.10', '2.0.9')).toBe(1);
    expect(compareVersions('2.0.2', '2.0.2')).toBe(0);
    expect(compareVersions('2.0', '2.0.1')).toBe(-1);
  });
  it('chỉ hiện sau khi cập nhật, một lần, lấy bản mới nhất trong khoảng', () => {
    expect(pendingWhatsNew(list, null, '2.0.2')).toBeNull(); // người dùng mới: không hiện
    expect(pendingWhatsNew(list, '2.0.2', '2.0.2')).toBeNull(); // chưa cập nhật
    expect(pendingWhatsNew(list, '2.0.1', '2.0.2')?.id).toBe('wn-2.0.2');
    expect(pendingWhatsNew(list, '2.0.1', '2.0.10')?.id).toBe('wn-2.0.10');
    expect(pendingWhatsNew(list, '2.0.1', '3.0.0')?.id).toBe('wn-2.1.0');
    expect(pendingWhatsNew(list, '2.1.0', '3.0.0')).toBeNull();
  });
  it('tour Có gì mới (nếu có) không vượt số phiên bản trong package.json', () => {
    // Bản đầu tiên chưa có tour Có gì mới; thêm tour với whatsNewVersion = số phiên bản sẽ phát hành.
    const pkg = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8')) as { version: string };
    for (const t of TOURS) if (t.whatsNewVersion) expect(compareVersions(t.whatsNewVersion, pkg.version), t.id).toBeLessThanOrEqual(0);
  });
});

describe('Nội dung tour', () => {
  it('mã tour không trùng, mỗi tour có bước, checklist trỏ tới tour có thật', () => {
    const ids = TOURS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOURS) expect(t.steps.length, t.id).toBeGreaterThan(0);
    for (const c of CHECKLIST) expect(ids, c.id).toContain(c.tourId);
  });

  it('mọi câu hiển thị đều có bản dịch tiếng Anh', () => {
    const texts = new Set<string>();
    for (const t of TOURS) {
      texts.add(t.title).add(t.summary);
      for (const s of t.steps) texts.add(s.title).add(s.body);
    }
    for (const c of CHECKLIST) texts.add(c.title);
    for (const j of JOURNEYS) texts.add(j.title).add(j.summary);
    for (const t of TOURS) if (t.screen) texts.add(t.screen);
    const missing = [...texts].filter((x) => EN[x] === undefined);
    expect(missing).toEqual([]);
  });

  it('mọi câu t()/ot() trong giao diện module có bản dịch', () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const src = ['components.tsx', 'engine.ts'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const keys = [...src.matchAll(/\bot\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((k) => EN[k] === undefined)).toEqual([]);
  });
});

describe('Selector data-tour có trong giao diện', () => {
  // Kiểm tra tĩnh: mỗi tên data-tour mà tour dùng phải được gắn trong mã nguồn giao diện.
  // Kiểm tra trên màn hình thật (desktop + điện thoại): scripts/tour-selectors.e2e.ts (Playwright).
  const webSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name)) files.push(p);
    }
  };
  walk(webSrc);
  const declared = new Set<string>();
  // data-tour="..." trên phần tử, hoặc tour="..." của Card / Tabs (components/ui.tsx đặt thành data-tour)
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:data-)?tour="([^"]+)"/g)) declared.add(m[1]!);

  for (const t of TOURS) {
    it(`tour ${t.id}`, () => {
      const missing: string[] = [];
      for (const s of t.steps) {
        const names = s.target ? (Array.isArray(s.target) ? s.target : [s.target]) : [];
        if (names.length && !names.some((n) => declared.has(n))) missing.push(names.join(' | '));
        if (s.advanceWhen?.appear && !declared.has(s.advanceWhen.appear)) missing.push(s.advanceWhen.appear);
        for (const n of names) if (!declared.has(n)) expect.soft(declared.has(n), `data-tour="${n}" (tour ${t.id})`).toBe(true);
      }
      expect(missing).toEqual([]);
    });
  }
});
