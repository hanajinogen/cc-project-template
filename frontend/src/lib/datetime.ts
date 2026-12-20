// 日時の変換・表示（詳細設計 5-4）。
// 保存は常に UTC（ISO 8601 文字列）、表示と入力は日本時間（Asia/Tokyo, UTC+9 固定）。
// 画面ごとに変換を書かず、この関数を経由する（詳細設計 2-3 / 3-4）。
// 純粋関数のみ。実行環境の TZ に依存させない（UTC の計算で固定する）。

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** JST の年月日時分秒を UTC の Date に変換する。無効な日時なら null。 */
function jstToUtcDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): Date | null {
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) {
    return null;
  }
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - JST_OFFSET_MS;
  const date = new Date(utcMs);
  // 2月30日などの存在しない日付を弾く（往復変換で確認）
  const jst = new Date(utcMs + JST_OFFSET_MS);
  if (
    jst.getUTCFullYear() !== year ||
    jst.getUTCMonth() !== month - 1 ||
    jst.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * 利用者が入力した期限（JST）を、保存用の UTC ISO 文字列に変換する。
 * - `YYYY-MM-DD`（日付のみ）: その日の 23:59:59 JST とする（期限当日は超過扱いにしない）
 * - `YYYY-MM-DDTHH:mm`（日時）: その時刻を JST として扱う
 * 形式や日時が不正なら null を返す。
 */
export function jstInputToIso(input: string): string | null {
  const dateOnly = DATE_ONLY.exec(input);
  if (dateOnly) {
    const [, y, mo, d] = dateOnly;
    const date = jstToUtcDate(Number(y), Number(mo), Number(d), 23, 59, 59);
    return date ? date.toISOString() : null;
  }
  const dateTime = DATE_TIME.exec(input);
  if (dateTime) {
    const [, y, mo, d, h, mi] = dateTime;
    const date = jstToUtcDate(Number(y), Number(mo), Number(d), Number(h), Number(mi), 0);
    return date ? date.toISOString() : null;
  }
  return null;
}

/** 保存された UTC ISO 文字列を、表示用の JST 文字列（`YYYY-MM-DD HH:mm`）にする。 */
export function formatJst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`無効な日時です: ${iso}`);
  }
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const datePart = [
    String(jst.getUTCFullYear()),
    pad(jst.getUTCMonth() + 1),
    pad(jst.getUTCDate()),
  ].join('-');
  const timePart = [pad(jst.getUTCHours()), pad(jst.getUTCMinutes())].join(':');
  return `${datePart} ${timePart}`;
}
