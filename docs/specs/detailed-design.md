# 詳細設計書: 個人用TODO Webアプリ

> ステータス: 承認済み（改訂 v1.3。基本設計書 v1.3 に整合。8-1 の未決事項 #5・#6 は未決のまま残す。実機確認は 8-2 で実施）
> 改訂履歴: v1.1 §8 の未確定事項を解消（Vault・リース・URL の登録手順）。v1.2 PWA を手書きの Service Worker に変更（vite-plugin-pwa 不採用）、Edge Function のモジュール追加（requestAuth・notifyLock）、テーブル権限の強化、単体テストの配置を追記。v1.3 基本設計 v1.3 に合わせて更新（購読の再登録、JST 固定、O-01 の既定値、iOS の対応条件、未確定事項の追加）。
> 入力: `docs/specs/requirements-definition.md`（確定）、`docs/specs/basic-design.md`（承認済み）、`docs/specs/api/openapi.yaml`
> 注: 本書の用語・画面ID（SCR-xx）・機能ID（F-xx / BAT-xx）は基本設計書に従う。

## 1. 処理シーケンス

### 1-1. 認証（SCR-01）

> 注: 新規登録後にメール確認を要するかは未決（8-1 #6）。要する場合は、成功時の遷移を変更する。

```mermaid
sequenceDiagram
  actor User as 利用者
  participant UI as AuthPage
  participant AuthSvc as authService
  participant SB as Supabase Auth

  User->>UI: メール・パスワードを入力して送信
  UI->>UI: validateCredentials()（形式・8文字以上）
  alt 入力不正
    UI-->>User: E-AUTH-003 を表示
  else 入力正常
    UI->>AuthSvc: signIn(email, password) / signUp(email, password)
    AuthSvc->>SB: POST /auth/v1/token or /auth/v1/signup
    alt 認証失敗
      SB-->>AuthSvc: 400 invalid_credentials
      AuthSvc-->>UI: AppError(E-AUTH-001)
      UI-->>User: E-AUTH-001 を表示
    else 登録済み
      SB-->>AuthSvc: 422 user_already_exists
      AuthSvc-->>UI: AppError(E-AUTH-002)
      UI-->>User: E-AUTH-002 を表示
    else 成功
      SB-->>AuthSvc: セッション（JWT・リフレッシュトークン）
      AuthSvc-->>UI: Session
      UI-->>User: SCR-02 へ遷移
    end
  end
```

### 1-2. タスク追加（F-02）

```mermaid
sequenceDiagram
  actor User as 利用者
  participant UI as TaskListPage
  participant Val as taskValidator
  participant Repo as taskRepository
  participant SB as Supabase REST

  User->>UI: タスク名・期限を入力して追加
  UI->>Val: validateNewTask(input)
  alt 不正
    Val-->>UI: ValidationError[]
    UI-->>User: E-TASK-001 / E-TASK-002 / E-TASK-003 を該当欄に表示
  else 正常
    Val-->>UI: NewTask（title 整形済み、due_at を UTC の ISO 文字列へ変換）
    UI->>Repo: insert(NewTask)
    Repo->>SB: POST /rest/v1/tasks（user_id は auth.uid() の既定値、RLS で検査）
    alt 成功
      SB-->>Repo: 201 Created
      Repo-->>UI: Task
      UI->>UI: 一覧を再取得（sortTasks 適用）
      UI-->>User: 一覧に追加されたタスクを表示
    else 通信・サーバーエラー
      SB-->>Repo: エラー
      Repo-->>UI: AppError(E-NET-001 または E-SYS-001)
      UI-->>User: 入力内容を保持したままエラーを表示
    end
  end
```

### 1-3. 完了切替（F-05）

```mermaid
sequenceDiagram
  actor User as 利用者
  participant UI as TaskListPage
  participant Repo as taskRepository
  participant SB as Supabase REST

  User->>UI: チェックボックスを操作
  UI->>UI: 楽観的に表示を切替（completed_at を仮設定）
  UI->>Repo: setCompleted(id, completed)
  Repo->>SB: PATCH /rest/v1/tasks?id=eq.{id}  body: {completed_at: now or null}
  alt 成功
    SB-->>Repo: 200 OK
    Repo-->>UI: Task
  else 失敗
    SB-->>Repo: エラー
    Repo-->>UI: AppError(E-NET-001)
    UI->>UI: 表示を元に戻す
    UI-->>User: E-NET-001 を表示
  end
```

### 1-4. 編集・論理削除・復元（F-04 / F-06 / F-07）

```mermaid
sequenceDiagram
  actor User as 利用者
  participant Edit as TaskEditPage
  participant Trash as TrashPage
  participant Repo as taskRepository
  participant SB as Supabase REST
  participant DB as PostgreSQL

  User->>Edit: 保存
  Edit->>Repo: update(id, {title, due_at})
  Repo->>SB: PATCH /rest/v1/tasks?id=eq.{id}
  SB->>DB: UPDATE（BEFORE トリガー: due_at 変更時に notified_at = NULL、updated_at = now()）
  DB-->>SB: 更新結果
  SB-->>Repo: 200 OK
  Repo-->>Edit: Task

  User->>Edit: 削除（確認ダイアログで OK）
  Edit->>Repo: softDelete(id)
  Repo->>SB: PATCH {deleted_at: now}

  User->>Trash: 復元
  Trash->>Repo: restore(id)
  Repo->>SB: PATCH {deleted_at: null}
```

### 1-5. 期限通知（BAT-01）

```mermaid
sequenceDiagram
  participant Cron as pg_cron（5分ごと）
  participant Net as pg_net
  participant Fn as Edge Function notify-due-tasks
  participant DB as PostgreSQL（service role）
  participant Push as Push サービス（端末のブラウザ）

  Cron->>Net: net.http_post(関数URL, ヘッダ x-notify-secret)
  Net->>Fn: POST /functions/v1/notify-due-tasks
  Fn->>Fn: 秘密鍵を検証（不一致は 401）
  Fn->>DB: ロック取得（notify_job_lock を UPDATE。取得できなければ処理せず、NotifyResult の件数がすべて 0 の 200 を返して終了）
  Fn->>DB: selectDueTasks(now, now+60分, limit 500)
  DB-->>Fn: Task[]
  loop 各タスク
    Fn->>DB: selectSubscriptions(user_id)
    DB-->>Fn: Subscription[]
    alt 購読なし
      Fn->>Fn: スキップ（notified_at は更新しない）
    else 購読あり
      loop 各購読
        Fn->>Push: sendNotification(subscription, payload, TTL=3600)
        alt 201 / 202
          Push-->>Fn: 成功
        else 404 / 410
          Push-->>Fn: 購読が無効
          Fn->>DB: deleteSubscription(endpoint)
        else その他
          Push-->>Fn: 失敗
          Fn->>Fn: 失敗件数を加算（ログは WARN）
        end
      end
      alt 1端末以上に成功
        Fn->>DB: markNotified(task_id)（WHERE notified_at IS NULL）
      else 全端末失敗
        Fn->>Fn: 次回実行で再試行（notified_at は更新しない）
      end
    end
  end
  Fn->>DB: ロック解放（locked_until を過去へ更新。finally で必ず実行）
  Fn-->>Net: 200 NotifyResult
```

### 1-6. エクスポート・インポート（F-10）

```mermaid
flowchart TD
  Start([エクスポート]) --> Fetch[taskRepository.listAllActive\n論理削除を除く全件]
  Fetch --> Build[transferService.buildExportFile\nformat_version=1, exported_at]
  Build --> Download[Blob を生成して JSON をダウンロード]
  Download --> End1([終了])

  Start2([インポート]) --> Read[ファイルを UTF-8 で読み込み]
  Read --> ParseOK{JSON として解析可能?}
  ParseOK -->|いいえ| E1[E-IMP-001 を表示して終了]
  ParseOK -->|はい| Ver{format_version = 1?}
  Ver -->|いいえ| E1
  Ver -->|はい| Rows[各タスクを検証]
  Rows --> Valid{有効な行}
  Valid -->|無効な行| Skip[行番号と理由を収集し、取り込みから除外]
  Valid -->|有効な行| Insert[taskRepository.insertMany\n新規 ID で追加]
  Skip --> Insert
  Insert --> Report[取り込み件数・除外件数（行番号）を表示]
  Report --> End2([終了])
```

### 1-7. 通知の登録・解除（SCR-04）

```mermaid
sequenceDiagram
  actor User as 利用者
  participant UI as SettingsPage
  participant Push as pushService
  participant SW as Service Worker
  participant Browser as Push サービス
  participant DB as push_subscriptions

  User->>UI: 通知スイッチを ON
  UI->>Push: enable()
  Push->>Push: 対応判定（serviceWorker / PushManager / Notification）
  alt 非対応
    Push-->>UI: E-PUSH-002
  else 対応
    Push->>User: 通知許可の確認（ブラウザ標準ダイアログ）
    alt 拒否
      Push-->>UI: E-PUSH-001
    else 許可
      Push->>SW: ready
      SW->>Browser: pushManager.subscribe(VAPID 公開鍵)
      Browser-->>Push: PushSubscription
      Push->>DB: 同じ endpoint の行があれば DELETE してから INSERT（UPDATE 権限を付与しないため）
      DB-->>Push: 成功
      Push-->>UI: 有効
    end
  end

  User->>UI: 通知スイッチを OFF
  UI->>Push: disable()
  Push->>DB: DELETE WHERE endpoint = 現在の endpoint
  Push->>Browser: subscription.unsubscribe()
  Push-->>UI: 無効
```

---

## 2. クラス設計

フロントエンドは関数ベースのモジュールで構成する（React の慣習に合わせ、状態を持たない純粋関数と薄いリポジトリに分ける）。Edge Function も関数単位で分ける。以下の図は主要なモジュールの公開インターフェースを示す。

### 2-1. クラス図（主要モジュール）

```mermaid
classDiagram
  class TaskRepository {
    <<module: features/tasks/taskRepository.ts>>
    +listActive(): Promise~Task[]~
    +listDeleted(): Promise~Task[]~
    +listAllActive(): Promise~Task[]~
    +insert(input: NewTask): Promise~Task~
    +insertMany(inputs: NewTask[]): Promise~void~
    +update(id: string, input: TaskPatch): Promise~Task~
    +setCompleted(id: string, completed: boolean): Promise~Task~
    +softDelete(id: string): Promise~void~
    +restore(id: string): Promise~void~
  }

  class TaskValidator {
    <<module: features/tasks/taskValidator.ts>>
    +validateNewTask(input: TaskFormInput): ValidationResult
    +validateTaskPatch(input: TaskFormInput): ValidationResult
    +toDueAtIso(dateOrDateTime: string): string
  }

  class TaskSorter {
    <<module: features/tasks/taskView.ts>>
    +sortTasks(tasks: Task[]): Task[]
    +isOverdue(task: Task, now: Date): boolean
    +filterVisible(tasks: Task[], showCompleted: boolean): Task[]
  }

  class AuthService {
    <<module: features/auth/authService.ts>>
    +signUp(email: string, password: string): Promise~Session~
    +signIn(email: string, password: string): Promise~Session~
    +signOut(): Promise~void~
    +getSession(): Promise~Session~
  }

  class PushService {
    <<module: features/push/pushService.ts>>
    +isSupported(): boolean
    +enable(): Promise~void~
    +disable(): Promise~void~
    +isEnabled(): Promise~boolean~
  }

  class TransferService {
    <<module: features/transfer/transferService.ts>>
    +buildExportFile(tasks: Task[], now: Date): ExportFile
    +parseImportFile(text: string): ImportParseResult
  }

  class Task {
    <<type>>
    +id: string
    +title: string
    +due_at: string | null
    +completed_at: string | null
    +deleted_at: string | null
    +created_at: string
    +updated_at: string
  }

  class AppError {
    <<class: lib/errors.ts>>
    +code: string
    +message: string
    +cause: unknown
  }

  TaskRepository ..> Task : returns
  TaskRepository ..> AppError : throws
  TaskValidator ..> TaskRepository : input for
  TaskSorter ..> Task : sorts
  TransferService ..> TaskRepository : uses
  PushService ..> AuthService : uses session
```

### 2-2. クラス（モジュール）一覧

| モジュール | 配置 | 責務 | 主な依存 |
| --- | --- | --- | --- |
| supabaseClient | `frontend/src/lib/supabase.ts` | Supabase クライアントの単一インスタンス生成 | — |
| AppError | `frontend/src/lib/errors.ts` | 利用者に表示するコード付きエラー | — |
| messages | `frontend/src/lib/messages.ts` | メッセージコードと表示文言の対応 | — |
| authService | `frontend/src/features/auth/authService.ts` | 登録・ログイン・ログアウト・セッション取得 | supabaseClient |
| taskRepository | `frontend/src/features/tasks/taskRepository.ts` | tasks テーブルへの REST 操作（画面から直接 Supabase を呼ばない） | supabaseClient |
| taskValidator | `frontend/src/features/tasks/taskValidator.ts` | タスク入力の検証、期限の UTC 変換 | — |
| taskView | `frontend/src/features/tasks/taskView.ts` | 並び替え、期限超過判定、表示フィルタ | — |
| pushService | `frontend/src/features/push/pushService.ts` | Push 購読の登録・解除、対応判定 | supabaseClient, authService |
| transferService | `frontend/src/features/transfer/transferService.ts` | エクスポートファイルの生成、インポートファイルの検証 | taskRepository |
| notify-due-tasks | `supabase/functions/notify-due-tasks/index.ts` | 通知バッチのエントリポイント（秘密鍵検証、処理の統括） | dueTaskSelector, pushSender |
| dueTaskSelector | `supabase/functions/notify-due-tasks/dueTaskSelector.ts` | 通知対象タスクと購読の取得 | service role クライアント |
| pushSender | `supabase/functions/notify-due-tasks/pushSender.ts` | Web Push 応答の分類（sent / expired / failed）。送信本体と無効購読の削除は F-07 で実装 | web-push（F-07） |
| requestAuth | `supabase/functions/notify-due-tasks/requestAuth.ts` | 共有秘密鍵の照合（定数時間比較。未設定は必ず不一致） | — |
| notifyLock | `supabase/functions/notify-due-tasks/notifyLock.ts` | notify_job_lock のリースの取得と解放（finally で必ず解放） | LockStore（DB の操作は注入） |
| logger | `supabase/functions/_shared/logger.ts` ・ `frontend/src/lib/logger.ts` | ログ出力（後述 3-3） | — |

### 2-3. 共通化の方針

- 日付の変換・表示（UTC ↔ 日本時間）は `frontend/src/lib/datetime.ts` に集約し、画面ごとに実装しない。
- Edge Function と フロントエンドで同じ検証ルール（タイトル長）を使うため、定数は `supabase/functions/_shared/constants.ts` にも同値を定義し、両者の値を一致させるテストを置く。

---

## 3. 実装方針

命名・インデント・フォーマットは ESLint / Prettier に委ねる。以下はツールで検出しにくい判断基準。

### 3-1. プロジェクト構成

```
todo-app/
├── frontend/
│   ├── public/
│   │   ├── sw.js                 # Push 受信・通知クリック処理（手書き。プラグインは使わない）
│   │   ├── manifest.webmanifest  # Web App Manifest
│   │   └── icon.svg              # 仮のアイコン
│   └── src/
│       ├── app/                  # ルーティング・認証ガード
│       ├── pages/                # SCR-01〜SCR-05 の画面
│       ├── features/
│       │   ├── auth/
│       │   ├── tasks/
│       │   ├── push/
│       │   └── transfer/
│       ├── lib/                  # supabase.ts / errors.ts / messages.ts / constants.ts / datetime.ts / logger.ts / serviceWorker.ts
│       └── test/                 # Vitest の共通ヘルパ
├── supabase/
│   ├── migrations/               # スキーマ・RLS・トリガー・pg_cron（連番 SQL）
│   ├── functions/
│   │   ├── _shared/             # 共通定数・ロガー
│   │   └── notify-due-tasks/
│   └── config.toml
├── e2e/                          # Playwright（結合・総合テスト）
├── docs/
└── .github/workflows/            # CI
```

**レイヤー分割の方針**

- `pages`: 表示と操作の受付のみ。Supabase を直接呼ばず、必ず `features/*` の公開関数を経由する。
- `features/*/service` や `Repository`: 外部（Supabase）との通信を担う。画面の状態は持たない。
- `taskValidator` / `taskView`: 純粋関数のみ。副作用を持たせない（単体テストの対象を明確にするため）。

### 3-2. エラー処理方針

**フロントエンド**

- 外部呼び出しの失敗は `AppError`（コード付き）に変換してから画面へ渡す。素の `Error` を画面に流さない。
- 画面に表示するのは `messages.ts` のコードに対応する文言のみ。スタックトレースや Supabase の生のエラー文言は表示しない。
- 通信失敗時は入力内容を消さない。ユーザーが再送できること。

**Edge Function**

- 秘密鍵の不一致: 401 を返し、処理を行わない。
- DB 接続失敗・想定外の例外: 500 を返し、ERROR ログを出す。次回の定期実行で再試行されるため、部分的に処理済みのタスクは `notified_at` で重複を防ぐ。
- 個別の購読の送信失敗: 他の購読・他のタスクの処理を止めない（例外を個別に捕捉して続行）。
- 404 / 410 の購読は即時削除。それ以外の失敗は WARN とし、次回再試行。

**禁止事項（エラー処理）**

- `catch` して何もしない（空の catch）を書かない。意図的に無視する場合は理由コメントを付け、ログを出す。
- エラーメッセージに利用者のタスク名・メールアドレス・購読 endpoint を含めない。

### 3-3. ログ設計

**リクエストトレーシング**

- Edge Function は受信時に `requestId`（UUID v4）を採番し、以降の全ログに付与する。
- Supabase の応答ヘッダ `x-request-id` が取得できる場合は、それを併記する。
- フロントエンドは、Supabase 呼び出し時に `x-client-request-id`（UUID）を付与し、問題調査時にブラウザのログと突き合わせられるようにする。

**ログレベルの運用定義（本システム）**

| レベル | 本システムでの例 | 運用 |
| --- | --- | --- |
| DEBUG | 通知対象の件数内訳、購読の詳細（endpoint は出さない） | ローカルのみ。本番では出力しない |
| INFO | 通知バッチの開始・終了、対象件数、送信成功件数、ログイン成功（件数のみ・ユーザーIDは出さない） | 記録のみ。アラート不要 |
| WARN | 1端末への送信失敗、購読の無効化、通知の再試行発生 | 翌日までに Supabase のログで確認 |
| ERROR | 通知バッチの DB 接続失敗、秘密鍵不一致の繰り返し、想定外の例外 | 発生から1営業日以内に確認。連続発生時は原因調査 |
| CRITICAL | 本番で通知バッチが3回連続で失敗（例: 関数が起動しない） | 即時に対応（設定・秘密鍵・Supabase 状態の確認） |

> 個人利用のため、外部のアラート通知基盤は設けない。CRITICAL 相当は、利用者が通知を受け取れないことで気づく前提とし、基本設計 7 の運用確認で補う。

**ログに含める項目**

- `ts`（ISO 8601、UTC）、`level`、`requestId`、`component`（モジュール名）、`msg`
- エラー時は `code`（messages のコード）と `stack`

**出力形式**

- Edge Function: JSON 1行（`{"ts":...,"level":...}`）で `console` に出力する。
- フロントエンド: 開発時のみ `console` に出力する。本番では出力しない（利用者の情報を外部へ送らない）。

**ログに出力してはいけないもの**

- タスク名・期限の具体値、メールアドレス、パスワード、Push の endpoint・p256dh・auth、秘密鍵・VAPID 秘密鍵。

### 3-4. コーディング上の禁止事項（ツールで検出しにくいもの）

- フロントエンドに `service_role` キーや VAPID 秘密鍵を含めない（ビルド成果物に入る値は `VITE_` 接頭辞の公開値のみ）。
- `pages` から Supabase クライアントを直接 import しない。
- タスクの削除を物理削除（DELETE）で行わない。論理削除（`deleted_at`）のみ。物理削除は BAT-02 のみ。
- 日時を文字列で比較しない。必ず `Date` または DB の `timestamptz` で扱う。
- SQL を文字列連結で組み立てない（RLS と Supabase クライアントのパラメータ化を使う）。
- `any` 型を使わない。外部から受け取った JSON（インポートファイル）は必ず検証してから型付けする。
- 時刻の表示・入力の変換は `lib/datetime.ts` 経由に限る。
- `localStorage` にタスク内容を保存しない（Supabase のセッション管理に任せる）。

---

## 4. ストレージ物理設計

基本設計 6-3 のスキーマを実装レベルに具体化する。マイグレーションは `supabase/migrations/` に SQL で管理する。

### 4-1. DDL（抜粋・実装の正本は migrations）

```sql
-- 0001_init.sql
CREATE TABLE public.tasks (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL DEFAULT auth.uid()
                            REFERENCES auth.users(id) ON DELETE CASCADE,
  title         varchar(200) NOT NULL,
  due_at        timestamptz,
  completed_at  timestamptz,
  deleted_at    timestamptz,
  notified_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tasks_title_len CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT tasks_completed_after_created CHECK (completed_at IS NULL OR completed_at >= created_at)
);

CREATE TABLE public.push_subscriptions (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL DEFAULT auth.uid()
                          REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint    text        NOT NULL UNIQUE,
  p256dh      text        NOT NULL,
  auth        text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_endpoint_https CHECK (endpoint LIKE 'https://%')
);
```

### 4-2. インデックス

| テーブル | インデックス名 | 定義 | 用途 |
| --- | --- | --- | --- |
| tasks | `idx_tasks_user_list` | `(user_id, deleted_at, completed_at, due_at NULLS LAST)` | 一覧取得（SCR-02）の絞り込みとソート |
| tasks | `idx_tasks_trash` | `(user_id, deleted_at) WHERE deleted_at IS NOT NULL` | ゴミ箱（SCR-05） |
| tasks | `idx_tasks_due_pending` | `(due_at) WHERE completed_at IS NULL AND deleted_at IS NULL AND notified_at IS NULL` | 通知対象の抽出（BAT-01） |
| tasks | `idx_tasks_purge` | `(deleted_at) WHERE deleted_at IS NOT NULL` | 完全削除（BAT-02） |
| push_subscriptions | `idx_push_user` | `(user_id)` | 送信先の取得 |

- `push_subscriptions.endpoint` の UNIQUE 制約により、同一端末の二重登録を防ぐ。
- 一覧 API の検索条件は「自分の未削除タスク」のみのため、パーティショニングは行わない（想定件数は数百件）。
- 削除済みタスクの保持は30日（BAT-02 で物理削除）。アーカイブ用テーブルは作らない。

### 4-3. トリガー・関数

```sql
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
```

- 利用者が `notified_at` を直接更新する経路はない（REST の列許可で制限、4-4 参照）。
- トリガーの順序: `reset_notified_at` は同一 BEFORE トリガーで OLD/NEW を比較するため、`updated_at` のトリガーと独立に動く。

### 4-4. RLS と列権限

```sql
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY tasks_owner_select ON public.tasks FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY tasks_owner_insert ON public.tasks FOR INSERT
  WITH CHECK (user_id = auth.uid());
CREATE POLICY tasks_owner_update ON public.tasks FOR UPDATE
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
-- DELETE ポリシーは作らない（利用者による物理削除を禁止）

CREATE POLICY push_owner_select ON public.push_subscriptions FOR SELECT
  USING (user_id = auth.uid());
CREATE POLICY push_owner_insert ON public.push_subscriptions FOR INSERT
  WITH CHECK (user_id = auth.uid());
CREATE POLICY push_owner_delete ON public.push_subscriptions FOR DELETE
  USING (user_id = auth.uid());

-- 利用者（authenticated）に列単位で許可する更新列
-- Supabase は public の表に既定で広い権限を付与するため、いったん全て外してから必要な分だけ与える
REVOKE ALL ON public.tasks, public.push_subscriptions FROM anon, authenticated;

-- tasks: 参照・追加。更新は列を限定。削除は与えない（物理削除は BAT-02 のみ）
GRANT SELECT, INSERT ON public.tasks TO authenticated;
GRANT UPDATE (title, due_at, completed_at, deleted_at) ON public.tasks TO authenticated;

-- push_subscriptions: 参照・登録・解除。更新は与えない
GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;
```

- `notified_at` と `created_at` は利用者から更新できない（列権限で制限）。
- TRUNCATE・REFERENCES・TRIGGER は利用者に付与しない（Supabase の既定権限から外す）。
- `notify_job_lock` は anon・authenticated に一切権限を与えない（0002 で REVOKE ALL）。
- `user_id` は INSERT 時に `auth.uid()` が既定値となり、`WITH CHECK` で他人の ID を拒否する。
- 物理削除（BAT-02）と通知更新（BAT-01）は service role で実行する（RLS 対象外）。

### 4-5. 定期ジョブ（pg_cron / pg_net）

```sql
-- 通知の秘密鍵は Supabase Vault に保存する（SQL 文に直接書かない）
SELECT cron.schedule(
  'notify-due-tasks',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url     := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'notify_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-notify-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'notify_secret')
    ),
    body    := '{}'::jsonb
  );
  $$
);

SELECT cron.schedule(
  'purge-deleted-tasks',
  '0 3 * * *',
  $$ DELETE FROM public.tasks WHERE deleted_at < now() - interval '30 days' $$
);
```

- `purge-deleted-tasks` は cron 実行ユーザー（postgres 権限）で動くため RLS を受けない。
- Edge Function の URL は環境ごとに異なるため、マイグレーションには書かず、Vault に秘密値 `notify_function_url` として登録して参照する（登録手順は下記 S-1）。
- 同じ Vault 参照方式で `notify_secret` も読む。両方の登録は環境ごとに1回だけ行う。

**セットアップ手順（環境ごとに1回・SQL Editor で実行）**

| 手順 | 内容 |
| --- | --- |
| S-0 | 拡張の確認: `select name from pg_available_extensions where name in ('pg_cron','pg_net','supabase_vault');` が3件返ること。0件の拡張があれば設計を見直す |
| S-1 | `select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/notify-due-tasks', 'notify_function_url');` |
| S-2 | `select vault.create_secret('<ランダム32文字以上>', 'notify_secret');`（Edge Function の環境変数 `NOTIFY_SHARED_SECRET` と同値） |
| S-3 | 上記 4-5 の `cron.schedule` 2件を実行し、`select * from cron.job;` で登録を確認 |

**多重実行の防止（通知バッチのリース方式）**

5分ごとの実行が重なると、同じタスクを二重送信するおそれがある。Advisory Lock は接続プール下で保持が不安定なため採用せず、ロック用テーブルのリース（有効期限付きロック）で制御する。

```sql
-- 0002_notify_lock.sql
CREATE TABLE public.notify_job_lock (
  id           int         PRIMARY KEY CHECK (id = 1),
  locked_until timestamptz NOT NULL DEFAULT 'epoch'
);
INSERT INTO public.notify_job_lock (id) VALUES (1);
ALTER TABLE public.notify_job_lock ENABLE ROW LEVEL SECURITY;  -- ポリシーを作らない（service role のみ参照可）
REVOKE ALL ON public.notify_job_lock FROM anon, authenticated;

-- 取得（Edge Function・service role）: 0 行なら他の実行が保持中としてスキップ
UPDATE public.notify_job_lock
   SET locked_until = now() + interval '4 minutes'
 WHERE id = 1 AND locked_until < now()
RETURNING id;

-- 解放（finally で必ず実行）
UPDATE public.notify_job_lock SET locked_until = 'epoch' WHERE id = 1;
```

- リースは 4 分とし、5 分の実行間隔より短くする。実行が異常終了してもリースは 4 分後に自然に失効する。
- 処理が 4 分を超えた場合はリースが失効し、次の実行が並行して走る可能性がある。その場合も `notified_at` による判定で、通知済みタスクの二重送信は防がれる（同時に処理中のタスクのみ重複し得る）。通常の件数（数百件以内）では 4 分を超えない想定。
- スキップ時は INFO ログ（`skipped: lock_held`）を出し、HTTP は 200 を返す。

---

## 5. 各種一覧

### 5-1. パラメータ一覧

| 名称 | 設定場所 | 値（例・既定） | 説明 |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | フロント（ビルド時） | `https://<project-ref>.supabase.co` | Supabase のURL（公開値） |
| `VITE_SUPABASE_ANON_KEY` | フロント（ビルド時） | — | 匿名キー（公開値。RLS で保護） |
| `VITE_VAPID_PUBLIC_KEY` | フロント（ビルド時） | — | Push 購読用の VAPID 公開鍵（公開値） |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function（Supabase 自動注入） | — | 管理権限。フロントに含めない |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Edge Function の環境変数 | — | Web Push 署名用。秘密鍵はリポジトリに含めない |
| `VAPID_SUBJECT` | Edge Function の環境変数 | `mailto:` で始まる連絡先 | Push サービスへの連絡先（利用者のメールは使わず、プロジェクト用の値を設定） |
| `NOTIFY_SHARED_SECRET` | Edge Function の環境変数 ・ Vault（`notify_secret`） | ランダム 32 文字以上 | pg_cron からの呼び出しの認証 |
| `NOTIFY_WINDOW_MINUTES` | Edge Function の環境変数 | `60` | 期限の何分前に通知するか（F-08） |
| `NOTIFY_BATCH_LIMIT` | Edge Function の環境変数 | `500` | 1回の実行で処理する最大タスク数 |
| `PUSH_TTL_SECONDS` | Edge Function の環境変数 | `3600` | Push の有効期間（端末がオフラインでも1時間以内に届かなければ破棄） |
| `PURGE_RETENTION_DAYS` | マイグレーション内の定数 | `30` | 論理削除からの保持日数（F-06） |
| `TITLE_MAX_LENGTH` | `_shared/constants.ts` と `lib/constants.ts` | `200` | タスク名の最大文字数（両者は一致させる） |

### 5-2. コード一覧

| コード区分 | 値 | 意味 |
| --- | --- | --- |
| タスクの状態 | 未完了 | `completed_at IS NULL AND deleted_at IS NULL` |
| タスクの状態 | 完了 | `completed_at IS NOT NULL AND deleted_at IS NULL` |
| タスクの状態 | ゴミ箱 | `deleted_at IS NOT NULL`（30日以内） |
| 期限の状態 | 期限なし | `due_at IS NULL`（一覧の末尾に表示） |
| 期限の状態 | 期限超過 | `due_at < now AND completed_at IS NULL AND deleted_at IS NULL` |
| 購読の状態 | 有効 | `push_subscriptions` に存在 |
| 購読の状態 | 無効 | Push 送信で 404 / 410。削除対象 |
| エクスポート形式 | format_version = 1 | 基本設計 FILE-01 の構造 |

### 5-3. メッセージ一覧

| コード | 種別 | 表示文言 | 発生箇所 |
| --- | --- | --- | --- |
| E-AUTH-001 | エラー | メールアドレスまたはパスワードが正しくありません。 | SCR-01 ログイン |
| E-AUTH-002 | エラー | このメールアドレスは既に登録されています。 | SCR-01 新規登録 |
| E-AUTH-003 | エラー | メールアドレスの形式が正しくありません。 | SCR-01 入力チェック |
| E-AUTH-004 | エラー | パスワードは8文字以上で入力してください。 | SCR-01 入力チェック |
| E-TASK-001 | エラー | タスク名を入力してください。 | SCR-02 / SCR-03 |
| E-TASK-002 | エラー | タスク名は200文字以内で入力してください。 | SCR-02 / SCR-03 |
| E-TASK-003 | エラー | 期限の日時が正しくありません。 | SCR-02 / SCR-03 |
| E-TASK-004 | 確認 | このタスクをゴミ箱に移動しますか？（30日後に完全に削除されます） | SCR-03 削除 |
| E-IMP-001 | エラー | 読み込めないファイルです。エクスポートしたJSONファイルを選んでください。 | SCR-04 インポート |
| E-IMP-002 | 警告 | 一部のタスクを読み込めませんでした（{件数}件）。 | SCR-04 インポート |
| E-PUSH-001 | エラー | 通知が許可されていません。ブラウザの設定で許可してください。 | SCR-04 通知 |
| E-PUSH-002 | エラー | このブラウザでは通知を利用できません。スマホでは、ホーム画面に追加してから開いてください。 | SCR-04 通知 |
| E-NET-001 | エラー | 通信に失敗しました。接続を確認して、もう一度お試しください。 | 全画面（通信失敗） |
| E-SYS-001 | エラー | 予期しないエラーが発生しました。時間をおいて再度お試しください。 | 全画面（想定外） |
| I-TASK-001 | 通知 | 期限が近いタスクがあります: {タスク名}（期限 {HH:mm}） | Push 通知の本文 |

- 文言は `frontend/src/lib/messages.ts` に定義し、画面にベタ書きしない。
- Push 通知の本文は Edge Function で組み立てる。タスク名は含めるが、ログには出力しない（3-3 参照）。

### 5-4. 日時の扱い

- 保存は常に UTC（`timestamptz`）。表示は日本時間（Asia/Tokyo）固定。
- 期限が日付のみ入力された場合は、その日の 23:59:59 JST を `due_at` とする（期限当日は超過扱いにしない）。
- 並び替え: `due_at` の昇順、NULL は末尾。同じ期限は `created_at` の昇順。
- 完了済みの表示（O-01）は既定で非表示。切替は画面の状態として保持し、再読み込み時は既定に戻る（localStorage には保存しない）。

---

## 6. 外部インターフェース設計

### 6-1. Supabase（Auth / REST）

| 項目 | 内容 |
| --- | --- |
| 接続先 | `VITE_SUPABASE_URL`（フロント）。Edge Function は同一プロジェクトの DB に直接接続 |
| プロトコル | HTTPS。REST（PostgREST）と Auth は supabase-js 経由 |
| データ形式 | JSON |
| 認証 | 利用者: JWT（Bearer）。匿名キーはクライアントに含めてよい（RLS で保護） |
| 再試行 | 通信エラーは利用者の再操作に委ねる（自動再試行はしない。二重登録を避けるため） |
| タイムアウト | supabase-js の既定値に従う。画面では送信中の表示を出し、二重送信を防ぐ |
| エラー変換 | `PostgrestError` / `AuthError` を `AppError` に変換（コードは 5-3 に対応） |

**利用するセッション管理**

- supabase-js の既定（localStorage にセッションを保存）を使う。タスク内容は保存しない。
- トークン期限切れ時は supabase-js が自動更新する。更新失敗時は SCR-01 へ戻す。

### 6-2. Web Push

| 項目 | 内容 |
| --- | --- |
| 購読 | ブラウザの `PushManager.subscribe`（`applicationServerKey` に VAPID 公開鍵） |
| 送信 | Edge Function から `web-push` ライブラリで暗号化して送信（VAPID 署名） |
| ペイロード | JSON（`title`, `body`, `taskId`）。タスク名は本文にのみ含める |
| TTL | 3600 秒。期限後に届いても意味がないため、期限切れ通知は作らない |
| 応答の扱い | 201 / 202: 成功、404 / 410: 購読無効（削除）、429 / 5xx: 失敗（次回再試行） |
| 通知クリック | `sw.js` の `notificationclick` で `/tasks/{taskId}` を開く（SCR-03） |
| iOS | iOS 16.4 以上で、ホーム画面に追加した PWA からのみ購読できる（基本設計 1-6）。非対応時は E-PUSH-002 を表示 |

### 6-3. pg_net（定期ジョブからの HTTP 呼び出し）

| 項目 | 内容 |
| --- | --- |
| 呼び出し元 | pg_cron（5分ごと） |
| 呼び出し先 | `POST /functions/v1/notify-due-tasks` |
| 認証 | ヘッダ `x-notify-secret`（Vault の値と Edge Function の環境変数を照合） |
| 応答 | 200（NotifyResult）、401（秘密鍵不一致）、500（想定外） |
| 失敗時 | pg_net の失敗は次の5分後の実行で再試行される。通知済みの判定は `notified_at` で行う |

---

## 7. テスト観点への引き継ぎ（参考）

テストの仕様書は別途 `testspec-writer` で作成する。詳細設計の観点として、次をテスト対象に含める。

- 単体（Vitest）: `taskValidator`、`taskView`（並び替え・期限超過）、`transferService`（インポート検証・不正行）、`pushSender` の応答分岐（201 / 404 / 410 / 500）、`dueTaskSelector` の抽出条件
- 単体テストの配置（v1.2 で追記）: フロントエンドは `frontend/src/**/*.test.ts(x)`、Edge Function は `supabase/functions/**/*.test.ts`。いずれも Vitest で実行する。実装済みの仕様書は `docs/tests/unit/` にある（datetime、messages-errors、request-auth、notify-lock、push-sender、constants）。
- マイグレーションの検証（v1.2 で追記）: `supabase/verify/verify-migrations.mjs` が PGlite で 0001〜0003 を適用し、RLS・列権限・トリガー・リースを確認する。CI の database ジョブで実行する。
- 結合（Playwright + Supabase ローカル環境）: RLS（他人のタスクが見えないこと）、通知済み判定の二重送信防止、期限変更時の再通知、論理削除と復元
- 総合（Playwright）: 登録→追加→完了→削除→復元、スマホ幅での表示、エクスポート→インポートの往復

---

## 8. 未確定・要確認事項

### 8-1. 解消結果

| # | 項目 | 判断 | 状態 |
| --- | --- | --- | --- |
| 1 | Vault × pg_cron の動作 | Vault は全プロジェクトで利用可能（Supabase 公式 changelog 2023-05 で告知）。pg_cron は無料枠で利用可能との情報あり。pg_net は公式情報で未確認のため、S-0 で環境ごとに確認する。 | 設計で解消。環境で S-0 を確認 |
| 2 | Edge Function URL の登録 | URL を Vault（`notify_function_url`）に格納し、cron 定義から参照する。マイグレーションに環境依存値を入れない。手順は 4-5 の S-0〜S-3。 | 解消 |
| 3 | iOS PWA の通知権限取得 | OS 依存のため設計だけでは確定できない。既存設計（E-PUSH-002 による案内）を維持し、実機で受け入れ確認する（8-2）。 | 実機確認待ち |
| 4 | 通知の二重送信 | Advisory Lock は接続プール下で不安定なため採用せず、`notify_job_lock` のリース方式（4-5）で多重実行を防ぐ。 | 解消 |
| 5 | 期限の1時間前〜期限の間に一度も送信できなかったタスクの扱い | 基本設計 8 章の未確定事項。BAT-01 の抽出条件（残り1時間以内）により通知されない。許容するかは未決定。 | 未決（基本設計 8 章） |
| 6 | 新規登録時のメール確認の要否 | 基本設計 8 章の未確定事項。要する場合は 1-1 の成功時遷移と SCR-01 に確認案内を追加する。 | 未決（基本設計 8 章） |

**運用上の追加確認（無料プラン）**: 無料プランは一定期間アクセスがないと停止する場合がある。停止すると pg_cron による通知が止まるため、停止条件を公式で確認し、`cron.job_run_details` の失敗・未実行を定期的に確認する運用を基本設計 7 に追記すること。

### 8-2. 実機受け入れ確認（iOS）

1. iOS 16.4 以降の iPhone の Safari で本アプリを開き、ホーム画面に追加して、ホーム画面から起動する。
2. 設定画面で通知スイッチを ON にし、通知許可ダイアログが表示されて許可できること。
3. 期限が5分後のテスト用タスクを作成し、ロック画面に通知が届くこと。
4. Safari のブラウザタブ（ホーム画面追加前）から開いた場合、通知スイッチ操作で E-PUSH-002 が表示されること。

確認結果（合否・機種・iOS バージョン）は本書ではなく実施記録に残す。
