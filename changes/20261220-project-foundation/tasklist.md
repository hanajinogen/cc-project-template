# タスクリスト: 基盤の構築（project-foundation）

作成日: 2026-12-20  
ステータス: 完了（未検証の項目あり。下記「完了メモ」参照）

## 機能概要
後続の機能（タスク管理・認証・通知）を実装できる土台を作る。画面の業務機能（F-01〜F-09）は含めない。
- フロントエンド（React + TypeScript + Vite）の雛形、PWA の基盤、共通ライブラリ（エラー・メッセージ・日時・ログ）
- Supabase の雛形（マイグレーション、RLS、通知用ロック、Edge Function の骨組み、セットアップ手順）
- 品質基盤（ESLint / Prettier / Vitest / Playwright、CI）
- 業務ロジックは実装しない。Edge Function の通知送信（F-07）も骨組みまで。

## 受け入れ条件
- [x] `npm install` と `npm run build` が成功する（frontend/）
- [x] `npm run lint`、`npm run typecheck`、`npm test`（Vitest の空テスト含む）が成功する
- [ ] マイグレーション（0001〜0003）が空の Supabase ローカル環境に順に適用できる（Docker と Supabase CLI が必要）
- [x] tasks・push_subscriptions・notify_job_lock の RLS と列権限が詳細設計 4-4 どおりになっている
- [ ] Edge Function の骨組みが、秘密鍵不一致で 401、ロック取得失敗で 200（skipped）を返す（ユニットテストで確認）
- [ ] CI（GitHub Actions）で lint・型検査・テスト・ビルドが走る
- [x] README に、ローカル起動・Supabase セットアップ・Cloudflare Pages のデプロイ手順がある
- [x] 環境変数の値（Supabase の URL・キー、VAPID 鍵、秘密鍵）がリポジトリに含まれていない

## タスク

### グループ1: 雛形・品質基盤（並行実行可能）
- [x] T1: frontend/ に Vite + React 18 + TypeScript の雛形を作成する（package.json、tsconfig、vite.config.ts、index.html、src/main.tsx）
- [x] T2: ESLint + Prettier を設定する（npm scripts: lint、format、typecheck）※T1 完了後に frontend/ へ適用
- [x] T3: supabase/ の雛形を作成する（config.toml、migrations/ ディレクトリ）
- [x] T4: Vitest を導入する（vitest.config.ts、src/test/ に共通ヘルパ配置）※T1 完了後
- [x] T5: Playwright を導入する（e2e/ と playwright.config.ts、ブラウザは未インストールでも可）※T1 完了後
- [x] T6: 規約スキル `vitest-conventions` を作成する（配置・命名・モック・トレーサビリティ・Tの症状カタログ。基本設計 1-5 の注記に対応。単体テストのコード生成前に必要）
- [x] T7: .gitignore と .env.example を作成する（キーの名前のみ。値は空）

### グループ2: フロントエンド共通基盤（T1 完了後）
- [x] T8: lib/ を作成する
  - supabase.ts（クライアントの単一インスタンス、環境変数の読み込み）
  - errors.ts（AppError: code / message / cause）
  - messages.ts（詳細設計 5-3 の全コードと文言）
  - constants.ts（TITLE_MAX_LENGTH = 200）
  - datetime.ts（UTC ↔ JST 変換、日付のみの期限は 23:59:59 JST）
  - logger.ts（開発時のみ console 出力）
- [x] T9: PWA の基盤を作成する（vite-plugin-pwa を injectManifest で設定、public/sw.js に push / notificationclick の受け口のみ、manifest の仮アイコン）
- [x] T10: app/ と pages/ の骨組みを作成する（ルーティング、認証ガードの枠、SCR-01〜SCR-05 のプレースホルダ画面。Supabase を直接 import しない）

### グループ3: Supabase 基盤（T3 完了後）
- [x] T11: supabase/migrations/0001_init.sql を作成する（tasks、push_subscriptions、updated_at / notified_at のトリガー、インデックス5本。詳細設計 4-1〜4-3）
- [x] T12: supabase/migrations/0002_notify_lock.sql を作成する（notify_job_lock、RLS 有効化・ポリシーなし、anon / authenticated への REVOKE）
- [x] T13: supabase/migrations/0003_rls.sql を作成する（RLS ポリシー、tasks の DELETE ポリシーなし、列単位の UPDATE 権限。詳細設計 4-4）
- [x] T14: supabase/setup/ に環境ごとのセットアップ手順 SQL を作成する（S-0 の拡張確認、S-1 / S-2 の Vault 登録、S-3 の cron.schedule 2件。詳細設計 4-5。値はプレースホルダ）
- [x] T15: Edge Function の骨組みを作成する
  - _shared/constants.ts、_shared/logger.ts
  - notify-due-tasks/index.ts（秘密鍵検証 → リース取得 → 処理の枠 → リース解放を finally で実行。処理本体は F-07 で実装）
  - dueTaskSelector.ts、pushSender.ts（インターフェースのみ）

### グループ4: テストと検証（グループ2・3 完了後）
- [x] T16: 定数一致テストを作成する（frontend の TITLE_MAX_LENGTH と _shared/constants.ts の値が同じであることを確認）
- [x] T17: 単体テストを作成する（datetime.ts、Edge Function の秘密鍵検証とリース分岐）。テスト仕様は `testspec-writer` で `docs/tests/unit/` に作成してから、`test-loop` で生成・実行する
- [x] T18: マイグレーションの検証を行う（ローカル Supabase で 0001〜0003 を適用し、RLS と列権限を確認）。Docker が使えない場合は、この項目を未実施として報告する

### グループ5: CI と文書（グループ4 完了後）
- [x] T19: .github/workflows/ci.yml を作成する（lint、typecheck、Vitest、build）
- [x] T20: README.md にセットアップ手順（ローカル起動、Supabase、Vault 登録、Cloudflare Pages の設定値）を書く

## 参照ドキュメント
- 要件定義: `docs/specs/requirements-definition.md`
- 基本設計: `docs/specs/basic-design.md`（1-2 ソフトウェア構成、1-5 技術スタック、6-3 スキーマ）
- 詳細設計: `docs/specs/detailed-design.md`（3 実装方針、4 ストレージ物理設計、5 各種一覧）
- API 仕様: `docs/specs/api/openapi.yaml`

## 確認事項（承認時に判断が必要）
1. Supabase CLI と Docker をこの環境に入れてよいか（T18 に必要）。入れられない場合、T18 は未実施になります。
2. Supabase と Cloudflare Pages のアカウント作成と値の設定は、ご本人の作業になります（T14・T20 の手順書は作りますが、実値は入れません）。
3. 基盤の作成は、CLAUDE.md の流れでは「実装」にあたります。承認後に T1 から順に進めます。

## 完了メモ（実装時の判断と未検証の項目）

### 検証結果
- [x] `npm ci` / `npm run build` が成功（frontend/）
- [x] `npm run lint` / `typecheck` / `format:check` / `npm test`（37 件）が成功
- [x] `npm run verify:migrations`（PGlite）で 35 件が成功。RLS・列権限・トリガー・インデックス・制約・リース・BAT-02 相当を確認
- [x] 環境変数の値がリポジトリに含まれていないことを確認（秘密値の文字列を検索して 0 件）
- [ ] **未実施**: ローカルの Supabase（Docker と Supabase CLI が必要）での適用。Docker が使えないため、PGlite で代替。Auth・pg_cron・Vault は再現していない
- [ ] **未実施**: Edge Function（`notify-due-tasks/index.ts`）の実行。Deno が未導入のため、401 と 200（skipped）の応答は実行で確認していない。判定の部品（`requestAuth.ts`・`notifyLock.ts`）は単体テストで確認済み
- [ ] **未実施**: GitHub Actions の実行（ワークフローの YAML は構文を確認済み）

### 設計からの逸脱（設計書の更新が必要 → 基本設計 v1.2・詳細設計 v1.2 に反映済み）
1. **vite-plugin-pwa を使わない**（基本設計 1-2・1-5、詳細設計 3-1 の記述と異なる）。Service Worker の生成（Workbox）が Node 18 で失敗したため。`public/sw.js`・`public/manifest.webmanifest` を手書きし、`src/lib/serviceWorker.ts` で登録する。
2. **Edge Function のモジュールを追加**: `requestAuth.ts`（秘密鍵の判定）、`notifyLock.ts`（リースの取得と解放）、`pushSender.ts` の分類関数。詳細設計 2-2 の一覧に追加する。
3. **権限の強化**: 0003 で、anon と authenticated の既定権限をいったん全て外し、必要な分だけ与えた。TRUNCATE・REFERENCES・TRIGGER も外す（詳細設計 4-4 には無い）。
4. **Vitest の対象**: `supabase/functions/**/*.test.ts` も Vitest で実行する（詳細設計 3-1 では Edge Function の単体テストを想定していた）。

### 環境の制約
- Node 20.20.2 に上げて依存を更新済み。Vite 8・Vitest 4・ESLint 10・Playwright 1.66 など。React は 18、TypeScript は 5.9 のまま（設計書の指定と、ツールの対応範囲に合わせた）。
- 監査（`npm audit`）: frontend・ルートともに 0 件（依存を更新後）。
