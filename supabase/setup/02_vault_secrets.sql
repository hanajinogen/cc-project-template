-- S-1 / S-2: Vault への秘密値の登録（詳細設計 4-5 / 基本設計 7）。
-- 環境ごとに1回だけ実行する。
--
-- 注意:
--   * 下記の <...> は必ず実際の値に置き換えてから実行する。プレースホルダのまま実行しない。
--   * 実行した SQL をリポジトリに残さない（この設定ファイルは雛形）。
--   * notify_secret は Edge Function の環境変数 NOTIFY_SHARED_SECRET と同じ値にする。
--   * 値はチャット・ログ・Git に貼らない。

-- S-1: Edge Function の呼び出し先 URL
select vault.create_secret(
  'https://<project-ref>.supabase.co/functions/v1/notify-due-tasks',
  'notify_function_url'
);

-- S-2: 通知バッチの共有秘密鍵（32文字以上のランダム値）
select vault.create_secret(
  '<ランダムな32文字以上の値>',
  'notify_secret'
);

-- 登録の確認（値そのものは表示しない）
select name, created_at from vault.secrets where name in ('notify_function_url', 'notify_secret');
