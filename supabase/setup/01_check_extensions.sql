-- S-0: 拡張の確認（詳細設計 4-5）。環境ごとに最初に1回実行する。
-- 3件すべて返ること: pg_cron / pg_net / supabase_vault
-- 1件でも欠ける場合は、通知の方式を見直すまで次の手順へ進まない。

select name, default_version, installed_version
from pg_available_extensions
where name in ('pg_cron', 'pg_net', 'supabase_vault')
order by name;
