-- 0001_init.sql: テーブル・トリガー・インデックス（詳細設計 4-1 / 4-2 / 4-3）
-- RLS と列権限は 0003_rls.sql、通知用ロックは 0002_notify_lock.sql で定義する。

-- ---------------------------------------------------------------
-- tasks: タスク（論理削除は deleted_at。物理削除は BAT-02 のみ）
-- ---------------------------------------------------------------
CREATE TABLE public.tasks (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid         NOT NULL DEFAULT auth.uid()
                             REFERENCES auth.users(id) ON DELETE CASCADE,
  title         varchar(200) NOT NULL,
  due_at        timestamptz,
  completed_at  timestamptz,
  deleted_at    timestamptz,
  notified_at   timestamptz,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT tasks_title_len CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT tasks_completed_after_created CHECK (completed_at IS NULL OR completed_at >= created_at)
);

-- ---------------------------------------------------------------
-- push_subscriptions: 端末ごとの Web Push 購読
-- ---------------------------------------------------------------
CREATE TABLE public.push_subscriptions (
  id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid         NOT NULL DEFAULT auth.uid()
                           REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint    text         NOT NULL UNIQUE,
  p256dh      text         NOT NULL,
  auth        text         NOT NULL,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT push_endpoint_https CHECK (endpoint LIKE 'https://%')
);

-- ---------------------------------------------------------------
-- インデックス（詳細設計 4-2）
-- ---------------------------------------------------------------
-- 一覧取得（SCR-02）の絞り込みとソート
CREATE INDEX idx_tasks_user_list ON public.tasks (user_id, deleted_at, completed_at, due_at NULLS LAST);
-- ゴミ箱（SCR-05）
CREATE INDEX idx_tasks_trash ON public.tasks (user_id, deleted_at) WHERE deleted_at IS NOT NULL;
-- 通知対象の抽出（BAT-01）
CREATE INDEX idx_tasks_due_pending ON public.tasks (due_at)
  WHERE completed_at IS NULL AND deleted_at IS NULL AND notified_at IS NULL;
-- 完全削除（BAT-02）
CREATE INDEX idx_tasks_purge ON public.tasks (deleted_at) WHERE deleted_at IS NOT NULL;
-- 送信先の端末の取得
CREATE INDEX idx_push_user ON public.push_subscriptions (user_id);

-- ---------------------------------------------------------------
-- トリガー（詳細設計 4-3）
-- ---------------------------------------------------------------
-- updated_at の自動更新
CREATE FUNCTION public.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 期限が変わったら通知済みフラグを戻す（再通知のため）
CREATE FUNCTION public.reset_notified_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.due_at IS DISTINCT FROM OLD.due_at THEN
    NEW.notified_at := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_tasks_reset_notified
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.reset_notified_at();
