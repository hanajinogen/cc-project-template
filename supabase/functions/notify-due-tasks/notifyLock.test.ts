// 単体テスト仕様: docs/tests/unit/notify-lock.md
import { describe, expect, it, vi } from 'vitest';
import { withNotifyLock, type LockStore } from './notifyLock';

function fakeStore(acquireResult: boolean): LockStore & {
  acquire: ReturnType<typeof vi.fn>;
  release: ReturnType<typeof vi.fn>;
} {
  return {
    acquire: vi.fn(() => Promise.resolve(acquireResult)),
    release: vi.fn(() => Promise.resolve()),
  };
}

const NOW = new Date('2026-12-21T00:00:00.000Z');

describe('withNotifyLock', () => {
  it('UT-NL-001 リースを取得できたら処理を実行し、終了時に解放する', async () => {
    const store = fakeStore(true);
    const onReleaseError = vi.fn();
    const result = await withNotifyLock(store, NOW, () => Promise.resolve('done'), onReleaseError);
    expect(result).toEqual({ skipped: false, value: 'done' });
    expect(store.release).toHaveBeenCalledTimes(1);
  });

  it('UT-NL-002 リースを取得できなければ処理を実行せず、解放もしない', async () => {
    const store = fakeStore(false);
    const task = vi.fn(() => Promise.resolve('done'));
    const result = await withNotifyLock(store, NOW, task, vi.fn());
    expect(result).toEqual({ skipped: true });
    expect(task).not.toHaveBeenCalled();
    expect(store.release).not.toHaveBeenCalled();
  });

  it('UT-NL-003 処理が例外を投げても解放され、例外は呼び出し元へ伝わる', async () => {
    const store = fakeStore(true);
    const failure = new Error('boom');
    await expect(
      withNotifyLock(store, NOW, () => Promise.reject(failure), vi.fn()),
    ).rejects.toThrow('boom');
    expect(store.release).toHaveBeenCalledTimes(1);
  });

  it('UT-NL-004 解放に失敗しても例外は外へ出ず、報告先に通知される', async () => {
    const store = fakeStore(true);
    const releaseError = new Error('release failed');
    store.release.mockImplementation(() => Promise.reject(releaseError));
    const onReleaseError = vi.fn();
    const result = await withNotifyLock(store, NOW, () => Promise.resolve('done'), onReleaseError);
    expect(result).toEqual({ skipped: false, value: 'done' });
    expect(onReleaseError).toHaveBeenCalledTimes(1);
    expect(onReleaseError).toHaveBeenCalledWith(releaseError);
  });

  it('UT-NL-005 リースの失効時刻は現在時刻から 4 分後になる', async () => {
    const store = fakeStore(false);
    await withNotifyLock(store, NOW, () => Promise.resolve('done'), vi.fn());
    expect(store.acquire).toHaveBeenCalledWith(
      '2026-12-21T00:00:00.000Z',
      '2026-12-21T00:04:00.000Z',
    );
  });
});
