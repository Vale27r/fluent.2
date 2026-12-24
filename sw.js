// Cambiar CACHE en cada versión publicada.
const CACHE = 'fluent-v1.6';
const ARCHIVOS = ['./','index.html','styles.css','app.js','db.js','coleccion.js','aprendizaje.js','practicar.js','motivacion.js','inicio.js','audio.js','respaldo.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks =>
  Promise.all(ks.filter(k => k.startsWith('fluent-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => e.respondWith(
  caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))));
