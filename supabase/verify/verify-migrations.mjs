// マイグレーション検証（T18）。Docker を使わず、PGlite（WebAssembly 版 PostgreSQL）で 0001〜0003 を適用して確認する。
// 実行: npm run verify:migrations（リポジトリ直下）。Auth・pg_cron・Vault は再現していない（それらは S-0〜S-3 と手動確認で扱う）。
// Supabase の前提（auth スキーマ・auth.uid()・anon/authenticated/service_role ロール・既定の権限）を再現してから、
// supabase/migrations の 0001〜0003 を順に適用し、RLS・列権限・トリガー・インデックス・制約を確認する。
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIGRATIONS = fileURLToPath(new URL('../migrations/', import.meta.url));
const db = new PGlite();

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
}

async function expectError(name, fn, pattern) {
  try {
    await fn();
    record(name, false, '例外が発生しなかった');
  } catch (error) {
    const message = String(error.message ?? error);
    record(name, pattern.test(message), message.slice(0, 120));
  }
}

async function expectOk(name, fn) {
  try {
    await fn();
    record(name, true);
  } catch (error) {
    record(name, false, String(error.message ?? error).slice(0, 160));
  }
}

async function asUser(uid, fn) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${uid}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  }
}

async function asService(fn) {
  await db.exec(`SET ROLE service_role;`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE;`);
  }
}

// ---- Supabase の前提を再現 ----
await db.exec(`
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
  -- Supabase は public の表に既定で権限を付与する（REVOKE で絞る前提を再現）
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  INSERT INTO auth.users (id) VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
`);

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';

// ---- マイグレーションを順に適用 ----
for (const file of ['0001_init.sql', '0002_notify_lock.sql', '0003_rls.sql']) {
  await expectOk(`適用: ${file}`, () => db.exec(readFileSync(`${MIGRATIONS}/${file}`, 'utf8')));
}

// ---- 構造（インデックス・制約）----
const idx = await db.query(
  `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname IN
   ('idx_tasks_user_list','idx_tasks_trash','idx_tasks_due_pending','idx_tasks_purge','idx_push_user') ORDER BY indexname`,
);
record('インデックス 5 本が存在する', idx.rows.length === 5, `${idx.rows.length}/5`);

await expectError(
  'CHECK: タイトルの空文字を拒否する（superuser で確認）',
  () => db.exec(`INSERT INTO public.tasks (user_id, title) VALUES ('${A}', '   ')`),
  /tasks_title_len/,
);
await expectError(
  'CHECK: endpoint が https 以外なら拒否する',
  () =>
    db.exec(
      `INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ('${A}', 'http://x', 'k', 'a')`,
    ),
  /push_endpoint_https/,
);

// ---- 列権限 ----
const priv = await db.query(`SELECT
  has_column_privilege('authenticated','public.tasks','title','UPDATE') AS title_ok,
  has_column_privilege('authenticated','public.tasks','notified_at','UPDATE') AS notified_ng,
  has_column_privilege('authenticated','public.tasks','created_at','UPDATE') AS created_ng,
  has_table_privilege('authenticated','public.tasks','DELETE') AS delete_ng,
  has_table_privilege('anon','public.tasks','SELECT') AS anon_select_ng,
  has_table_privilege('authenticated','public.notify_job_lock','SELECT') AS lock_ng`);
const p = priv.rows[0];
record('列権限: title は UPDATE 可', p.title_ok === true);
record('列権限: notified_at は UPDATE 不可', p.notified_ng === false);
record('列権限: created_at は UPDATE 不可', p.created_ng === false);
record('権限: tasks の DELETE は authenticated に無い', p.delete_ng === false);
record('権限: tasks は anon に一切無い', p.anon_select_ng === false);
const extra = await db.query(`SELECT has_table_privilege('authenticated','public.tasks','TRUNCATE') AS trunc, has_table_privilege('authenticated','public.tasks','REFERENCES') AS refs, has_table_privilege('authenticated','public.tasks','TRIGGER') AS trig, has_table_privilege('anon','public.push_subscriptions','SELECT') AS anon_push`);
record('権限: TRUNCATE / REFERENCES / TRIGGER は authenticated に無い', extra.rows[0].trunc === false && extra.rows[0].refs === false && extra.rows[0].trig === false);
record('権限: push_subscriptions は anon に無い', extra.rows[0].anon_push === false);
record('権限: notify_job_lock は authenticated に無い', p.lock_ng === false);

// ---- RLS（利用者視点）----
let taskId;
await asUser(A, async () => {
  const r = await db.query(
    `INSERT INTO public.tasks (title, due_at) VALUES ('A-task', now() + interval '2 hours') RETURNING id, user_id`,
  );
  taskId = r.rows[0].id;
  record('A: 自分のタスクを追加でき、user_id は auth.uid() になる', r.rows[0].user_id === A);
});

await expectError(
  'B: A の user_id を指定して追加できない（WITH CHECK）',
  () =>
    asUser(B, () =>
      db.query(`INSERT INTO public.tasks (user_id, title) VALUES ('${A}', 'spoof')`),
    ),
  /row-level security/,
);

const bView = await asUser(B, () => db.query(`SELECT id FROM public.tasks`));
record('B: A のタスクは見えない', bView.rows.length === 0, `rows=${bView.rows.length}`);

const aView = await asUser(A, () => db.query(`SELECT id FROM public.tasks`));
record('A: 自分のタスクは見える', aView.rows.length === 1, `rows=${aView.rows.length}`);

await expectOk('A: title は更新できる', () =>
  asUser(A, () => db.query(`UPDATE public.tasks SET title = 'A-task-2' WHERE id = '${taskId}'`)),
);
await expectError('A: notified_at は更新できない（列権限）', () =>
  asUser(A, () => db.query(`UPDATE public.tasks SET notified_at = now() WHERE id = '${taskId}'`)),
  /permission denied/,
);
await expectError('A: created_at は更新できない（列権限）', () =>
  asUser(A, () => db.query(`UPDATE public.tasks SET created_at = now() WHERE id = '${taskId}'`)),
  /permission denied/,
);
await expectError('A: 物理削除（DELETE）はできない', () =>
  asUser(A, () => db.query(`DELETE FROM public.tasks WHERE id = '${taskId}'`)),
  /permission denied/,
);
await expectOk('A: 論理削除（deleted_at の更新）はできる', () =>
  asUser(A, () => db.query(`UPDATE public.tasks SET deleted_at = now() WHERE id = '${taskId}'`)),
);
await expectOk('A: 復元（deleted_at を NULL に戻す）はできる', () =>
  asUser(A, () => db.query(`UPDATE public.tasks SET deleted_at = NULL WHERE id = '${taskId}'`)),
);

// ---- トリガー ----
await db.exec(`UPDATE public.tasks SET notified_at = now() WHERE id = '${taskId}'`);
await asUser(A, () => db.query(`UPDATE public.tasks SET due_at = now() + interval '5 hours' WHERE id = '${taskId}'`));
const afterDue = await db.query(`SELECT notified_at FROM public.tasks WHERE id = '${taskId}'`);
record('トリガー: 期限変更で notified_at が NULL に戻る', afterDue.rows[0].notified_at === null);

await db.exec(`UPDATE public.tasks SET notified_at = now() WHERE id = '${taskId}'`);
await asUser(A, () => db.query(`UPDATE public.tasks SET title = 'A-task-3' WHERE id = '${taskId}'`));
const afterTitle = await db.query(`SELECT notified_at FROM public.tasks WHERE id = '${taskId}'`);
record('トリガー: 期限が変わらなければ notified_at は保持される', afterTitle.rows[0].notified_at !== null);

const before = await db.query(`SELECT updated_at FROM public.tasks WHERE id = '${taskId}'`);
await new Promise((r) => setTimeout(r, 20));
await asUser(A, () => db.query(`UPDATE public.tasks SET title = 'A-task-4' WHERE id = '${taskId}'`));
const after = await db.query(`SELECT updated_at FROM public.tasks WHERE id = '${taskId}'`);
record('トリガー: 更新で updated_at が進む', new Date(after.rows[0].updated_at) > new Date(before.rows[0].updated_at));

// ---- push_subscriptions ----
await expectOk('A: 自分の購読を登録できる', () =>
  asUser(A, () =>
    db.query(
      `INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ('${A}', 'https://push.example/a1', 'p', 'a')`,
    ),
  ),
);
await expectError('A: 購読の UPDATE はできない', () =>
  asUser(A, () => db.query(`UPDATE public.push_subscriptions SET auth = 'x'`)),
  /permission denied/,
);
await expectOk('A: 自分の購読を解除（DELETE）できる', () =>
  asUser(A, () => db.query(`DELETE FROM public.push_subscriptions WHERE user_id = '${A}'`)),
);

// ---- notify_job_lock（利用者には非公開。サービス権限のみ）----
await expectError('A: notify_job_lock は参照できない', () =>
  asUser(A, () => db.query(`SELECT * FROM public.notify_job_lock`)),
  /permission denied/,
);

// ---- リースの取得・解放（service_role）----
const first = await asService(() =>
  db.query(
    `UPDATE public.notify_job_lock SET locked_until = now() + interval '4 minutes'
     WHERE id = 1 AND locked_until < now() RETURNING id`,
  ),
);
record('リース: 失効済みなら取得できる', first.rows.length === 1);
const second = await asService(() =>
  db.query(
    `UPDATE public.notify_job_lock SET locked_until = now() + interval '4 minutes'
     WHERE id = 1 AND locked_until < now() RETURNING id`,
  ),
);
record('リース: 保持中の再取得は 0 行（スキップ）', second.rows.length === 0);
await asService(() => db.query(`UPDATE public.notify_job_lock SET locked_until = 'epoch' WHERE id = 1`));
const third = await asService(() =>
  db.query(
    `UPDATE public.notify_job_lock SET locked_until = now() + interval '4 minutes'
     WHERE id = 1 AND locked_until < now() RETURNING id`,
  ),
);
record('リース: 解放後は再び取得できる', third.rows.length === 1);

// ---- service_role（BYPASSRLS）による BAT-02 の動作 ----
await db.exec(`UPDATE public.tasks SET deleted_at = now() - interval '31 days' WHERE id = '${taskId}'`);
const purged = await asService(() =>
  db.query(`DELETE FROM public.tasks WHERE deleted_at < now() - interval '30 days' RETURNING id`),
);
record('BAT-02 相当: service_role が 30 日超のゴミ箱を物理削除できる', purged.rows.length === 1);

// ---- 結果 ----
const failed = results.filter((r) => !r.ok);
console.log(`\n合計 ${results.length} 件 / 成功 ${results.length - failed.length} 件 / 失敗 ${failed.length} 件`);
await db.close();
process.exit(failed.length === 0 ? 0 : 1);
