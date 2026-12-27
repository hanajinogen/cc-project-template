-- S-3: 定期ジョブの登録（詳細設計 4-5 / 基本設計 6-3）。環境ごとに1回実行する。
-- 秘密鍵と URL は Vault から読む（この SQL には値を書かない）。

-- BAT-01: 期限通知バッチ（5分ごと）
select cron.schedule(
  'notify-due-tasks',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')
    ),
    body    := '{}'::jsonb
  );
  $$
);

-- BAT-02: 完全削除バッチ（毎日 03:00）。purge は利用者の RLS を受けない（cron 実行ユーザーの権限）
select cron.schedule(
  'purge-deleted-tasks',
  '0 3 * * *',
  $$ delete from public.tasks where deleted_at < now() - interval '30 days' $$
);

-- 登録の確認
select jobid, jobname, schedule, active from cron.job order by jobname;
