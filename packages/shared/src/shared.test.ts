// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { countWords, monthRange, normalizeSearch, overlaps, permissionsOf, planDates, prorate, roleCan, translate, weekdayOf } from './index.ts';

describe('shared', () => {
  it('chuẩn hóa tìm kiếm và đếm chữ tiếng Việt', () => {
    expect(normalizeSearch('  Đường  Phố Hà Nội ')).toBe('duong pho ha noi');
    expect(countWords('Lớp tiếng Anh giao tiếp')).toBe(5);
  });

  it('quyền theo vai trò (đặc tả mục 9)', () => {
    expect(roleCan('owner', 'settings.manage')).toBe(true);
    expect(roleCan('manager', 'fee.refund')).toBe(true);
    expect(roleCan('manager', 'settings.manage')).toBe(false);
    expect(roleCan('academic', 'enroll.manage')).toBe(true);
    expect(roleCan('academic', 'enroll.withdraw')).toBe(false);
    expect(roleCan('cashier', 'fee.collect')).toBe(true);
    expect(roleCan('cashier', 'attendance.mark')).toBe(false);
    expect(permissionsOf('teacher')).toEqual(['class.view', 'attendance.mark']);
  });

  it('BR-01 giờ giao nhau; chạm mép không trùng', () => {
    expect(overlaps(480, 570, 540, 600)).toBe(true);
    expect(overlaps(480, 570, 570, 660)).toBe(false);
  });

  it('BR-03 sinh ngày học theo mẫu tuần, bỏ ngày lễ', () => {
    // 2026-12-14 là thứ Hai
    expect(weekdayOf('2026-12-14')).toBe(1);
    const d = planDates('2026-12-14', [{ weekday: 3, start: '18:00' }, { weekday: 1, start: '18:00' }], 4, 90, ['2026-12-16']);
    expect(d.map((x) => x.day)).toEqual(['2026-12-14', '2026-12-21', '2026-12-23', '2026-12-28']);
    expect(d[0]).toMatchObject({ startMin: 1080, endMin: 1170 });
  });

  it('kỳ tháng và chia tỷ lệ', () => {
    expect(monthRange('2027-02')).toEqual(['2027-02-01', '2027-02-28']);
    expect(prorate(1_000_000, 1, 3)).toBe(333_333);
  });

  it('dịch câu có tham số', () => {
    expect(translate('vi', 'Xin chào {name}', { name: 'An' })).toBe('Xin chào An');
  });
});
