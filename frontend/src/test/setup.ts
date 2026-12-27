// テストの共通セットアップ（Vitest の setupFiles）。
// Supabase クライアントは WebSocket を要求する。Node 18 には WebSocket がないため、
// テスト環境に限り ws パッケージで補う（本番のブラウザでは不要）。
import { WebSocket as NodeWebSocket } from 'ws';

if (!('WebSocket' in globalThis)) {
  Object.defineProperty(globalThis, 'WebSocket', {
    value: NodeWebSocket,
    configurable: true,
    writable: true,
  });
}
