// SPDX-License-Identifier: GPL-3.0-or-later
// Nhật ký thao tác (BR-32): ai, lúc nào, làm gì, lý do / giá trị cũ mới.
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { requirePerm } from './perm.ts';

export interface AuditDto {
  id: string;
  at: number;
  user: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  meta: unknown;
}

export function listAudit(ctx: AppContext, actor: Actor, q: { fromMs: number; toMs: number; action?: string; q?: string }): AuditDto[] {
  requirePerm(actor, 'audit.view');
  return ctx.db
    .all<Row>(
      `SELECT a.*, u.full_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE a.created_at >= ? AND a.created_at < ?
       AND (? IS NULL OR a.action LIKE ?) AND (? IS NULL OR a.meta_json LIKE ? OR u.full_name LIKE ?) AND a.action <> 'login'
       ORDER BY a.created_at DESC LIMIT 1000`,
      q.fromMs,
      q.toMs,
      q.action || null,
      `${q.action ?? ''}%`,
      q.q || null,
      `%${q.q ?? ''}%`,
      `%${q.q ?? ''}%`,
    )
    .map((r) => ({ id: r.id, at: r.created_at, user: r.full_name ?? null, action: r.action, entityType: r.entity_type, entityId: r.entity_id, meta: r.meta_json ? JSON.parse(r.meta_json) : null }));
}
