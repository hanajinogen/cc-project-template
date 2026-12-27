// 通知バッチの多重実行防止（詳細設計 4-5 / 基本設計 4-2）。
// notify_job_lock のリース（有効期限付きロック）を取得してから処理し、終了時に必ず解放する。
// DB への具体的な操作は LockStore に注入する（単体テストで差し替えられるようにするため）。

import { LOCK_LEASE_MS } from '../_shared/constants.ts';

export interface LockStore {
  /**
   * リースを取得する。現在時刻より前に失効している場合のみ取得でき、
   * 取得した場合は true を返す（他の実行が保持中なら false）。
   */
  acquire(nowIso: string, leaseUntilIso: string): Promise<boolean>;
  /** リースを解放する。 */
  release(): Promise<void>;
}

export type LockedResult<T> = { skipped: true } | { skipped: false; value: T };

/**
 * リースを取得できたときだけ task を実行し、終了時（成功・失敗を問わず）に解放する。
 * 取得できなければ task は実行せず skipped を返す。
 * 解放に失敗しても例外は外へ出さない（リースは LOCK_LEASE_MS で自然に失効する）。
 */
export async function withNotifyLock<T>(
  store: LockStore,
  now: Date,
  task: () => Promise<T>,
  onReleaseError: (error: unknown) => void,
): Promise<LockedResult<T>> {
  const leaseUntil = new Date(now.getTime() + LOCK_LEASE_MS);
  const acquired = await store.acquire(now.toISOString(), leaseUntil.toISOString());
  if (!acquired) {
    return { skipped: true };
  }
  try {
    const value = await task();
    return { skipped: false, value };
  } finally {
    try {
      await store.release();
    } catch (error: unknown) {
      onReleaseError(error);
    }
  }
}
