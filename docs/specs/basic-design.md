# 基本設計書: 個人用TODO Webアプリ

> ステータス: 承認済み（改訂 v1.3。8章の未確定事項2件は未決のまま残す）
> 改訂履歴: v1.1 詳細設計 v1.1 と整合（通知ロック・Vault）。v1.2 PWA を手書きの Service Worker に変更（vite-plugin-pwa 不採用）、テーブル権限の強化、実行環境（Node.js）の明記。 追補: Node.js 20.19 以上へ移行し、Vite 8・Vitest 4 などへ版を更新（脆弱性の解消）。v1.3 再レビューを反映（タイムゾーン、O-01 の既定値、購読の再登録、iOS の対応条件、通知の取りこぼし、メール確認の未確定事項）。
> 入力: `docs/specs/requirements-definition.md`（確定）、`docs/ideas/idea-summary.md`
> 関連: API詳細は `docs/specs/api/openapi.yaml`

## 1. アーキテクチャ設計

### 1-1. システム構成

スマホ・PCのブラウザで動く React（PWA）のフロントエンドが、マネージド BaaS（Supabase）の PostgreSQL・認証・Edge Functions を利用する構成とする。自前のAPIサーバは持たない。期限通知は、Supabase 内の定期ジョブ（pg_cron）が Edge Function を呼び出し、Web Push で端末へ送る。

```mermaid
graph TB
  subgraph Clients[利用者の端末]
    PC[PC ブラウザ]
    SP[スマホ ブラウザ / ホーム画面アプリ PWA]
  end

  subgraph Hosting[静的ホスティング: Cloudflare Pages]
    Static[React + Vite の静的ファイル / Service Worker]
  end

  subgraph Supabase[Supabase: 無料枠]
    Auth[Auth\nメール＋パスワード]
    REST[PostgREST\nテーブルAPI（RLS適用）]
    DB[(PostgreSQL)]
    Cron[pg_cron\n5分ごと・毎日]
    Edge[Edge Function\nnotify-due-tasks]
  end

  Push[Push サービス\nブラウザ提供（FCM / Mozilla / Apple）]

  PC -->|HTTPS| Static
  SP -->|HTTPS| Static
  PC -->|HTTPS: supabase-js| Auth
  PC -->|HTTPS: supabase-js| REST
  SP -->|HTTPS: supabase-js| Auth
  SP -->|HTTPS: supabase-js| REST
  REST --> DB
  Auth --> DB
  Cron -->|pg_net HTTP POST（秘密鍵付き）| Edge
  Edge -->|SELECT / UPDATE| DB
  Edge -->|Web Push（VAPID）| Push
  Push -->|通知| PC
  Push -->|通知| SP
```

### 1-2. ソフトウェア構成

| コンポーネント | 製品・技術 | バージョン（目安） | 役割 |
| --- | --- | --- | --- |
| フロントエンド | React + TypeScript + Vite | React 18 / Vite 8 | 画面描画、操作処理 |
| PWA | 手書きの Service Worker（`public/sw.js`）と Web App Manifest（`public/manifest.webmanifest`）。ビルド用のプラグインは使わない | — | オフライン時の画面表示、ホーム画面への追加、Push 受信 |
| 静的ホスティング | Cloudflare Pages | — | 静的ファイルの配信（HTTPS） |
| BaaS | Supabase（無料プラン） | — | 認証・DB・API・定期実行・Edge Functions |
| データベース | PostgreSQL（Supabase 提供） | 15 | データの永続化、RLS によるアクセス制御 |
| 認証 | Supabase Auth | — | メール＋パスワード認証、JWT 発行 |
| 定期実行 | pg_cron + pg_net（Supabase 拡張） | — | 通知対象の検出、完全削除の実行 |
| サーバレス処理 | Supabase Edge Functions（Deno / TypeScript） | — | 期限通知の送信処理 |
| Push 送信 | web-push（npm、VAPID 署名） | 3.x | ブラウザの Push サービスへの送信 |

### 1-3. ネットワーク構成

- 通信は HTTPS のみ。フロントエンドとSupabaseはいずれもインターネット経由の公開エンドポイントを使う。
- 自前のサーバを持たないため、独自のファイアウォールや DMZ は設けない。
- Edge Function（notify-due-tasks）は公開エンドポイントだが、共有秘密鍵（ヘッダ）が一致しない呼び出しは拒否する。
- DB への直接接続は利用者に公開しない。利用者は REST 経由（RLS 適用）のみアクセスする。

### 1-4. アプリケーション機能構成

| ID | 機能名 | 概要 | 実装方式 | 対応要件 |
| --- | --- | --- | --- | --- |
| F-01 | 登録・ログイン・ログアウト | メール＋パスワードの認証 | 画面 + Supabase Auth | F-09 |
| F-02 | タスク追加 | タスク名（必須）と期限（任意）で登録 | 画面 + REST | F-01 |
| F-03 | タスク一覧表示 | 未完了タスクを期限順に表示 | 画面 + REST | F-02 |
| F-04 | タスク編集 | タスク名・期限の変更 | 画面 + REST | F-03 |
| F-05 | 完了切替 | 完了・未完了の切替 | 画面 + REST | F-04 |
| F-06 | 削除（論理削除） | ゴミ箱へ移動、30日後に完全削除 | 画面 + REST + pg_cron | F-05 |
| F-07 | ゴミ箱からの復元 | 論理削除したタスクを戻す | 画面 + REST | F-05 |
| F-08 | 期限通知 | 期限の1時間前に Web Push で通知 | Edge Function + pg_cron | F-07 |
| F-09 | 端末間での共有 | ログイン後、同じデータをどの端末でも表示 | REST（サーバ側に保存） | F-08 |
| F-10 | エクスポート / インポート | JSON の書き出し・読み込み | 画面（端末内で処理） | 復旧方針 |
| O-01 | 完了済みの表示切替 | 完了済みタスクの表示・非表示 | 画面 | O-01 |

### 1-5. 技術スタック

プロジェクト固有のツール選定の正本。テスト／自動化ツールもここに記載する。

| 区分 | 採用技術 | 備考 |
| --- | --- | --- |
| 言語 | TypeScript（フロントエンド、Edge Function） | Edge Function は Deno 実行 |
| フロントエンド FW | React 18 + Vite 8 | 無料ホスティングで静的配信 |
| PWA | 手書きの Service Worker とマニフェスト（vite-plugin-pwa は不採用） | ホーム画面追加・Push 受信。Service Worker の生成（Workbox）は Node 18 で失敗したため使わない |
| 実行環境 | Node.js 20.19 以上（Vite 8 の要件）。CI・デプロイも Node 20 | 各パッケージの engines で宣言する（frontend/・ルートの package.json） |
| BaaS | Supabase（無料プラン） | 認証・DB・定期実行を一括で賄う |
| DB | PostgreSQL 15（Supabase） | RLS でユーザーごとにデータを分離 |
| ホスティング | Cloudflare Pages（無料） | GitHub 連携で自動デプロイ |
| 単体テスト（実行手段） | Vitest 4 | 純粋関数・フロントのロジック、Edge Function のロジック |
| 結合・総合テスト（実行手段） | Playwright（TypeScript） | ブラウザ経由の画面操作、画面↔Supabase 連携 |
| Lint / フォーマッタ | ESLint + Prettier | CI で検査 |
| CI | GitHub Actions | テスト実行、Pages へのデプロイ |

> 注: Vitest 用の規約スキルは作成済み（`.claude/skills/vitest-conventions/`）。
> 既定の想定（Python/Django/React/PostgreSQL）からの変更理由は「1-6. 技術選定の理由」を参照。

### 1-6. 技術選定の理由

- 費用0円の制約に対し、Django 等の自前APIサーバは無料で安定して常時稼働させる場所が限られる。
- Supabase は認証・PostgreSQL・定期実行・サーバレス関数を無料枠で一括提供するため、構成要素を最小にできる。
- 利用者は本人のみで、アクセス量は極小。RLS による行単位の分離で、データ保護要件（5-3）を満たせる。

**留意事項（導入前に公式の最新情報を確認）**

- Supabase 無料プランは、一定期間アクセスがないプロジェクトが自動停止する場合がある。定期ジョブが停止を防ぐかは要確認。停止した場合は再開操作が必要。
- 無料枠の上限（DB 容量、Edge Function 実行回数、帯域）は要件上十分と見込むが、運用中に確認する。
- PWA の Push 通知（iOS）は、iOS 16.4 以上で、ホーム画面に追加したアプリからのみ受け取れる。ブラウザタブでの利用では通知を有効にできない前提とする。

---

## 2. 画面設計

### 2-1. 画面一覧

| ID | 画面名 | 概要 | 遷移元 | 遷移先 |
| --- | --- | --- | --- | --- |
| SCR-01 | 認証画面 | 登録・ログイン（同一画面で切替） | 起動時（未ログイン） | SCR-02 |
| SCR-02 | タスク一覧画面 | 未完了タスクの一覧、追加、完了切替、O-01 の表示切替 | SCR-01, SCR-03, SCR-04, SCR-05 | SCR-03, SCR-04, SCR-05 |
| SCR-03 | タスク編集画面 | タスク名・期限の編集、論理削除 | SCR-02 | SCR-02 |
| SCR-04 | 設定画面 | 通知の有効化、エクスポート／インポート、ログアウト | SCR-02 | SCR-02, SCR-01 |
| SCR-05 | ゴミ箱画面 | 論理削除したタスクの一覧、復元 | SCR-02 | SCR-02 |

### 2-2. 画面遷移

```mermaid
flowchart LR
  SCR01[SCR-01 認証画面] -->|ログイン・登録成功| SCR02[SCR-02 タスク一覧画面]

  SCR02 -->|タスク選択| SCR03[SCR-03 タスク編集画面]
  SCR02 -->|設定ボタン| SCR04[SCR-04 設定画面]
  SCR02 -->|ゴミ箱ボタン| SCR05[SCR-05 ゴミ箱画面]

  SCR03 -->|保存・戻る・削除| SCR02
  SCR04 -->|戻る| SCR02
  SCR04 -->|ログアウト| SCR01
  SCR05 -->|戻る| SCR02
```

### 2-3. 画面仕様

#### SCR-01: 認証画面

**表示項目**

| 項目名 | 種別 | 説明 | 入力チェック |
| --- | --- | --- | --- |
| モード切替 | タブ | 「ログイン」「新規登録」 | — |
| メールアドレス | テキスト入力 | ログインID | 必須・メール形式 |
| パスワード | パスワード入力 | 8文字以上 | 必須・8文字以上 |
| 送信ボタン | ボタン | ログインまたは登録 | — |
| エラーメッセージ | テキスト | 認証失敗、登録済みメールなど | — |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| ログイン | 送信（ログインモード） | Supabase Auth にメール・パスワードで認証。成功で SCR-02 へ。失敗はエラー表示。 |
| 新規登録 | 送信（登録モード） | Supabase Auth に登録。成功で SCR-02 へ。登録済みならエラー表示。 |

#### SCR-02: タスク一覧画面

**表示項目**

| 項目名 | 種別 | 説明 | 入力チェック |
| --- | --- | --- | --- |
| タスク名入力 | テキスト入力 | 新規タスク名 | 必須・1〜200文字 |
| 期限入力 | 日時入力 | 任意。日付のみ、または日付と時刻 | 任意・日時形式 |
| 追加ボタン | ボタン | タスクを登録 | — |
| タスク一覧 | リスト | 未完了タスクを期限の早い順に表示（期限なしは末尾）。各行に完了チェック、タスク名、期限 | — |
| 期限超過の表示 | 表示 | 期限を過ぎた未完了タスクは色を変える | — |
| 完了済みを表示 | トグル（O-01） | 完了済みタスクの表示・非表示。既定は非表示（未完了のみ表示） | — |
| 設定ボタン / ゴミ箱ボタン | ボタン | SCR-04 / SCR-05 へ遷移 | — |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 一覧取得 | 画面表示 | `tasks` を RLS 経由で取得（deleted_at が NULL のもの）。完了済みは O-01 の設定に従う。 |
| 追加 | 追加ボタン | 入力チェック後、`tasks` に INSERT。一覧を再取得。 |
| 完了切替 | チェックボックス | `completed_at` を現在時刻または NULL に UPDATE。 |
| タスク選択 | 行クリック | SCR-03 へ遷移。 |

#### SCR-03: タスク編集画面

**表示項目**

| 項目名 | 種別 | 説明 | 入力チェック |
| --- | --- | --- | --- |
| タスク名 | テキスト入力 | 変更後のタスク名 | 必須・1〜200文字 |
| 期限 | 日時入力 | 任意。クリアで期限なし | 任意・日時形式 |
| 保存ボタン | ボタン | 変更を保存 | — |
| 削除ボタン | ボタン | 論理削除（確認ダイアログを表示） | — |
| 戻る | リンク | 保存せず SCR-02 へ | — |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 保存 | 保存ボタン | 入力チェック後、`title`・`due_at` を UPDATE。期限が変わった場合は `notified_at` を NULL に戻す（DB トリガーで実施）。 |
| 削除 | 削除ボタン → 確認 | `deleted_at` に現在時刻を UPDATE（論理削除）。SCR-02 へ戻る。 |

#### SCR-04: 設定画面

**表示項目**

| 項目名 | 種別 | 説明 | 入力チェック |
| --- | --- | --- | --- |
| 通知を有効にする | スイッチ | Push 通知の購読を登録・解除 | — |
| エクスポート | ボタン | 全タスクを JSON ファイルでダウンロード | — |
| インポート | ファイル選択 | JSON ファイルを読み込み、タスクを追加 | JSON 形式・必須項目の存在 |
| ログアウト | ボタン | ログアウトして SCR-01 へ | — |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 通知の有効化 | スイッチ ON | ブラウザの通知許可を求め、Push 購読情報を `push_subscriptions` に保存。同じ `endpoint` の行が既にある場合は、先に DELETE してから INSERT する（UPDATE 権限を付与しないため）。 |
| 通知の無効化 | スイッチ OFF | 該当端末の購読情報を `push_subscriptions` から削除。 |
| エクスポート | ボタン | 論理削除を含まない全タスクを JSON 化してダウンロード（F-10 参照）。 |
| インポート | ファイル選択 | JSON を検証し、各タスクを新規 ID で追加。既存タスクは変更しない。不正な行は件数と理由を表示し、残りは取り込む。 |

#### SCR-05: ゴミ箱画面

**表示項目**

| 項目名 | 種別 | 説明 |
| --- | --- | --- |
| 削除済みタスク一覧 | リスト | タスク名、削除日時、完全削除予定日（削除日時の30日後） |
| 復元ボタン | ボタン | 行ごとに復元 |

**処理内容**

| アクション | トリガー | 処理内容 |
| --- | --- | --- |
| 一覧取得 | 画面表示 | `deleted_at` が NULL でなく、30日以内のタスクを取得。 |
| 復元 | 復元ボタン | `deleted_at` を NULL に UPDATE。 |

---

## 3. API設計

### 3-1. API一覧

本システムは自前の API サーバを持たない。利用する API は次の3種類。

| 種別 | パス（例） | メソッド | 概要 | 認証 |
| --- | --- | --- | --- | --- |
| Supabase Auth | `/auth/v1/signup` / `/auth/v1/token?grant_type=password` / `/auth/v1/logout` | POST | 登録・ログイン・ログアウト | ユーザー（JWT） |
| REST（テーブル） | `/rest/v1/tasks` | GET / POST / PATCH | タスクの取得・追加・更新（論理削除を含む） | ユーザー（JWT）＋RLS |
| REST（テーブル） | `/rest/v1/push_subscriptions` | POST / DELETE | Push 購読の登録・解除 | ユーザー（JWT）＋RLS |
| Edge Function | `/functions/v1/notify-due-tasks` | POST | 期限が近いタスクの通知送信（pg_cron から呼び出し） | 秘密鍵ヘッダ |

- 利用者向けの操作は REST（テーブル）で行う。詳細は `docs/specs/api/openapi.yaml` の Edge Function 定義を参照する。
- REST のテーブル操作は Supabase が自動生成するため、OpenAPI では個別定義しない。許可範囲は RLS ポリシー（5. 参照）で定義する。

### 3-2. API仕様

**参照先**: [`docs/specs/api/openapi.yaml`](./api/openapi.yaml)

---

## 4. バッチ処理設計

### 4-1. バッチ処理一覧

| ID | バッチ名 | 実行タイミング | 概要 |
| --- | --- | --- | --- |
| BAT-01 | 期限通知バッチ | 5分ごと（`*/5 * * * *`） | 1時間以内に期限が来る未完了タスクについて、登録された端末へ Web Push を送る |
| BAT-02 | 完全削除バッチ | 毎日 03:00（`0 3 * * *`） | 論理削除から30日を過ぎたタスクを物理削除する |

### 4-2. バッチ処理仕様

#### BAT-01: 期限通知バッチ

**処理内容**

1. pg_cron が5分ごとに、pg_net で Edge Function `notify-due-tasks` を呼び出す（秘密鍵をヘッダに付与。秘密鍵と呼び出し先 URL は Vault から読む）。
2. Edge Function が `notify_job_lock` のリース（有効期限4分）を取得する。取得できなければ（別の実行が保持中なら）処理せず、スキップを記録して終了する。
3. Edge Function が次の条件のタスクを取得する。
   - `due_at` が現在時刻より後、かつ現在時刻の1時間後以前
   - `completed_at` が NULL、`deleted_at` が NULL
   - `notified_at` が NULL
4. 対象タスクごとに、そのユーザーの `push_subscriptions` の全端末へ Web Push を送る。
   - 通知内容: タスク名と期限時刻（例:「○○ の期限は 15:00 です」）
5. 1件以上の端末へ送信できたタスクは `notified_at` に現在時刻を書き込む。
6. 送信できた件数・失敗件数を実行ログに記録する。
7. 成功・失敗にかかわらず、ロックを解放する。

**入出力**

| 種別 | 名称 | 説明 |
| --- | --- | --- |
| 入力 | `tasks` | 通知対象の抽出 |
| 入力 | `push_subscriptions` | 送信先の端末 |
| 入出力 | `notify_job_lock` | 多重実行の防止（リースの取得・解放） |
| 出力 | Web Push | 端末への通知 |
| 出力 | `tasks.notified_at` | 二重通知の防止 |
| 出力 | 実行ログ | Supabase のログに出力 |

**エラー時の挙動**

- 購読が無効（410 / 404 応答）の端末: その購読を `push_subscriptions` から削除する。他端末への送信は継続する。
- 送信失敗（その他）: 当該タスクは `notified_at` を更新せず、次回の実行で再試行する。
- 全端末の送信に失敗した場合でも、Edge Function は他のタスクの処理を継続する。
- ロックを取得できなかった場合は、INFO ログを出して HTTP 200 を返す（次回の実行で処理する）。
- 処理中に例外が起きても、ロックは必ず解放する。解放できなくてもリースは4分で失効するため、次回の実行は妨げられない。

**冪等性**

- 同じタスクに二重で通知しないよう、`notified_at` で判定する。
- 5分間隔の実行が重ならないよう、`notify_job_lock` のリース（4分）で多重実行を防ぐ。
- 期限を変更した場合は、DB トリガーで `notified_at` を NULL に戻し、新しい期限で再度通知対象にする。

#### BAT-02: 完全削除バッチ

**処理内容**

1. `tasks` のうち `deleted_at` が現在時刻の30日より前のものを物理削除する。

**エラー時の挙動**

- 失敗時は次回（翌日）に再実行される。利用者への通知は行わない。

---

## 5. 帳票・ファイル設計

### 5-1. 帳票・ファイル一覧

| ID | 名称 | 出力トリガー | フォーマット | 概要 |
| --- | --- | --- | --- | --- |
| FILE-01 | タスクエクスポートファイル | SCR-04 のエクスポートボタン | JSON（UTF-8） | 全タスクを端末へダウンロードする（バックアップ用） |

### 5-2. 帳票・ファイル仕様

#### FILE-01: タスクエクスポートファイル

**ファイル名**: `todo-export_YYYYMMDD_HHMMSS.json`

**構造**

```json
{
  "format_version": 1,
  "exported_at": "2026-12-20T12:00:00+09:00",
  "tasks": [
    {
      "title": "レポートを提出する",
      "due_at": "2026-12-21T15:00:00+09:00",
      "completed_at": null
    }
  ]
}
```

**出力項目**

| 項目名 | データソース | 説明 |
| --- | --- | --- |
| format_version | 固定値 1 | 将来の形式変更に備える |
| exported_at | 出力時刻 | ISO 8601 形式 |
| tasks[].title | `tasks.title` | タスク名 |
| tasks[].due_at | `tasks.due_at` | 期限（NULL 可） |
| tasks[].completed_at | `tasks.completed_at` | 完了日時（NULL 可） |

**出力条件**

- 論理削除されたタスク（ゴミ箱内）は含めない。
- 完了済みを含む全タスクを出力する。

**インポートの検証**

- `format_version` が 1 であること。
- 各タスクは `title` が必須（1〜200文字）。`due_at` と `completed_at` は NULL 可。
- 不正なタスクは取り込まず、件数と行の内容を画面に表示する。

---

## 6. ストレージ設計

### 6-1. 使用ストレージ

| ストレージ種別 | 製品・技術 | 用途 | 選定理由 |
| --- | --- | --- | --- |
| RDB | PostgreSQL 15（Supabase） | タスク、Push 購読、認証ユーザー | 無料枠で提供され、RLS と定期実行を同じ基盤で扱えるため |
| ブラウザ内保存 | Service Worker キャッシュ（PWA） | 画面の静的ファイルのキャッシュ | オフライン時にも画面を開けるようにするため。タスクのデータは保存しない |

### 6-2. データモデル（ER図）

```mermaid
erDiagram
  auth_users {
    uuid id PK
    string email
  }

  tasks {
    uuid id PK
    uuid user_id FK
    string title
    timestamptz due_at
    timestamptz completed_at
    timestamptz deleted_at
    timestamptz notified_at
    timestamptz created_at
    timestamptz updated_at
  }

  push_subscriptions {
    uuid id PK
    uuid user_id FK
    text endpoint
    text p256dh
    text auth
    timestamptz created_at
  }

  auth_users ||--o{ tasks : "所有する"
  auth_users ||--o{ push_subscriptions : "登録する"
```

### 6-3. スキーマ定義

#### テーブル名: tasks

タスクを管理する。ユーザー情報は Supabase の `auth.users` を使い、独自のユーザーテーブルは持たない。

| カラム名 | 型 | 制約 | 説明 |
| --- | --- | --- | --- |
| id | uuid | PRIMARY KEY, NOT NULL, DEFAULT gen_random_uuid() | 主キー |
| user_id | uuid | NOT NULL, FK → auth.users(id) ON DELETE CASCADE | 所有ユーザー |
| title | varchar(200) | NOT NULL, CHECK (char_length(title) BETWEEN 1 AND 200) | タスク名 |
| due_at | timestamptz | NULL 可 | 期限（日付のみの場合は、日本時間（JST）の当日 23:59:59 とする。時刻の基準は JST に固定する） |
| completed_at | timestamptz | NULL 可 | 完了日時。NULL は未完了 |
| deleted_at | timestamptz | NULL 可 | 論理削除日時。NULL は有効 |
| notified_at | timestamptz | NULL 可 | 期限通知を送った日時 |
| created_at | timestamptz | NOT NULL, DEFAULT now() | 作成日時 |
| updated_at | timestamptz | NOT NULL, DEFAULT now() | 更新日時（トリガーで更新） |

**インデックス**

| インデックス名 | 定義 | 用途 |
| --- | --- | --- |
| `idx_tasks_user_list` | `(user_id, deleted_at, completed_at, due_at NULLS LAST)` | 一覧取得（SCR-02） |
| `idx_tasks_trash` | `(user_id, deleted_at) WHERE deleted_at IS NOT NULL` | ゴミ箱（SCR-05） |
| `idx_tasks_due_pending` | `(due_at) WHERE completed_at IS NULL AND deleted_at IS NULL AND notified_at IS NULL` | 通知対象の抽出（部分インデックス、BAT-01） |
| `idx_tasks_purge` | `(deleted_at) WHERE deleted_at IS NOT NULL` | 完全削除（BAT-02） |

**トリガー**

- `due_at` が変更されたとき、`notified_at` を NULL に戻す。
- 更新時に `updated_at` を現在時刻にする。

#### テーブル名: push_subscriptions

端末ごとの Web Push 購読情報を管理する。

| カラム名 | 型 | 制約 | 説明 |
| --- | --- | --- | --- |
| id | uuid | PRIMARY KEY, NOT NULL, DEFAULT gen_random_uuid() | 主キー |
| user_id | uuid | NOT NULL, FK → auth.users(id) ON DELETE CASCADE | 所有ユーザー |
| endpoint | text | NOT NULL, UNIQUE | Push サービスの送信先 URL |
| p256dh | text | NOT NULL | 公開鍵（暗号化用） |
| auth | text | NOT NULL | 認証シークレット |
| created_at | timestamptz | NOT NULL, DEFAULT now() | 登録日時 |

**インデックス**

- `idx_push_user` `(user_id)`: 送信先の取得
- `endpoint` の UNIQUE 制約により、同一端末の二重登録を防ぐ。

#### テーブル名: notify_job_lock

通知バッチ（BAT-01）の多重実行を防ぐリースを管理する。1行のみを持つ。利用者はアクセスできず、サービス権限のみが参照・更新する。

| カラム名 | 型 | 制約 | 説明 |
| --- | --- | --- | --- |
| id | int | PRIMARY KEY, CHECK (id = 1) | 固定値 1（1行のみ） |
| locked_until | timestamptz | NOT NULL, DEFAULT 'epoch' | リースの失効時刻。現在時刻より前なら取得可能 |

#### RLS（行レベルセキュリティ）ポリシー

| テーブル | 操作 | 条件 |
| --- | --- | --- |
| tasks | SELECT / INSERT / UPDATE | `user_id = auth.uid()` |
| tasks | DELETE | ポリシーを作らない（利用者による物理削除は禁止。物理削除は BAT-02 のみ） |
| push_subscriptions | SELECT / INSERT / DELETE | `user_id = auth.uid()` |
| push_subscriptions | UPDATE | 許可しない |

- 利用者（authenticated）に列単位で許可する更新は `title`, `due_at`, `completed_at`, `deleted_at` のみ。`notified_at` と `created_at` は利用者から更新できない。
- テーブル権限（RLS の前に操作そのものを絞る多層防御）:

| 対象 | ロール | 付与する権限 |
| --- | --- | --- |
| tasks | anon | なし |
| tasks | authenticated | SELECT、INSERT、列限定の UPDATE（上記の列のみ）。DELETE は付与しない |
| push_subscriptions | anon | なし |
| push_subscriptions | authenticated | SELECT、INSERT、DELETE。UPDATE は付与しない |
| notify_job_lock | anon / authenticated | なし |

- 既定の権限（Supabase が public の表に付与する広い権限）はいったん全て外す。TRUNCATE・REFERENCES・TRIGGER は利用者に付与しない。
- Edge Function と pg_cron の処理は、サービス権限（RLS を迂回）で実行する。`notify_secret` と `notify_function_url` は Supabase Vault に、VAPID 秘密鍵は Edge Function の環境変数に保存し、リポジトリや SQL 文には含めない。
- `tasks` の物理削除（BAT-02）は DELETE ポリシーによらずサービス権限で実行する。利用者による物理削除は行わない。

#### 定期ジョブ（pg_cron）

| ジョブ名 | スケジュール | 処理 |
| --- | --- | --- |
| notify-due-tasks | `*/5 * * * *` | pg_net で Edge Function `notify-due-tasks` を呼び出す。URL は Vault（`notify_function_url`）、秘密鍵は Vault（`notify_secret`）から読む。登録手順は詳細設計 4-5（S-0〜S-3） |
| purge-deleted-tasks | `0 3 * * *` | `DELETE FROM tasks WHERE deleted_at < now() - interval '30 days'` |

---

## 7. 非機能設計

要件定義書の非機能要件に対する設計方針。

| 要件 | 設計方針 |
| --- | --- |
| 可用性 | Supabase / Cloudflare Pages の提供水準に従う（SLA なし）。障害時もタスクデータは保持される。 |
| バックアップ | 利用者による JSON エクスポート（FILE-01）。Supabase の無料枠の自動バックアップは保証されないため、エクスポートを案内する。 |
| 性能 | 一覧は1ユーザーあたり数百件を想定し、`(user_id, deleted_at, completed_at)` インデックスで取得する。 |
| 認証 | メール＋パスワード（Supabase Auth）。パスワードは Supabase 側でハッシュ化して保存する。最小8文字。 |
| 認可 | RLS により、ログイン中のユーザーは自分の行のみ参照・更新できる。 |
| 通信 | HTTPS のみ（Cloudflare Pages、Supabase とも既定で HTTPS）。 |
| 秘密情報 | `notify_secret` と `notify_function_url` は Supabase Vault、VAPID 秘密鍵は Edge Function の環境変数で管理し、リポジトリや SQL 文に含めない。 |
| ログ | エラーと実行件数のみを記録する。タスク名は出力しない。 |
| 脆弱性対策 | 依存パッケージを定期的に更新する（Dependabot）。タスク名は React により自動エスケープして表示する。 |
| 費用 | 全サービスを無料枠で利用する。 |

---

## 8. 次工程への引き継ぎ

- 詳細設計で詰めること:
  - フロントエンドのコンポーネント構成と状態管理
  - Supabase クライアントの初期化・セッション管理
  - Edge Function の内部構造（対象抽出、送信、エラー分岐）
  - インポート時の検証の詳細
  - PWA の Service Worker の更新方針
- 運用前に確認すること:
  - Supabase 無料プランの停止条件（アクセスがない場合）
  - pg_net の利用可否（各環境で詳細設計 4-5 の S-0 を実施）
  - iOS でのホーム画面追加後の Push 通知の動作（詳細設計 8-2 の実機確認）
  - 【未確定】新規登録時のメール確認の要否。要とする場合は、登録後に確認メールの案内を表示する画面（SCR-01）の追加が必要。
  - 【未確定】期限の1時間前から期限までの間に、一度も送信に成功しなかったタスクは通知されない（BAT-01 の抽出条件による）。この取りこぼしを許容するか。
