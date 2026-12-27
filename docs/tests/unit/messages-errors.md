# 単体テスト仕様書: messages / errors（メッセージ一覧・AppError）

- 対象: `frontend/src/lib/messages.ts`、`frontend/src/lib/errors.ts`
- 対応する設計: 詳細設計 5-3（メッセージ一覧）、詳細設計 3-2（エラー処理方針）
- 実行手段: vitest

## UT-ME-001 詳細設計 5-3 の全コードが定義されている

- **ID**: UT-ME-001
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 概要
詳細設計 5-3 に載っている 15 件のコードが、`messages` に過不足なく定義されていることを確認する。

### 入力
- `Object.keys(messages)`

### 期待結果
- 次の 15 件と完全一致する: E-AUTH-001〜004、E-TASK-001〜004、E-IMP-001〜002、E-PUSH-001〜002、E-NET-001、E-SYS-001、I-TASK-001

## UT-ME-002 プレースホルダに値を入れて文言を作る

- **ID**: UT-ME-002
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `formatMessage('E-IMP-002', { count: 3 })`

### 期待結果
- `'一部のタスクを読み込めませんでした（3件）。'` を返す

## UT-ME-003 値が指定されないプレースホルダはそのまま残る

- **ID**: UT-ME-003
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `formatMessage('E-IMP-002')`

### 期待結果
- 返り値に `'{count}'` が含まれる（黙って空文字にならないこと）

## UT-ME-004 AppError はコードと表示文言を持つ

- **ID**: UT-ME-004
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `new AppError('E-TASK-001')`

### 期待結果
- `code` が `'E-TASK-001'`
- `message` が `messages['E-TASK-001']` と一致する
- `name` が `'AppError'`

## UT-ME-005 AppError は元のエラーを cause に保持し、表示文言には含めない

- **ID**: UT-ME-005
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `const original = new Error('secret detail'); new AppError('E-SYS-001', { cause: original })`

### 期待結果
- `cause` が `original` と同一である
- `message` に `'secret detail'` が含まれない（利用者に生のエラー文言を見せない）

## UT-ME-006 isAppError は AppError のみ true を返す

- **ID**: UT-ME-006
- **観点**: 正常系・異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `isAppError(new AppError('E-NET-001'))`
- `isAppError(new Error('x'))`
- `isAppError('E-NET-001')`

### 期待結果
- 順に `true`、`false`、`false`
