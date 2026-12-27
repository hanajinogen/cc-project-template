// 単体テスト仕様: docs/tests/unit/constants.md（T16 の定数一致テスト）
import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH, TITLE_MAX_LENGTH } from './constants';
import {
  LOCK_LEASE_MS,
  NOTIFY_BATCH_LIMIT_DEFAULT,
  NOTIFY_WINDOW_MINUTES_DEFAULT,
  PUSH_TTL_SECONDS_DEFAULT,
  TITLE_MAX_LENGTH as EDGE_TITLE_MAX_LENGTH,
} from '../../../supabase/functions/_shared/constants';

describe('constants', () => {
  it('UT-CN-001 タイトルの最大長がフロントエンドと Edge Function で一致する', () => {
    expect(TITLE_MAX_LENGTH).toBe(EDGE_TITLE_MAX_LENGTH);
  });

  it('UT-CN-002 タイトルの最大長は 200 である', () => {
    expect(TITLE_MAX_LENGTH).toBe(200);
  });

  it('UT-CN-003 パスワードの最小文字数は 8 である', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
  });

  it('UT-CN-004 通知バッチの既定値が詳細設計 5-1 と一致する', () => {
    expect(NOTIFY_WINDOW_MINUTES_DEFAULT).toBe(60);
    expect(NOTIFY_BATCH_LIMIT_DEFAULT).toBe(500);
    expect(PUSH_TTL_SECONDS_DEFAULT).toBe(3600);
    // リースは 5 分の実行間隔より短いこと（UT-NL-006 と同じ観点を、定数の整合としても確認）
    expect(LOCK_LEASE_MS).toBeLessThan(5 * 60 * 1000);
  });
});
