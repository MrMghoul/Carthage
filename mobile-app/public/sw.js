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
  const group = data.group || null;
  event.waitUntil((async () => {
    // Prévient l'app si elle est ouverte (ex. sonnerie de la cuisine à l'arrivée d'un bon)
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach(client => client.postMessage({ type: 'carthage-push', kind: data.kind, ticketId: data.ticketId }));

    // Une alerte importante arrive plusieurs fois de suite : chaque envoi est une nouvelle
    // notification (pour que le téléphone sonne / vibre à chaque fois), mais on retire les
    // précédentes du même groupe pour n'en laisser qu'une à l'écran.
    if (group) {
      const previous = await self.registration.getNotifications();
      previous.filter(n => n.data && n.data.group === group).forEach(n => n.close());
    }
    await self.registration.showNotification(title, {
      body: data.body || '',
      tag: group ? `${group}-${Date.now()}` : undefined,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      vibrate: [300, 150, 300, 150, 300], // Android (l'iPhone suit ses propres réglages)
      requireInteraction: !!group,        // reste affichée jusqu'à ce qu'on la touche (si possible)
      data: { url: '/', group },
    });
  })());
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
