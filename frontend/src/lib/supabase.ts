import { createClient } from '@supabase/supabase-js';

// Supabase クライアントの単一インスタンス（詳細設計 2-2）。
// 画面は pages から直接 import せず、features/* の公開関数を経由する（詳細設計 3-1 / 3-4）。
// 使ってよいのは公開値（URL と anon キー）のみ。service_role キーは含めない。

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // 設定ミスは開発者が起動時に気づけるように明示的に失敗させる（画面には出さない）。
  throw new Error(
    'VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY を frontend/.env.local に設定してください',
  );
}

export const supabase = createClient(url, anonKey);
