// 単体テスト仕様: docs/tests/unit/push-sender.md
import { describe, expect, it } from 'vitest';
import { classifyPushStatus } from './pushSender';

describe('classifyPushStatus', () => {
  it('UT-PS-001 201 / 202 は送信成功として分類される', () => {
    expect(classifyPushStatus(201)).toBe('sent');
    expect(classifyPushStatus(202)).toBe('sent');
  });

  it('UT-PS-002 404 / 410 は購読が無効として分類される', () => {
    expect(classifyPushStatus(404)).toBe('expired');
    expect(classifyPushStatus(410)).toBe('expired');
  });

  it('UT-PS-003 429 / 5xx は失敗として分類され、次回に再試行される', () => {
    expect(classifyPushStatus(429)).toBe('failed');
    expect(classifyPushStatus(500)).toBe('failed');
    expect(classifyPushStatus(503)).toBe('failed');
  });

  it('UT-PS-004 2xx 以外の 3xx や 400 は失敗として分類される', () => {
    expect(classifyPushStatus(199)).toBe('failed');
    expect(classifyPushStatus(300)).toBe('failed');
    expect(classifyPushStatus(400)).toBe('failed');
  });
});
