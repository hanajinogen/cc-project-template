// フロントエンドのログ（詳細設計 3-3）。
// 開発時のみ console に出力し、本番では出力しない（利用者の情報を外部へ送らない）。
// タスク名・メールアドレス・パスワード・Push の endpoint は出力しない。

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

interface LogEntry {
  ts: string;
  level: LogLevel;
  component: string;
  msg: string;
  requestId?: string;
  code?: string;
}

function write(entry: LogEntry): void {
  if (!import.meta.env.DEV) {
    return;
  }
  const line = JSON.stringify(entry);
  if (entry.level === 'ERROR') {
    console.error(line);
  } else if (entry.level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug(component: string, msg: string, extra: Partial<LogEntry> = {}): void {
    write({ ts: new Date().toISOString(), level: 'DEBUG', component, msg, ...extra });
  },
  info(component: string, msg: string, extra: Partial<LogEntry> = {}): void {
    write({ ts: new Date().toISOString(), level: 'INFO', component, msg, ...extra });
  },
  warn(component: string, msg: string, extra: Partial<LogEntry> = {}): void {
    write({ ts: new Date().toISOString(), level: 'WARN', component, msg, ...extra });
  },
  error(component: string, msg: string, extra: Partial<LogEntry> = {}): void {
    write({ ts: new Date().toISOString(), level: 'ERROR', component, msg, ...extra });
  },
};

/** Supabase 呼び出し時に付与する x-client-request-id を採番する（詳細設計 3-3）。 */
export function newClientRequestId(): string {
  return crypto.randomUUID();
}
