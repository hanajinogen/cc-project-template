// 単体テスト仕様: docs/tests/unit/request-auth.md
import { describe, expect, it } from 'vitest';
import { isAuthorizedNotifyRequest } from './requestAuth';

describe('requestAuth', () => {
  it('UT-RA-001 秘密鍵が一致すれば認証される', () => {
    const secret = 'secret-0123456789abcdef0123456789';
    expect(isAuthorizedNotifyRequest(secret, secret)).toBe(true);
  });

  it('UT-RA-002 秘密鍵が一致しなければ認証されない', () => {
    expect(
      isAuthorizedNotifyRequest(
        'wrong-secret-0123456789abcdef0123',
        'secret-0123456789abcdef0123456789',
      ),
    ).toBe(false);
  });

  it('UT-RA-003 ヘッダがなければ認証されない', () => {
    expect(isAuthorizedNotifyRequest(null, 'secret')).toBe(false);
  });

  it('UT-RA-004 期待値が未設定、または空なら必ず不一致になる', () => {
    expect(isAuthorizedNotifyRequest('', undefined)).toBe(false);
    expect(isAuthorizedNotifyRequest('', '')).toBe(false);
  });

  it('UT-RA-005 長さが違う場合は不一致になる', () => {
    expect(isAuthorizedNotifyRequest('secret', 'secret-extra')).toBe(false);
    expect(isAuthorizedNotifyRequest('secret-extra', 'secret')).toBe(false);
  });

  it('UT-RA-006 マルチバイト文字を含む値も正しく比較する', () => {
    expect(isAuthorizedNotifyRequest('秘密鍵-あいう', '秘密鍵-あいう')).toBe(true);
    expect(isAuthorizedNotifyRequest('秘密鍵-あいえ', '秘密鍵-あいう')).toBe(false);
  });
});
