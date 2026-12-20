import { useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getSession } from '../features/auth/authService';
import { isAppError } from '../lib/errors';
import { logger } from '../lib/logger';

type AuthState = 'loading' | 'signedIn' | 'signedOut';

/** ログインしていない場合は SCR-01（認証画面）へ移動させる（詳細設計 2-2 の画面遷移）。 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>('loading');

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => {
        if (active) {
          setState(session ? 'signedIn' : 'signedOut');
        }
      })
      .catch((error: unknown) => {
        logger.error('AuthGuard', 'セッションの取得に失敗しました', {
          code: isAppError(error) ? error.code : 'E-SYS-001',
        });
        if (active) {
          setState('signedOut');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (state === 'loading') {
    return <p>読み込み中…</p>;
  }
  if (state === 'signedOut') {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}
