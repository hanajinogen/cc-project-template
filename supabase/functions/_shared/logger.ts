// Edge Function のログ（詳細設計 3-3）。JSON 1行を console に出力する。
// タスク名・期限の具体値・メールアドレス・パスワード・Push の endpoint / p256dh / auth は出力しない。
// フィールドの型を限定し、任意の値を流し込めないようにしている。

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL' | 'FATAL';

export interface LogFields {
  requestId: string;
  component: string;
  msg: string;
  /** エラー時のコード（messages のコード。例: E-SYS-001） */
  code?: string;
  /** エラー時のスタックトレース */
  stack?: string;
  /** 件数などの数値のみ */
  counts?: Readonly<Record<string, number>>;
}

export function log(level: LogLevel, fields: LogFields): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    ...fields,
  });
  if (level === 'ERROR' || level === 'CRITICAL' || level === 'FATAL') {
    console.error(line);
  } else {
    console.log(line);
  }
}
