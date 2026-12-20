// 通知対象のタスクと購読の取得（詳細設計 2-2）。
// 実装は F-07 で行う。ここでは取得結果の型と、取得の口（インターフェース）のみを定義する。

/** 通知対象のタスク（BAT-01 の抽出条件を満たすもの） */
export interface DueTask {
  id: string;
  userId: string;
  title: string;
  dueAt: string;
}

/** 端末の Push 購読（送信に必要な項目のみ。値はログに出さない） */
export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface DueTaskSelector {
  /** now より後、now + windowMinutes 以内に期限が来る未完了・未削除・未通知のタスクを取得する */
  selectDueTasks(now: Date, windowMinutes: number, limit: number): Promise<DueTask[]>;
  /** ユーザーの全端末の購読を取得する */
  selectSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>;
}
