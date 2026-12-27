# 単体テスト仕様書: requestAuth（通知バッチの呼び出し認証）

- 対象: `supabase/functions/notify-due-tasks/requestAuth.ts`
- 対応する設計: 詳細設計 3-2（Edge Function のエラー処理）、基本設計 6-3（pg_net の認証）
- 実行手段: vitest

## UT-RA-001 秘密鍵が一致すれば認証される

- **ID**: UT-RA-001
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `'secret-0123456789abcdef0123456789'`
- expected: `'secret-0123456789abcdef0123456789'`

### 期待結果
- `true` を返す

## UT-RA-002 秘密鍵が一致しなければ認証されない

- **ID**: UT-RA-002
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `'wrong-secret-0123456789abcdef0123'`
- expected: `'secret-0123456789abcdef0123456789'`

### 期待結果
- `false` を返す

## UT-RA-003 ヘッダがなければ認証されない

- **ID**: UT-RA-003
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `null`
- expected: `'secret'`

### 期待結果
- `false` を返す

## UT-RA-004 期待値が未設定、または空なら必ず不一致になる

- **ID**: UT-RA-004
- **観点**: 異常系（設定漏れ対策）
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `''`、expected: `undefined`
- provided: `''`、expected: `''`

### 期待結果
- 両方とも `false` を返す（空の値同士でも通過しないこと）

## UT-RA-005 長さが違う場合は不一致になる

- **ID**: UT-RA-005
- **観点**: 境界値
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `'secret'`、expected: `'secret-extra'`
- provided: `'secret-extra'`、expected: `'secret'`

### 期待結果
- 両方とも `false` を返す

## UT-RA-006 マルチバイト文字を含む値も正しく比較する

- **ID**: UT-RA-006
- **観点**: 境界値
- **実行手段**: vitest
- **理由**: -

### 入力
- provided: `'秘密鍵-あいう'`、expected: `'秘密鍵-あいう'`
- provided: `'秘密鍵-あいえ'`、expected: `'秘密鍵-あいう'`

### 期待結果
- 1 件目 `true`、2 件目 `false`
