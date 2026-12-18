// Service worker Carthage : affiche les notifications envoyées par le serveur,
// même quand l'app est fermée ou le téléphone verrouillé.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Carthage', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Carthage';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag,
      renotify: !!data.tag,            // re-sonne même si une notification du même tag est déjà affichée
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      vibrate: [200, 100, 200, 100, 300], // Android (l'iPhone suit ses propres réglages)
      data: { url: '/' },
    })
  );
});

// Toucher la notification ouvre l'app (ou la remet au premier plan)
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow('/');
    })
  );
});
