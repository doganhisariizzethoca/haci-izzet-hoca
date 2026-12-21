/* Yarışma çalışma programı — internetsiz çalışma.
   Sayfa dosyaları ilk açılışta saklanır. Ses dosyaları yalnızca kullanıcı
   "telefona kaydet" dediğinde saklanır (yarisma-ses-v1); burada onlar
   kısmi istek (Range) desteğiyle sunulur, çünkü telefonlar sesi parça parça ister. */
var SURUM = 'yarisma-sayfa-v1';
var SES_ONBELLEK = 'yarisma-ses-v1';
var SAYFA = ['./', 'index.html', 'veri.js', 'manifest.webmanifest', 'ikon-192.png', 'ikon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SURUM).then(function (c) { return c.addAll(SAYFA); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (adlar) {
    return Promise.all(adlar.filter(function (a) { return a.indexOf('yarisma-') === 0 && a !== SURUM && a !== SES_ONBELLEK; }).map(function (a) { return caches.delete(a); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var istek = e.request;
  if (istek.method !== 'GET') return;
  var url = new URL(istek.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.indexOf('/ses/') >= 0) {
    e.respondWith(sesYaniti(istek));
    return;
  }
  // Sayfa dosyaları: önce saklanan, arkada güncelle
  e.respondWith(caches.open(SURUM).then(function (c) {
    return c.match(istek, { ignoreSearch: true }).then(function (saklanan) {
      var ag = fetch(istek).then(function (r) {
        if (r && r.ok) c.put(istek, r.clone());
        return r;
      }).catch(function () { return saklanan; });
      return saklanan || ag;
    });
  }));
});

function sesYaniti(istek) {
  var anahtar = istek.url.split('#')[0];
  return caches.open(SES_ONBELLEK).then(function (c) { return c.match(anahtar); }).then(function (saklanan) {
    if (!saklanan) return fetch(istek);
    var aralik = istek.headers.get('range');
    if (!aralik) return saklanan;
    return saklanan.blob().then(function (b) {
      var m = /bytes=(\d*)-(\d*)/.exec(aralik);
      var bas = m && m[1] ? parseInt(m[1], 10) : 0;
      var son = m && m[2] ? parseInt(m[2], 10) : b.size - 1;
      if (m && !m[1] && m[2]) { bas = b.size - parseInt(m[2], 10); son = b.size - 1; }
      son = Math.min(son, b.size - 1);
      var parca = b.slice(bas, son + 1);
      return new Response(parca, {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(parca.size),
          'Content-Range': 'bytes ' + bas + '-' + son + '/' + b.size,
          'Accept-Ranges': 'bytes'
        }
      });
    });
  });
}
