// SPDX-License-Identifier: GPL-3.0-or-later
// Định dạng tiền / số: không bao giờ hiện "-0".
import { describe, expect, it } from 'vitest';
import { fmtNum, fmtVnd } from './format.ts';

describe('fmtVnd / fmtNum', () => {
  it('số âm 0 và số âm làm tròn về 0 hiện 0 ₫, không phải -0 ₫', () => {
    for (const n of [-0, Math.round(-0.4), -0.3, 0 * -5]) {
      expect(fmtVnd(n)).not.toMatch(/^-|−/);
      expect(fmtVnd(n)).toBe(fmtVnd(0));
      expect(fmtNum(n)).toBe('0');
    }
  });
  it('số âm thật vẫn giữ dấu', () => {
    expect(fmtVnd(-50_000)).toMatch(/^-/);
    expect(fmtVnd(70_000).replace(/\s/g, ' ')).toBe('70.000 ₫');
  });
});
