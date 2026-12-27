// 単体テスト仕様: docs/tests/unit/messages-errors.md
import { describe, expect, it } from 'vitest';
import { AppError, isAppError } from './errors';
import { formatMessage, messages } from './messages';

describe('messages', () => {
  it('UT-ME-001 詳細設計 5-3 の全コードが定義されている', () => {
    expect(Object.keys(messages).sort()).toEqual(
      [
        'E-AUTH-001',
        'E-AUTH-002',
        'E-AUTH-003',
        'E-AUTH-004',
        'E-TASK-001',
        'E-TASK-002',
        'E-TASK-003',
        'E-TASK-004',
        'E-IMP-001',
        'E-IMP-002',
        'E-PUSH-001',
        'E-PUSH-002',
        'E-NET-001',
        'E-SYS-001',
        'I-TASK-001',
      ].sort(),
    );
  });

  it('UT-ME-002 プレースホルダに値を入れて文言を作る', () => {
    expect(formatMessage('E-IMP-002', { count: 3 })).toBe(
      '一部のタスクを読み込めませんでした（3件）。',
    );
  });

  it('UT-ME-003 値が指定されないプレースホルダはそのまま残る', () => {
    expect(formatMessage('E-IMP-002')).toContain('{count}');
  });
});

describe('AppError', () => {
  it('UT-ME-004 コードと表示文言を持つ', () => {
    const error = new AppError('E-TASK-001');
    expect(error.code).toBe('E-TASK-001');
    expect(error.message).toBe(messages['E-TASK-001']);
    expect(error.name).toBe('AppError');
  });

  it('UT-ME-005 元のエラーを cause に保持し、表示文言には含めない', () => {
    const original = new Error('secret detail');
    const error = new AppError('E-SYS-001', { cause: original });
    expect(error.cause).toBe(original);
    expect(error.message).not.toContain('secret detail');
  });

  it('UT-ME-006 isAppError は AppError のみ true を返す', () => {
    expect(isAppError(new AppError('E-NET-001'))).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
    expect(isAppError('E-NET-001')).toBe(false);
  });
});
