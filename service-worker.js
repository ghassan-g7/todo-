// عامل الخدمة: نسخة كاملة من ملفات التطبيق لكل إصدار.
// القائمة والبصمات أدناه يولّدها tools/precache.mjs؛ لا تعدّلها يدوياً.
/* precache:start */
const VERSION = '7f9552a86b9f';
const ASSETS = {
  "css/app.css": "sha256-qHDSx6IMw65QIRXNuasC2SogDvM6uSYhsNBzvrFzLgU=",
  "fonts/readex-pro-arabic.woff2": "sha256-tYFbccSOUTteZesoHdU+XWpVbW2sURpdLNANYohQ1cQ=",
  "fonts/readex-pro-latin.woff2": "sha256-cHTuuYeiU0kGntXHhOIEkEuSj0yHjpw8iNY2wBCBrlI=",
  "icon-180.png": "sha256-XfMH/zQbCbwGP5sxDSPFsxwxMIB6BnwFTa+HK9d1uAE=",
  "icon-192.png": "sha256-kimopDkRjMwVi/YJGqLV7fsvIDzH2O8MwaQ0aUoGNxs=",
  "icon-512-maskable.png": "sha256-33Me/wDMGllUbOK3+n3M9YnZWRDo6uYYZ/+OUYQwN5A=",
  "icon-512.png": "sha256-1WmlPA9ZKo2Ko/WIKJ/dlH505kujJjMa32ofPy9LKao=",
  "index.html": "sha256-KuGcylPWXOcoO/KsGnSz4OZZkfxyRwiLLcCTM86Rekc=",
  "js/app/columns.js": "sha256-11EtXAIBKo9fTfHIGtwFgZDEQq4U4aPO2fNFlWvA0jo=",
  "js/app/focus.js": "sha256-lI1Kng5gv1n33lbFxH1XSKoDMDT6OCkKuD0+hzvF6hQ=",
  "js/app/organize.js": "sha256-DKvDVkOqz/Nv1PI4GD2d/RMa/hdQMABqQxlSr7oxxLM=",
  "js/app/reminders.js": "sha256-tetkgOQu90WkQoi/zWOXIVYHumSbUYnfzehiRMUozRI=",
  "js/app/series.js": "sha256-63nUuBqXMFCluoVX9WJg/EtNrvKrE3+MjFM9HOtMb7c=",
  "js/app/tasks.js": "sha256-A+GNX6D9GT3Tz4C2G+pttjhdcRtEeaaYERzDLMAmnNI=",
  "js/boot.js": "sha256-qvNzLl/F0MfOP6SorRzA8L01QgSh1P5hKwfi9mTcoAk=",
  "js/core/dates.js": "sha256-PQXp80fHwZNzT30CBp2/NuJM3ixy1BZKV8IO/F9ZvTg=",
  "js/core/i18n.js": "sha256-d6qcmACAVTi2U+29hzhivodXXsnwTP6GRVj8nkseVTo=",
  "js/core/ids.js": "sha256-2i31lBhIftnZcCzahf4t5qLj5tRclLhCKw//ldde2vI=",
  "js/core/query.js": "sha256-98cKUAA2bnF9i1LznwaQO0uqkUxXoSRnHTv0uroFp4M=",
  "js/core/rank.js": "sha256-OCXiWcTYEQqPeq4NbLkFYwXjh07OA8NciWLIpqoY4uE=",
  "js/core/recurrence.js": "sha256-kzmMAUXa9yUEBisoD6FB0OEHLx3W8GbOaTD55i0PmBs=",
  "js/core/schema.js": "sha256-b5vpLLPOrS19UpVy6kje0uuFx6kcEGL9BEojZmO/Myo=",
  "js/core/state.js": "sha256-5F+r3cHymn/ENy2OYn6y/R8dfjOn5ib23SNWHMrAM7I=",
  "js/core/text.js": "sha256-7+nzbqvAnPLJudTmJ3g6L3oCXwPfA7EtUzOvuz+U4s8=",
  "js/data/backup.js": "sha256-immUMKd6yMr64L44LesGiKqhYq3ZEFuF/hoFzycO74s=",
  "js/data/images.js": "sha256-p5zl7BkehH7hK9+senhMsp0yBASY4ksNro1KPv33cdk=",
  "js/data/legacy.js": "sha256-jEHjBa2XuMPKfq2vxwFf6EEp1PTRzSWUOM3CwYYOF84=",
  "js/data/store.js": "sha256-garBvgM9e9qfLsI8Z27Dh5OgV9/7Q+UnBrdvHVht9Og=",
  "js/i18n/ar.js": "sha256-QC3w1k7v16oK9HuxrmB1CNReaUGupNRtQKHT0Y8Yuc4=",
  "js/i18n/en.js": "sha256-1GOH4Z2zfqcj+8q4jIpSe29iIrmoNOEUxtLRpbB2jos=",
  "js/main.js": "sha256-bvXODIgkUwsN+a7sj+uvrrFlEGEmQC7ecn4kh4MoIaY=",
  "js/ui/commands.js": "sha256-t/ISGdtu2937RlVv+xgemWhrX3Yg32n2yOhl9o/Q5JA=",
  "js/ui/ctx.js": "sha256-oRd70YwkhTqDX1v7o0mz2ucYYuwV34XAfrZXZrBmYDo=",
  "js/ui/datepicker.js": "sha256-kf0heCR3OTaFQsL+wpaI6RaCNWkedkjP1d303mtRva8=",
  "js/ui/details.js": "sha256-hlEWOmzrQcd6oS5sn22GG3lN4CVCx/c0FhqvI13GMBQ=",
  "js/ui/dom.js": "sha256-LI4EfQLZ/lu14Eg26roZJeFGJmgR8BpdiySlCGb0dtQ=",
  "js/ui/drag.js": "sha256-9htH7wjbWDw2HAXuBJnxN4HUjNJlPP4hqcqWnZAzd5E=",
  "js/ui/exports.js": "sha256-xGvoFIsqXxIBsX6Up+8Tm7Gws5uOeKNKR9P9CIKZBIw=",
  "js/ui/overlay.js": "sha256-MBNvwiPPtMR36804rNAJkmTJYeIVS4IdgC7ZX7HoBj8=",
  "js/ui/pwa.js": "sha256-sIWXNlbCXoIGZYrZfAd6vCCcVqD/isswxyyiG+Rim/M=",
  "js/ui/settings.js": "sha256-j908+VKu4potBdoKqeZo77vw94j05RTConqEI7eZnEk=",
  "js/ui/transfer.js": "sha256-OtOs9+uP5P6x/96IraYxvGctNn7qWswlWiMggn92poo=",
  "js/ui/views/calendar.js": "sha256-zJex+3RRmRaKLaAkti4Lcye+Fj47fEoqw1wnYD1+ogI=",
  "js/ui/views/card.js": "sha256-XU91fMvi8vfCj3zJpl0RmqWrWx+cEN2yYXlSJXSghaY=",
  "js/ui/views/day.js": "sha256-seEOZShwpECZjBz8wtvli/83VGHbb50oNPg4t1RAC7g=",
  "js/ui/views/inbox.js": "sha256-ncO8bEjoHMMUzkBMIGo08ddkBFHGmqwgbOoi7/GhDQw=",
  "js/ui/views/search.js": "sha256-gwaAYEf1Roqpw5ougIV5Ki37PWZd6FXcUJdTxVRUS5M=",
  "js/ui/views/stats.js": "sha256-aGcFAb0ecO6WhjIFJHWOkeMR5lC0uQIbbNnuYIhr5X0=",
  "js/ui/views/stored.js": "sha256-Y05qNBtRT9IHo2NqXGVPMoWL259w0Azp0KZMD0w4iBU=",
  "manifest.json": "sha256-UYYuEk3ZJi43LeF4d+qCjTn7xI6aoYmObPnhEGzFW3s="
};
/* precache:end */

const CACHE = `mahami-${VERSION}`;
const OWN = /^(mahami-|todo-cache-)/; // مخازن هذا التطبيق فقط، بما فيها النسخة السابقة
const SHELL = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      await Promise.all(Object.entries(ASSETS).map(async ([path, integrity]) => {
        const url = new URL(path, self.registration.scope).href;
        // البصمة ترفض صفحة 404 أو ملفاً من إصدار آخر قبل أن يدخل المخزن
        const response = await fetch(new Request(url, { cache: 'reload', integrity }));
        if (!response.ok) throw new Error(`${response.status} ${path}`);
        await cache.put(url, response);
      }));
    } catch (error) {
      await caches.delete(CACHE); // الإصدار العامل يبقى كما هو
      throw error;
    }
    // عامل النسخة السابقة قد يخزّن صفحة جديدة بلا ملفاتها، فنحل محله فور اكتمال التنزيل
    if ((await caches.keys()).some((key) => key.startsWith('todo-cache-'))) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => OWN.test(key) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
    if (path === '' || path === 'index.html') event.respondWith(shell(request));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
  })());
});

// الواجهة من المخزن دائماً، فلا يستبدلها رد فاشل من الشبكة
async function shell(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(SHELL)) ?? fetch(request);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [client] = await self.clients.matchAll({ type: 'window' });
    return client ? client.focus() : self.clients.openWindow('./');
  })());
});
