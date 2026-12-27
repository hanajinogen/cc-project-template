import { describe, expect, it } from 'vitest';
import { App } from '../app/App';

// テスト基盤の動作確認。モジュールが読み込め、公開関数が存在することを確認する。
describe('テスト基盤', () => {
  it('App コンポーネントを読み込める', () => {
    expect(typeof App).toBe('function');
  });
});
