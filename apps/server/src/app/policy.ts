// SPDX-License-Identifier: GPL-3.0-or-later
// Chính sách trung tâm (docs/02-dac-ta.md mục 13).
import type { z } from 'zod';
import { PolicySchema, type Policy } from '@tutor/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { requirePerm } from './perm.ts';

const KEY = 'policy';

export function getPolicy(ctx: AppContext): Policy {
  return PolicySchema.parse(ctx.getSetting<Partial<Policy>>(KEY, {}));
}

export function savePolicy(ctx: AppContext, actor: Actor, i: z.infer<typeof PolicySchema>): Policy {
  requirePerm(actor, 'settings.manage');
  const p = { ...i, holidays: [...new Set(i.holidays)].sort() };
  ctx.db.tx(() => {
    ctx.setSetting(KEY, p);
    ctx.audit(actor, 'policy.update', 'settings', KEY, p);
  });
  return getPolicy(ctx);
}
