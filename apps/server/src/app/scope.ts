// SPDX-License-Identifier: GPL-3.0-or-later
// Phạm vi dữ liệu theo chi nhánh (BR-31) và giáo viên chỉ thấy buổi của mình (BR-30).
import { roleCan } from '@tutor/shared';
import type { Actor } from '../core/context.ts';
import { forbidden } from '../core/errors.ts';

/** Chi nhánh bị giới hạn của tài khoản; null = mọi chi nhánh. */
export const branchOf = (actor: Actor): string | null => actor.branchId;

export function assertBranch(actor: Actor, branchId: string | null | undefined): void {
  if (actor.branchId && branchId && branchId !== actor.branchId) throw forbidden('Dữ liệu thuộc chi nhánh khác');
}

/** Giáo viên (không có quyền xem mọi lớp) chỉ thấy buổi mình dạy: trả staffId để lọc, null = không lọc. */
export function teacherFilter(actor: Actor): string | null {
  if (roleCan(actor.role, 'class.view_all')) return null;
  if (!actor.staffId) throw forbidden('Tài khoản chưa gắn với giáo viên nào');
  return actor.staffId;
}
