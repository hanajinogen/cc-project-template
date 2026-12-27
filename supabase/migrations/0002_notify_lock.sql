-- 0002_notify_lock.sql: 通知バッチ（BAT-01）の多重実行を防ぐリース（詳細設計 4-5 / 基本設計 6-3）
-- 1行のみを持つ。利用者はアクセスできず、サービス権限（Edge Function）のみが更新する。

CREATE TABLE public.notify_job_lock (
  id           int         PRIMARY KEY CHECK (id = 1),
  locked_until timestamptz NOT NULL DEFAULT 'epoch'
);

INSERT INTO public.notify_job_lock (id) VALUES (1);

-- RLS を有効にし、ポリシーは作らない（service role は RLS を迂回して参照・更新できる）
ALTER TABLE public.notify_job_lock ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notify_job_lock FROM anon, authenticated;
