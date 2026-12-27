// Service Worker（詳細設計 6-2）。Push 受信と通知クリックの処理。
// 通知の本文・タスク名はログに出力しない（詳細設計 3-3）。

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    // 解析できない通知は既定の表示にする（原因は例外の種類のみ確認できるよう保持）
    payload = { title: 'TODO', body: '', invalidPayload: String(error) };
  }
  const title = typeof payload.title === 'string' ? payload.title : 'TODO';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const taskId = typeof payload.taskId === 'string' ? payload.taskId : null;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon.svg',
      tag: taskId ?? undefined,
      data: { taskId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const taskId = event.notification.data ? event.notification.data.taskId : null;
  const path = typeof taskId === 'string' ? `/tasks/${encodeURIComponent(taskId)}` : '/';
  const url = new URL(path, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const existing = windowClients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        return existing.navigate(url).then((client) => (client ? client.focus() : undefined));
      }
      return self.clients.openWindow(url);
    }),
  );
});
