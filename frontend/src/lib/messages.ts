// メッセージ一覧（詳細設計 5-3）。画面に表示する文言はこのファイルにのみ書く。
export const messages = {
  'E-AUTH-001': 'メールアドレスまたはパスワードが正しくありません。',
  'E-AUTH-002': 'このメールアドレスは既に登録されています。',
  'E-AUTH-003': 'メールアドレスの形式が正しくありません。',
  'E-AUTH-004': 'パスワードは8文字以上で入力してください。',
  'E-TASK-001': 'タスク名を入力してください。',
  'E-TASK-002': 'タスク名は200文字以内で入力してください。',
  'E-TASK-003': '期限の日時が正しくありません。',
  'E-TASK-004': 'このタスクをゴミ箱に移動しますか？（30日後に完全に削除されます）',
  'E-IMP-001': '読み込めないファイルです。エクスポートしたJSONファイルを選んでください。',
  'E-IMP-002': '一部のタスクを読み込めませんでした（{count}件）。',
  'E-PUSH-001': '通知が許可されていません。ブラウザの設定で許可してください。',
  'E-PUSH-002':
    'このブラウザでは通知を利用できません。スマホでは、ホーム画面に追加してから開いてください。',
  'E-NET-001': '通信に失敗しました。接続を確認して、もう一度お試しください。',
  'E-SYS-001': '予期しないエラーが発生しました。時間をおいて再度お試しください。',
  'I-TASK-001': '期限が近いタスクがあります: {name}（期限 {time}）',
} as const;

export type MessageCode = keyof typeof messages;

/** `{key}` 形式のプレースホルダを置換した文言を返す。 */
export function formatMessage(
  code: MessageCode,
  params: Readonly<Record<string, string | number>> = {},
): string {
  return messages[code].replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}
