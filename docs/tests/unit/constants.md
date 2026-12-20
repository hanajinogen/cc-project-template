# 単体テスト仕様書: constants（フロントエンドと Edge Function の定数の一致）

- 対象: `frontend/src/lib/constants.ts`、`supabase/functions/_shared/constants.ts`
- 対応する設計: 詳細設計 2-3（共通化の方針）、詳細設計 5-1（パラメータ一覧）
- 実行手段: vitest
- 補足: 両者の値が食い違うと、画面では通るのに Edge Function で弾かれる、といった不整合が起きるため、一致を自動で確認する。

## UT-CN-001 タイトルの最大長がフロントエンドと Edge Function で一致する

- **ID**: UT-CN-001
- **観点**: 正常系（整合性）
- **実行手段**: vitest
- **理由**: -

### 入力
- `TITLE_MAX_LENGTH`（frontend）
- `TITLE_MAX_LENGTH`（_shared）

### 期待結果
- 両者が等しい

## UT-CN-002 タイトルの最大長は 200 である

- **ID**: UT-CN-002
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `TITLE_MAX_LENGTH`

### 期待結果
- `200` である（詳細設計 5-1 / 5-3 の E-TASK-002 と一致）

## UT-CN-003 パスワードの最小文字数は 8 である

- **ID**: UT-CN-003
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `PASSWORD_MIN_LENGTH`

### 期待結果
- `8` である（詳細設計 5-3 の E-AUTH-004 と一致）

## UT-CN-004 通知バッチの既定値が詳細設計 5-1 と一致する

- **ID**: UT-CN-004
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `NOTIFY_WINDOW_MINUTES_DEFAULT`、`NOTIFY_BATCH_LIMIT_DEFAULT`、`PUSH_TTL_SECONDS_DEFAULT`

### 期待結果
- それぞれ `60`、`500`、`3600`
