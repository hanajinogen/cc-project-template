---
name: vitest-conventions
description: 実行手段=vitest のテスト実装プロファイル（配置・命名・トレーサビリティ・モック・フェイクタイマー・実行コマンド/レポート・Tの症状カタログ・診断方法）。test-to-code が vitest（フロントエンドのロジックと Edge Function の単体テスト）でコードを書くとき、test-runner が vitest で診断するときに必ず参照する。pytest-conventions と同じ位置づけで、実行手段=vitest の単体テストに使う。
---

# 実装プロファイル：Vitest

実行手段=vitest のときの**ツール固有の作法**をまとめる。ループ・分類スキーム（T/I/E）・「assert を緩めない」「ID対応」などツール非依存の原則は [[test-loop]] / test-to-code / test-runner 側が持つ。本書はそれらを **Vitest で具体化**する。

対象は単体テスト（`docs/tests/unit/`）。ブラウザ操作を伴うものは `playwright-conventions` の対象であり、本書では扱わない。

## ディレクトリ・配置
- フロントエンド: `frontend/src/**/*.test.ts(x)`。対象モジュールと同じフォルダに置く（例: `frontend/src/lib/datetime.test.ts`）。
- Edge Function: `supabase/functions/**/*.test.ts`（対象ファイルと同じフォルダ）。
- 共通ヘルパ・テスト用の補助コード: `frontend/src/test/`（詳細設計 3-1）。
- 設定: `frontend/vitest.config.ts`（対象範囲は設定の `include` に従う）。
- レポートの出力先: `test-results/vitest-junit.xml`（JUnit）・カバレッジは `frontend/coverage/`。いずれも Git の管理外。

## 命名・トレーサビリティ
- `describe` は対象モジュール名（例: `describe('datetime', ...)`）。
- `it` の名称の先頭に**ケースID（UT-*）を必ず含める**（例: `it('UT-DT-001 日付のみの期限は当日 23:59:59 JST になる', ...)`）。JUnit の `<testcase>` 名で仕様書と突合できるようにするため。
- 1つの `it` に1つの検証観点を書く。複数の期待値を1つにまとめない。

## モック・決定性方針（フレーキー禁止）
- 時刻は `vi.useFakeTimers()` と `vi.setSystemTime(new Date('2026-12-20T00:00:00Z'))` で固定し、テスト後に `vi.useRealTimers()` で戻す（`afterEach` に書く）。
- タイムゾーンに依存させない。日時は ISO 文字列（`Z` または `+09:00` 付き）で与え、表示用の変換は `Intl.DateTimeFormat` に `timeZone: 'Asia/Tokyo'` を明示して検証する。実行環境の `TZ` に依存する書き方（`new Date(2026, 0, 1)` など）は使わない。
- 外部依存（Supabase クライアント、Web Push 送信、`fetch`）は `vi.mock` / `vi.spyOn` で差し替える。単体は対象の責務に閉じ、依存をモックする。
- `import.meta.env` の値は、テストごとに `vi.stubEnv` で指定する。
- 乱数・UUID を検証対象にする場合は、生成関数を引数で注入するか `vi.spyOn(crypto, 'randomUUID')` で固定する。
- 1ケースの中で `await` を忘れない（非同期の `expect(...).rejects` などは `await` 必須）。

## 実行コマンド・レポート（結果の正本）
- 実行: `npm --prefix frontend test`（内部は `vitest run`）。ウォッチは `vitest` を使わない（CI は `run` 固定）。
- JUnit: `npm --prefix frontend exec -- vitest run --reporter=junit --outputFile=../test-results/vitest-junit.xml`
- カバレッジ: `npm --prefix frontend run test:coverage`
- 結果は仕様書に書き戻さず、JUnit/カバレッジを正本とする。

## 雛形
```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toDueAtIso } from './datetime';

describe('datetime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('UT-DT-001 日付のみの期限は当日 23:59:59 JST（UTC 14:59:59）になる', () => {
    expect(toDueAtIso('2026-12-21')).toBe('2026-12-21T14:59:59.000Z');
  });
});
```

## test-runner 向け：Tの症状カタログと診断方法
失敗時、**アサーション差分・スタックトレース・収集エラーを読んで**分類する（実画面確認は不要）。

| 症状 | 分類 | 例 |
|---|---|---|
| 時刻を固定せず、実行タイミングで結果が変わる | **T** | `new Date()` の結果を比較 → `vi.setSystemTime` で固定 |
| 実行環境の TZ に依存する | **T** | ローカル時刻で組み立てた期待値 → ISO 文字列（Z 付き）で書く |
| 浮動小数の厳密一致 | **T** | `toBe(0.1 + 0.2)` → `toBeCloseTo` を使う |
| 順序非保証の比較で落ちる | **T** | 集合的な結果を `toEqual` で順序比較 → 事前ソートまたは `expect.arrayContaining` |
| `await` 漏れで検証が走っていない（非同期の失敗が見えない） | **T** | `expect(promise).rejects` の前に `await` がない → `await` を付ける |
| 仕様書の期待値と実装の挙動が食い違う | **I** | 詳細設計は `2026-12-21` を当日 23:59:59 JST と定めるが、実装は 00:00 を返す（テストは正しくバグ検出） |
| 収集エラー（import・構文・型）・依存欠落・環境変数未設定 | **E** | `Cannot find module`、`vitest` 未導入、`import.meta.env.VITE_SUPABASE_URL` が undefined |

T の直し方（test-to-code 向け）：**期待値（assert）は変えず、テスト側の前提（時刻・TZ・比較方法・モック）を直す**。
