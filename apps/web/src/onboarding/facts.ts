// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ kiện cho checklist người mới, đọc từ API có sẵn của HOLO Tutor (chỉ GET, không sửa server).
// Mỗi dữ kiện đọc riêng: lỗi/thiếu quyền => undefined (coi như chưa biết, việc đó chưa đánh dấu).
import { apiGet } from './adapter.ts';
import type { Facts, Viewer } from './types.ts';

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

/** Mọi ngày có thể có dữ liệu (lịch học, phiếu thu). */
const ALL = 'from=2000-01-01&to=2099-12-31';

export async function loadFacts(v: Viewer): Promise<Facts> {
  const has = (p: string) => v.permissions.includes(p);
  const [shop, courses, classes, enrollments, sessions, payments] = await Promise.all([
    safe(() => apiGet<{ phone?: string | null; address?: string | null }>('/shop')),
    safe(() => apiGet<unknown[]>('/courses')),
    has('class.view') ? safe(() => apiGet<unknown[]>('/classes')) : undefined,
    has('student.view') ? safe(() => apiGet<unknown[]>('/enrollments')) : undefined,
    has('class.view') ? safe(() => apiGet<{ marked: number }[]>(`/sessions?${ALL}`)) : undefined,
    has('fee.view') ? safe(() => apiGet<{ kind?: string; status: string }[]>(`/fees/payments?${ALL}`)) : undefined,
  ]);
  return {
    centerInfo: shop ? !!(shop.phone?.trim() || shop.address?.trim()) : undefined,
    hasCourse: Array.isArray(courses) ? courses.length > 0 : undefined,
    hasClass: Array.isArray(classes) ? classes.length > 0 : undefined,
    hasEnrollment: Array.isArray(enrollments) ? enrollments.length > 0 : undefined,
    hasAttendance: Array.isArray(sessions) ? sessions.some((s) => s.marked > 0) : undefined,
    hasPayment: Array.isArray(payments) ? payments.some((p) => p.status === 'done' && p.kind !== 'refund') : undefined,
  };
}
