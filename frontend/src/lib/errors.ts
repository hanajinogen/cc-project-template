import { formatMessage, type MessageCode } from './messages';

/**
 * 利用者に表示するコード付きエラー（詳細設計 2-2 / 3-2）。
 * 外部呼び出しの失敗はこのクラスに変換してから画面へ渡す。素の Error を画面に流さない。
 * message は表示文言（messages.ts）。cause には元のエラーを保持し、画面には表示しない。
 */
export class AppError extends Error {
  readonly code: MessageCode;
  readonly params: Readonly<Record<string, string | number>>;

  constructor(
    code: MessageCode,
    options: { cause?: unknown; params?: Record<string, string | number> } = {},
  ) {
    super(formatMessage(code, options.params ?? {}), { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.params = options.params ?? {};
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}
