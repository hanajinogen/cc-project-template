// Web Push 送信の応答の分類（詳細設計 6-2 / 3-2）。
// 実際の送信（web-push ライブラリ）は F-07 で実装する。ここでは応答コードの分類だけを定義する。

export type PushResult = 'sent' | 'expired' | 'failed';

/**
 * Push サービスの応答コードを結果に分類する。
 * - 2xx（201 / 202 など）: sent
 * - 404 / 410: expired（購読が無効。即時に削除する）
 * - それ以外（429 / 5xx など）: failed（次回の実行で再試行する）
 */
export function classifyPushStatus(status: number): PushResult {
  if (status >= 200 && status < 300) {
    return 'sent';
  }
  if (status === 404 || status === 410) {
    return 'expired';
  }
  return 'failed';
}
