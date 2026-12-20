// 期限通知バッチのエントリポイント（BAT-01 / 詳細設計 1-5 / 2-2）。
// 処理の流れ: メソッド確認 → 秘密鍵の検証（不一致は 401） → リース取得（失敗はスキップ 200）
//            → 通知処理（F-07 で実装） → リース解放（finally）
// Deno で動く。Deno 固有の処理はこのファイルに閉じる。

import { createClient } from 'npm:@supabase/supabase-js@2';
import { log } from '../_shared/logger.ts';
import { withNotifyLock, type LockStore } from './notifyLock.ts';
import { isAuthorizedNotifyRequest } from './requestAuth.ts';

const COMPONENT = 'notify-due-tasks';
const NOTIFY_SECRET_HEADER = 'x-notify-secret';

export interface NotifyResult {
  targetCount: number;
  sent: number;
  failed: number;
  expired: number;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createLockStore(db: ReturnType<typeof createClient>): LockStore {
  return {
    async acquire(nowIso: string, leaseUntilIso: string): Promise<boolean> {
      // 失効済みの行だけを更新する。1行が更新できれば取得成功
      const { data, error } = await db
        .from('notify_job_lock')
        .update({ locked_until: leaseUntilIso })
        .eq('id', 1)
        .lt('locked_until', nowIso)
        .select('id');
      if (error) {
        throw error;
      }
      return data.length === 1;
    },
    async release(): Promise<void> {
      const { error } = await db
        .from('notify_job_lock')
        .update({ locked_until: '1970-01-01T00:00:00.000Z' })
        .eq('id', 1);
      if (error) {
        throw error;
      }
    },
  };
}

/**
 * 通知処理本体（F-07 で実装する）。
 * 基盤の段階では、対象 0 件として終了する。
 */
async function notifyDueTasks(requestId: string): Promise<NotifyResult> {
  log('INFO', {
    requestId,
    component: COMPONENT,
    msg: '通知バッチを開始しました',
  });
  const result: NotifyResult = {
    targetCount: 0,
    sent: 0,
    failed: 0,
    expired: 0,
  };
  log('INFO', {
    requestId,
    component: COMPONENT,
    msg: '通知バッチが終了しました',
    counts: { ...result },
  });
  return result;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const requestId = crypto.randomUUID();

  if (req.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  const expectedSecret = Deno.env.get('NOTIFY_SHARED_SECRET');
  if (!isAuthorizedNotifyRequest(req.headers.get(NOTIFY_SECRET_HEADER), expectedSecret)) {
    log('WARN', {
      requestId,
      component: COMPONENT,
      msg: '秘密鍵が一致しません',
      code: 'E-SYS-001',
    });
    return json(401, { error: 'unauthorized' });
  }

  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    );

    const outcome = await withNotifyLock(
      createLockStore(db),
      new Date(),
      () => notifyDueTasks(requestId),
      (error: unknown) => {
        log('ERROR', {
          requestId,
          component: COMPONENT,
          msg: 'ロックの解放に失敗しました（リースは自然に失効します）',
          code: 'E-SYS-001',
          stack: error instanceof Error ? error.stack : undefined,
        });
      },
    );

    if (outcome.skipped) {
      log('INFO', {
        requestId,
        component: COMPONENT,
        msg: 'ほかの実行が処理中のためスキップしました（lock_held）',
      });
      return json(200, { skipped: 'lock_held' });
    }
    return json(200, outcome.value);
  } catch (error: unknown) {
    log('ERROR', {
      requestId,
      component: COMPONENT,
      msg: '通知バッチが想定外のエラーで終了しました',
      code: 'E-SYS-001',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return json(500, { error: 'internal_error' });
  }
});
