-- 0003_rls.sql: 行レベルセキュリティ（RLS）と列権限（詳細設計 4-4 / 基本設計 6-3）

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------
-- tasks: 本人の行のみ参照・追加・更新できる。削除ポリシーは作らない（物理削除は BAT-02 のみ）
-- ---------------------------------------------------------------
CREATE POLICY tasks_owner_select ON public.tasks FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY tasks_owner_insert ON public.tasks FOR INSERT
  WITH CHECK (user_id = auth.uid());
CREATE POLICY tasks_owner_update ON public.tasks FOR UPDATE
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
-- DELETE ポリシーは作らない（利用者による物理削除を禁止）

-- ---------------------------------------------------------------
-- push_subscriptions: 本人の行のみ参照・登録・解除できる。更新は許可しない
-- ---------------------------------------------------------------
CREATE POLICY push_owner_select ON public.push_subscriptions FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY push_owner_insert ON public.push_subscriptions FOR INSERT
  WITH CHECK (user_id = auth.uid());
CREATE POLICY push_owner_delete ON public.push_subscriptions FOR DELETE
  USING (user_id = auth.uid());

-- ---------------------------------------------------------------
-- 権限（多層防御）: Supabase は public の表に既定で広い権限を付与するため、いったん全て外してから必要な分だけ与える。
-- RLS は行の制御、ここは操作の制御。どちらか一方が外れても、もう一方で止まるようにする。
-- ---------------------------------------------------------------
REVOKE ALL ON public.tasks, public.push_subscriptions FROM anon, authenticated;

-- tasks: 参照・追加。更新は列を限定。削除は与えない（物理削除は BAT-02 のみ）
GRANT SELECT, INSERT ON public.tasks TO authenticated;
GRANT UPDATE (title, due_at, completed_at, deleted_at) ON public.tasks TO authenticated;

-- push_subscriptions: 参照・登録・解除。更新は与えない
GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;

-- 注: service_role（Edge Function・pg_cron）は既定の権限と BYPASSRLS により全操作が可能（詳細設計 4-4）
