// Only knocks. Nothing is cached, so a private week never stays behind in the browser.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data.json(); } catch { /* an empty knock is still a knock */ }
  event.waitUntil(self.registration.showNotification(message.title ?? 'Tell Week Agent', {
    body: message.body ?? 'How was your week?', icon: '/icon-192.png', badge: '/badge.png', tag: 'sunday' }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all[0] ? all[0].navigate('/').then((c) => (c ?? all[0]).focus()) : self.clients.openWindow('/'))));
});
