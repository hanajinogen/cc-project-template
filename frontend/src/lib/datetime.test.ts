// 単体テスト仕様: docs/tests/unit/datetime.md
import { describe, expect, it } from 'vitest';
import { formatJst, jstInputToIso } from './datetime';

describe('datetime', () => {
  it('UT-DT-001 日付のみの期限は当日 23:59:59 JST になる', () => {
    expect(jstInputToIso('2026-12-21')).toBe('2026-12-21T14:59:59.000Z');
  });

  it('UT-DT-002 日時の入力は JST として UTC に変換される', () => {
    expect(jstInputToIso('2026-12-21T15:00')).toBe('2026-12-21T06:00:00.000Z');
  });

  it('UT-DT-003 月末の日付のみの入力を変換できる', () => {
    expect(jstInputToIso('2026-12-31')).toBe('2026-12-31T14:59:59.000Z');
  });

  it('UT-DT-004 うるう年の 2 月 29 日は有効、平年の 2 月 29 日は無効', () => {
    expect(jstInputToIso('2028-02-29')).toBe('2028-02-29T14:59:59.000Z');
    expect(jstInputToIso('2027-02-29')).toBeNull();
  });

  it('UT-DT-005 存在しない日付は null になる', () => {
    expect(jstInputToIso('2026-02-30')).toBeNull();
    expect(jstInputToIso('2026-13-01')).toBeNull();
  });

  it('UT-DT-006 範囲外の時刻は null になる', () => {
    expect(jstInputToIso('2026-12-21T24:00')).toBeNull();
    expect(jstInputToIso('2026-12-21T10:60')).toBeNull();
  });

  it('UT-DT-007 形式が不正な入力は null になる', () => {
    expect(jstInputToIso('2026/12/21')).toBeNull();
    expect(jstInputToIso('2026-12-21 15:00')).toBeNull();
    expect(jstInputToIso('')).toBeNull();
  });

  it('UT-DT-008 UTC の保存値を JST の表示に変換する', () => {
    expect(formatJst('2026-12-21T06:00:00.000Z')).toBe('2026-12-21 15:00');
  });

  it('UT-DT-009 日付をまたぐ変換が正しい', () => {
    expect(formatJst('2026-12-21T16:30:00.000Z')).toBe('2026-12-22 01:30');
  });

  it('UT-DT-010 入力から保存、表示までの往復で値が変わらない', () => {
    expect(formatJst(jstInputToIso('2026-12-21T15:00') ?? '')).toBe('2026-12-21 15:00');
  });

  it('UT-DT-011 無効な日時の表示は RangeError になる', () => {
    expect(() => formatJst('not-a-date')).toThrow(RangeError);
  });
});
