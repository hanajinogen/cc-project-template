// 呼び出しの認証（詳細設計 3-2 / 6-3）。pg_cron からの呼び出しは共有秘密鍵（ヘッダ）で認証する。
// Deno 固有の API に依存しないため、単体テストで直接検証できる。

const encoder = new TextEncoder();

/**
 * 送られてきた秘密鍵が期待値と一致するかを判定する。
 * 文字列の比較は定数時間で行い、一致の有無を処理時間から推測されないようにする。
 * 期待値が未設定（空）の場合は必ず不一致とする（設定漏れで認証が素通りしないように）。
 */
export function isAuthorizedNotifyRequest(
  provided: string | null,
  expected: string | undefined,
): boolean {
  if (provided === null || expected === undefined || expected === '') {
    return false;
  }
  const a = encoder.encode(provided);
  const b = encoder.encode(expected);
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}
