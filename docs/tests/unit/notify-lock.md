# 単体テスト仕様書: notifyLock（通知バッチのリース）

- 対象: `supabase/functions/notify-due-tasks/notifyLock.ts`
- 対応する設計: 詳細設計 4-5（多重実行の防止）、基本設計 4-2（BAT-01 の冪等性）
- 実行手段: vitest
- 方針: DB は `LockStore` のテストダブル（fake）に差し替える。

## UT-NL-001 リースを取得できたら処理を実行し、終了時に解放する

- **ID**: UT-NL-001
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- store: acquire が `true` を返す fake
- task: `'done'` を返す関数

### 期待結果
- 戻り値が `{ skipped: false, value: 'done' }`
- release が 1 回呼ばれる

## UT-NL-002 リースを取得できなければ処理を実行せず、解放もしない

- **ID**: UT-NL-002
- **観点**: 正常系（スキップ）
- **実行手段**: vitest
- **理由**: -

### 入力
- store: acquire が `false` を返す fake
- task: 呼ばれたら失敗とするスパイ

### 期待結果
- 戻り値が `{ skipped: true }`
- task が呼ばれない
- release が呼ばれない

## UT-NL-003 処理が例外を投げても解放され、例外は呼び出し元へ伝わる

- **ID**: UT-NL-003
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- store: acquire が `true`、release はスパイ
- task: `Error('boom')` で reject する関数

### 期待結果
- `withNotifyLock` が `'boom'` の Error で reject する
- release が 1 回呼ばれる

## UT-NL-004 解放に失敗しても例外は外へ出ず、通知先に報告される

- **ID**: UT-NL-004
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- store: acquire が `true`、release が reject する fake
- task: `'done'` を返す関数
- onReleaseError: スパイ

### 期待結果
- 戻り値が `{ skipped: false, value: 'done' }`
- onReleaseError が 1 回、解放の Error を引数に呼ばれる

## UT-NL-005 リースの失効時刻は現在時刻から 4 分後になる

- **ID**: UT-NL-005
- **観点**: 境界値
- **実行手段**: vitest
- **理由**: -

### 入力
- now: `new Date('2026-12-21T00:00:00.000Z')`
- store: acquire の引数を記録する fake

### 期待結果
- acquire の第 1 引数が `'2026-12-21T00:00:00.000Z'`
- acquire の第 2 引数が `'2026-12-21T00:04:00.000Z'`（5 分間隔より短いこと）

## UT-NL-006 リースの長さは 5 分の実行間隔より短い

- **ID**: UT-NL-006
- **観点**: 境界値（設定の整合）
- **実行手段**: vitest
- **理由**: -

### 入力
- `LOCK_LEASE_MS`

### 期待結果
- `LOCK_LEASE_MS` が `300000`（5 分）より小さい
