// Edge Function と フロントエンドで共通の定数（詳細設計 2-3 / 5-1）。
// TITLE_MAX_LENGTH は frontend/src/lib/constants.ts と値を一致させる（T16 の定数一致テストで確認）。

export const TITLE_MAX_LENGTH = 200;

/** 期限の何分前に通知するか（F-07。環境変数 NOTIFY_WINDOW_MINUTES で上書き可） */
export const NOTIFY_WINDOW_MINUTES_DEFAULT = 60;

/** 1回の実行で処理する最大タスク数（環境変数 NOTIFY_BATCH_LIMIT で上書き可） */
export const NOTIFY_BATCH_LIMIT_DEFAULT = 500;

/** Push の有効期間（秒）（環境変数 PUSH_TTL_SECONDS で上書き可） */
export const PUSH_TTL_SECONDS_DEFAULT = 3600;

/** 通知バッチのリースの長さ（ミリ秒）。5分の実行間隔より短くする（詳細設計 4-5） */
export const LOCK_LEASE_MS = 4 * 60 * 1000;
