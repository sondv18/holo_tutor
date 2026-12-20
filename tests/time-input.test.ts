// SPDX-License-Identifier: GPL-3.0-or-later
// Ô giờ trong giao diện dùng TimeInput (24h), không dùng <input type="time"> / datetime-local (trình duyệt tiếng Việt hiện "09:00 SA").
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? files(p) : /\.tsx$/.test(d.name) ? [p] : [];
  });
}

describe('Ô chọn giờ', () => {
  it('không còn type="time" hay datetime-local trong JSX', () => {
    const bad = files(path.resolve(__dirname, '../apps/web/src')).flatMap((f) =>
      fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l) && /<(Input|input)\b[^>]*type="(time|datetime-local)"/.test(l))
        .map((l) => `${path.basename(f)}: ${l.trim()}`),
    );
    expect(bad).toEqual([]);
  });
});
