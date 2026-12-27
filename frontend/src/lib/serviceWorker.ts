// Service Worker の登録（詳細設計 6-2 / 3-1）。
// 登録は本番ビルドのみ行う（開発中のキャッシュによる混乱を避けるため）。
// 更新方針は詳細設計 8 の残課題。現状は sw.js の install で skipWaiting し、次の読み込みで新版を使う。

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }
  // 登録の失敗はアプリの動作を止めない（通知が使えないだけ）。詳細は E-PUSH-002 の案内で扱う。
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
    console.warn('Service Worker の登録に失敗しました', error);
  });
}
