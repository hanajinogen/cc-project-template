# cc-project-template

『ハーネス＆ループで自走するAI駆動開発』（技術評論社、2026年）のサンプルコードリポジトリです。
要件定義から設計・実装・コードレビュー・テストまでを一貫して進めるための、Claude Code 用プロジェクトテンプレートです（cc は Claude Code の略です）。

> 本リポジトリは書籍のサンプルであり、Anthropic の公式プロジェクトではありません。

## TODO アプリのセットアップ（基盤）

このリポジトリで開発する「個人用 TODO Web アプリ」の開発・デプロイ手順です。設計の正本は `docs/specs/` にあります。

### 構成

| パス | 内容 |
|---|---|
| `frontend/` | React + TypeScript + Vite（PWA）。Cloudflare Pages に配信する |
| `supabase/migrations/` | DB のスキーマ・RLS・列権限（0001〜0003） |
| `supabase/setup/` | 環境ごとに1回だけ実行する手順（拡張の確認、Vault、cron） |
| `supabase/functions/` | Edge Function（期限通知 `notify-due-tasks`） |
| `supabase/verify/` | マイグレーションの検証（Docker 不要） |
| `e2e/`、`playwright.config.ts` | ブラウザ経由のテスト（Playwright） |
| `docs/` | 要件定義・基本設計・詳細設計・テスト仕様書 |

### ローカルでの開発（フロントエンド）

```bash
cd frontend
npm ci
cp .env.example .env.local   # VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY を書く（公開値のみ）
npm run dev                  # http://localhost:5173
```

主なコマンド（`frontend/` で実行）:

| コマンド | 内容 |
|---|---|
| `npm run lint` / `npm run format:check` | ESLint / Prettier の検査 |
| `npm run typecheck` | 型検査 |
| `npm test` | 単体テスト（Vitest。フロントエンドと Edge Function） |
| `npm run build` | 本番ビルド（`frontend/dist/`） |

リポジトリ直下で実行:

| コマンド | 内容 |
|---|---|
| `npm run verify:migrations` | 0001〜0003 を PGlite に適用し、RLS・列権限・トリガーを検証 |
| `npm run test:e2e` | ブラウザテスト（テストはまだない。`npm run test:e2e:install` で Chromium を入れる） |

### Supabase のセットアップ（環境ごとに1回）

Supabase の CLI と、プロジェクト（無料プラン）を用意してから、次の順で進めます。

1. **マイグレーションの適用**: `supabase link --project-ref <project-ref>` のあと `supabase db push`（ローカルなら `supabase start` と `supabase db reset`）。
2. **拡張の確認（S-0）**: `supabase/setup/01_check_extensions.sql` を SQL エディタで実行し、`pg_cron`・`pg_net`・`supabase_vault` の3件が返ることを確認する。
3. **Vault への登録（S-1 / S-2）**: `supabase/setup/02_vault_secrets.sql` の `<...>` を実際の値に置き換えて実行する。値はリポジトリに書かない。
4. **定期ジョブの登録（S-3）**: `supabase/setup/03_cron_jobs.sql` を実行する。
5. **Edge Function のデプロイ**: `supabase functions deploy notify-due-tasks --no-verify-jwt`
6. **Edge Function の環境変数**（Supabase の Secrets に設定する）:
   - `NOTIFY_SHARED_SECRET`: S-2 の `notify_secret` と同じ値
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`（`mailto:` で始まるプロジェクト用の連絡先）

`SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` は Supabase が自動で渡します。設定しないでください。

### Cloudflare Pages へのデプロイ

| 項目 | 値 |
|---|---|
| ルートディレクトリ | `frontend` |
| ビルドコマンド | `npm ci && npm run build` |
| 出力ディレクトリ | `dist` |
| Node.js のバージョン | 20 |
| 環境変数（公開値） | `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`、`VITE_VAPID_PUBLIC_KEY` |

秘密の値（`service_role`、VAPID 秘密鍵、`NOTIFY_SHARED_SECRET`）は Cloudflare Pages に設定しないでください。

### CI

`.github/workflows/ci.yml` が、push と pull request ごとに次を実行します。

- フロントエンド: lint、書式、型検査、単体テスト、ビルド
- データベース: マイグレーションの検証（`npm run verify:migrations`）

## 書籍情報

| 項目 | 内容 |
|---|---|
| 書名 | 『ハーネス＆ループで自走するAI駆動開発』 |
| ISBN | 978-4-297-16043-2 |
| 出版社 | 技術評論社 |
| 書籍ページ | <https://gihyo.jp/book/2026/978-4-297-16043-2> |

テンプレートの仕組みと使い方は、書籍の第5章「プロジェクトテンプレートの説明」で解説しています。

## 前提条件

- Claude Code
- Docker と VS Code（Dev Containers 拡張機能）… `.devcontainer/` の隔離コンテナで動かす場合

## クイックスタート

```bash
git clone https://github.com/noriyukitakei/cc-project-template.git
cd cc-project-template
claude
```

Claude Code が起動したら、次のコマンドを実行します。

```text
/initial-project   … アイデア検討 → 要件定義 → 基本設計 → 詳細設計（最初に一度）
/feature           … 機能の追加（実装・コードレビュー・テストまで）
```

> 初回の起動時に、`.mcp.json` の Playwright MCP サーバーを使うか確認されるので、承認してください。

## 書籍との対応

| やりたいこと | 書籍の解説 |
|---|---|
| 全体像とディレクトリ構成をつかむ | 5-1 ディレクトリ構成と全体像 |
| まず一周試す | 5-2 まず使ってみる ― ToDo アプリで一周する |
| 設計書を作る（`/initial-project`） | 5-3 初期化のドキュメント作成 |
| 機能を追加する（`/feature`） | 5-4 実装とコードレビュー |
| テスト仕様書を作る | 5-5 テスト仕様書の作成 |
| テストコードを作って実行する | 5-6 テストコードの作成と実行 |
| 隔離コンテナ・権限設定・フック | 5-7 開発環境と強制の層 |

工程の順序や成果物の置き場所の正本は [`CLAUDE.md`](./CLAUDE.md) です。

## ライセンス

本リポジトリのサンプルコードは [MIT License](./LICENSE) のもとで公開しています。

## お問い合わせ

本書に関するお問い合わせについては、[技術評論社の書籍ページ](https://gihyo.jp/book/2026/978-4-297-16043-2)のフォームをご使用ください。
