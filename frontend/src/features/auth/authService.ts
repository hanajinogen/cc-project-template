import type { Session } from '@supabase/supabase-js';
import { AppError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';

// 認証サービス（詳細設計 2-2）。今回は基盤のためセッション取得のみ。
// 登録・ログイン・ログアウトは F-09 の機能で実装する。

/** 現在のセッションを返す。未ログインなら null。通信・内部の失敗は AppError に変換する。 */
export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new AppError('E-SYS-001', { cause: error });
  }
  return data.session;
}
