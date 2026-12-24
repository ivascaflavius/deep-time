// Makes the game installable and playable offline. One build is saved as a
// whole and used as a whole, so files of two versions never mix. A new build
// is saved in the background and waits; the page says when to switch
// (js/updates.js), which it only does from the menu.
//
// Publishing replaces BUILD, which is what makes the browser see an update.
// tests/release.test.mjs checks that FILES is complete.

const BUILD = 'dev';
const PREFIX = 'deep-time-'; // other apps share this github.io address, and so the same cache storage
const CACHE = PREFIX + BUILD;
// A site published without the build stamp could never tell that it's out of
// date, so there nothing is saved. Local copies (which have a port) still work.
const SAVES = BUILD !== 'dev' || self.location.port !== '';

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'img/icon-180.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'img/icon.svg',
  'js/audio.js',
  'js/config.js',
  'js/data/fossils.js',
  'js/data/glossary.js',
  'js/data/notes.js',
  'js/data/periods.js',
  'js/data/rocks.js',
  'js/errors.js',
  'js/game.js',
  'js/gen/fossilArt.js',
  'js/gen/site.js',
  'js/gen/structure.js',
  'js/logic/dig.js',
  'js/logic/scoring.js',
  'js/logic/solver.js',
  'js/main.js',
  'js/navigation.js',
  'js/rng.js',
  'js/storage.js',
  'js/ui/cliffView.js',
  'js/ui/dating.js',
  'js/ui/dom.js',
  'js/ui/museum.js',
  'js/ui/notebook.js',
  'js/ui/pages.js',
  'js/ui/painter.js',
  'js/ui/prep.js',
  'js/ui/publish.js',
  'js/ui/survey.js',
  'js/ui/texture.js',
  'js/ui/tutorial.js',
  'js/updates.js',
  'js/version.js',
];

self.addEventListener('install', (event) => {
  if (!SAVES) return;
  // 'reload' goes past the browser's own cache, which may hold older files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Another open tab may be in the middle of something, still using the old files.
self.addEventListener('message', (event) => {
  if (event.data !== 'switch') return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
    const alone = tabs.filter((tab) => tab.url.startsWith(self.registration.scope)).length <= 1;
    event.ports[0]?.postMessage(alone);
    return alone && self.skipWaiting();
  }));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!SAVES) return;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return; // other sites are never saved
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request, { ignoreSearch: true }))
    .then((saved) => saved || fetch(request)));
});
