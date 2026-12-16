// SPDX-License-Identifier: GPL-3.0-or-later
// Vai trò và quyền của trung tâm (docs/02-dac-ta.md mục 9).

export type SystemRole = 'owner' | 'manager' | 'academic' | 'cashier' | 'teacher';
export const SYSTEM_ROLES: SystemRole[] = ['owner', 'manager', 'academic', 'cashier', 'teacher'];

export const ROLE_LABELS: Record<SystemRole, string> = {
  owner: 'Chủ lớp / trung tâm',
  manager: 'Quản lý',
  academic: 'Giáo vụ / điều phối gia sư',
  cashier: 'Kế toán / thu ngân',
  teacher: 'Giáo viên / gia sư',
};

export type Permission =
  | 'class.view' // xem lịch, lớp (giáo viên: của mình)
  | 'class.view_all' // xem mọi lớp, mọi buổi (không chỉ của mình)
  | 'class.manage' // tạo lớp, sinh lịch, đổi lịch, hủy buổi
  | 'attendance.mark' // điểm danh (giáo viên: buổi của mình)
  | 'student.view'
  | 'student.manage' // hồ sơ học sinh, kiểm tra
  | 'enroll.manage' // ghi danh, bảo lưu, chuyển lớp
  | 'enroll.withdraw' // thôi học + ghi có hoàn phí, hủy lớp
  | 'fee.view'
  | 'fee.collect' // lập phiếu thu, lập học phí tháng
  | 'fee.discount_any' // giảm giá vượt mức không cần duyệt
  | 'fee.void' // hủy phiếu thu, khoản phải thu; khoản điều chỉnh
  | 'fee.refund' // phiếu hoàn tiền
  | 'cash.manage' // thu chi, kiểm két
  | 'payroll.view_all'
  | 'payroll.manage' // thưởng, phạt, tạm ứng, lương cứng
  | 'payroll.close' // chốt kỳ, mở chốt
  | 'report.view'
  | 'audit.view'
  | 'catalog.manage' // chi nhánh, phòng, khóa, nhân sự
  | 'settings.manage' // cài đặt, sao lưu
  | 'users.manage';

const MATRIX: Record<SystemRole, Permission[]> = {
  owner: [
    'class.view',
    'class.view_all',
    'class.manage',
    'attendance.mark',
    'student.view',
    'student.manage',
    'enroll.manage',
    'enroll.withdraw',
    'fee.view',
    'fee.collect',
    'fee.discount_any',
    'fee.void',
    'fee.refund',
    'cash.manage',
    'payroll.view_all',
    'payroll.manage',
    'payroll.close',
    'report.view',
    'audit.view',
    'catalog.manage',
    'settings.manage',
    'users.manage',
  ],
  manager: [
    'class.view',
    'class.view_all',
    'class.manage',
    'attendance.mark',
    'student.view',
    'student.manage',
    'enroll.manage',
    'enroll.withdraw',
    'fee.view',
    'fee.collect',
    'fee.discount_any',
    'fee.void',
    'fee.refund',
    'cash.manage',
    'payroll.view_all',
    'payroll.manage',
    'report.view',
    'audit.view',
    'catalog.manage',
  ],
  academic: ['class.view', 'class.view_all', 'class.manage', 'attendance.mark', 'student.view', 'student.manage', 'enroll.manage', 'fee.view', 'fee.collect'],
  cashier: ['class.view', 'class.view_all', 'student.view', 'fee.view', 'fee.collect', 'cash.manage'],
  teacher: ['class.view', 'attendance.mark'],
};

export function roleCan(role: SystemRole, p: Permission): boolean {
  return MATRIX[role]?.includes(p) ?? false;
}

export function permissionsOf(role: SystemRole): Permission[] {
  return [...(MATRIX[role] ?? [])];
}

export const isOwner = (r: SystemRole) => r === 'owner';
