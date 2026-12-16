// SPDX-License-Identifier: GPL-3.0-or-later
// Cấp mã chứng từ tăng dần theo tiền tố (gọi trong transaction để không trùng).
import type { Db, Row } from '../db/database.ts';

export function nextCode(db: Db, table: string, prefix: string, width: number): string {
  const r = db.get<Row>(`SELECT code FROM ${table} WHERE code LIKE ? ORDER BY code DESC LIMIT 1`, `${prefix}%`);
  const n = r ? Number(String(r.code).slice(prefix.length)) + 1 : 1;
  return prefix + String(Number.isFinite(n) ? n : 1).padStart(width, '0');
}

/** yyMMdd từ ngày yyyy-mm-dd. */
export const compactDay = (day: string): string => day.slice(2, 4) + day.slice(5, 7) + day.slice(8, 10);
