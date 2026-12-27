# 単体テスト仕様書: pushSender（Push 応答の分類）

- 対象: `supabase/functions/notify-due-tasks/pushSender.ts`
- 対応する設計: 詳細設計 3-2（個別の購読の送信失敗）、詳細設計 6-2（応答の扱い）
- 実行手段: vitest

## UT-PS-001 201 / 202 は送信成功として分類される

- **ID**: UT-PS-001
- **観点**: 正常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `classifyPushStatus(201)`
- `classifyPushStatus(202)`

### 期待結果
- 両方とも `'sent'`

## UT-PS-002 404 / 410 は購読が無効として分類される

- **ID**: UT-PS-002
- **観点**: 異常系（購読の削除対象）
- **実行手段**: vitest
- **理由**: -

### 入力
- `classifyPushStatus(404)`
- `classifyPushStatus(410)`

### 期待結果
- 両方とも `'expired'`

## UT-PS-003 429 / 5xx は失敗として分類され、次回に再試行される

- **ID**: UT-PS-003
- **観点**: 異常系
- **実行手段**: vitest
- **理由**: -

### 入力
- `classifyPushStatus(429)`
- `classifyPushStatus(500)`
- `classifyPushStatus(503)`

### 期待結果
- すべて `'failed'`

## UT-PS-004 2xx 以外の 3xx や 400 は失敗として分類される

- **ID**: UT-PS-004
- **観点**: 境界値
- **実行手段**: vitest
- **理由**: -

### 入力
- `classifyPushStatus(199)`
- `classifyPushStatus(300)`
- `classifyPushStatus(400)`

### 期待結果
- すべて `'failed'`（`'sent'` や `'expired'` にならないこと）
