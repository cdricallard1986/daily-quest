/* Service worker.
   Stratégie « génération atomique » : chaque version place tous ses fichiers
   dans un cache nommé et sert toujours depuis ce cache. Impossible d'obtenir
   l'index.html d'une version avec l'app.js d'une autre — c'est ce panachage
   qui laissait l'application vide.
   Corollaire : CACHE doit être incrémenté à chaque déploiement, sans quoi
   plus rien ne se met à jour. */
const CACHE = 'daily-quest-v15';

const FICHIERS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (evt) => {
  // Les fichiers sont téléchargés ensemble : si l'un échoue, la nouvelle
  // génération n'est pas activée et l'ancienne, cohérente, continue de servir.
  evt.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FICHIERS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evt) => {
  evt.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evt) => {
  if (evt.request.method !== 'GET') return;
  if (new URL(evt.request.url).origin !== self.location.origin) return;

  evt.respondWith(
    caches.open(CACHE).then((cache) =>
      // ignoreSearch : « index.html?v=3 » doit renvoyer la même génération.
      cache.match(evt.request, { ignoreSearch: true })
        .then((reponse) => reponse || fetch(evt.request))
    )
  );
});

/* ─────────── Rappels push ───────────
   Le message arrive au format « Declarative Web Push » : Safari sait
   l'afficher seul, mais Chrome et les versions plus anciennes passent par
   ici. On lit donc le même objet que celui qu'iOS interprète. */

self.addEventListener('push', (evt) => {
  let notif = {};
  try {
    const recu = evt.data ? evt.data.json() : {};
    notif = recu.notification || recu;
  } catch (e) {
    // Un push sans contenu lisible reste un rappel : mieux vaut un texte
    // générique qu'une notification vide imposée par le navigateur.
  }

  const titre = notif.title || 'Daily Quest';
  const options = {
    body: notif.body || 'Pense à remplir ta journée.',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: notif.tag || 'daily-quest',
    lang: 'fr',
    renotify: true,
    data: { url: notif.navigate || './' }
  };

  evt.waitUntil(self.registration.showNotification(titre, options));
});

self.addEventListener('notificationclick', (evt) => {
  evt.notification.close();
  const cible = (evt.notification.data && evt.notification.data.url) || './';

  // Si l'app est déjà ouverte, on la ramène au premier plan plutôt que
  // d'en ouvrir une seconde fenêtre.
  evt.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((fenetres) => {
        for (const f of fenetres) {
          if (f.url.indexOf(self.registration.scope) === 0 && 'focus' in f) return f.focus();
        }
        return self.clients.openWindow(cible);
      })
  );
});
