// SPDX-License-Identifier: GPL-3.0-or-later
// Mọi câu t('...') trong giao diện phải có bản tiếng Anh.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN } from '../packages/shared/src/i18n/en.ts';
import * as shared from '../packages/shared/src/index.ts';

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? files(p) : /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

const unescape = (s: string) => s.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c));

describe('i18n', () => {
  it('has an English translation for every t() string in the web app', () => {
    const missing = new Set<string>();
    for (const f of files(path.resolve(__dirname, '../apps/web/src'))) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
        const key = unescape(m[1]!);
        if (!(key in EN)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('has an English translation for every shared label (…_LABELS) and for label tables in the web app', () => {
    const missing = new Set<string>();
    for (const [name, v] of Object.entries(shared)) {
      if (!name.endsWith('_LABELS') || !v || typeof v !== 'object') continue;
      for (const label of Object.values(v as Record<string, unknown>)) if (typeof label === 'string' && !(label in EN)) missing.add(label);
    }
    // Bảng nhãn khai trong giao diện (WEEKDAYS, CLASS_STATUS_LABELS, GROUPS…) được dịch qua t(biến)
    for (const f of files(path.resolve(__dirname, '../apps/web/src'))) {
      const src = fs.readFileSync(f, 'utf8');
      for (const blk of src.matchAll(/(?:LABELS|WEEKDAYS|GROUPS)\b[^=\n]*=\s*[[{]([^;]*?)[\]}];/g))
        for (const m of blk[1]!.matchAll(/'([^'\n]*[À-ỹ][^'\n]*)'/g)) if (!(m[1]! in EN)) missing.add(m[1]!);
    }
    expect([...missing]).toEqual([]);
  });
});
