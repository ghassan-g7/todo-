// عامل الخدمة: نسخة كاملة من ملفات التطبيق لكل إصدار.
// القائمة والبصمات أدناه يولّدها tools/precache.mjs؛ لا تعدّلها يدوياً.
/* precache:start */
const VERSION = '9ed207bd7854';
const ASSETS = {
  "css/app.css": "sha256-KiTocWZ4DzVamY3X+ydfPlfT1F4IGqxM1n88vLhUxxs=",
  "fonts/readex-pro-arabic.woff2": "sha256-tYFbccSOUTteZesoHdU+XWpVbW2sURpdLNANYohQ1cQ=",
  "fonts/readex-pro-latin.woff2": "sha256-cHTuuYeiU0kGntXHhOIEkEuSj0yHjpw8iNY2wBCBrlI=",
  "index.html": "sha256-ei6/jsD5tjWmtyr3v5Z/IQHF/Z0RlMDv56n2601Dx5s=",
  "js/app/columns.js": "sha256-HD6LTxuGLxg6wKU9omCZDrMpS/DrA6ylxSUkrL1rToY=",
  "js/app/focus.js": "sha256-lI1Kng5gv1n33lbFxH1XSKoDMDT6OCkKuD0+hzvF6hQ=",
  "js/app/organize.js": "sha256-ctRAaVVSxlSgMCwSg0JHEHu5xzExCGACWL5d/BIh/D4=",
  "js/app/reminders.js": "sha256-tetkgOQu90WkQoi/zWOXIVYHumSbUYnfzehiRMUozRI=",
  "js/app/series.js": "sha256-ztXPP8GM0aiqtn2VcQ41rqiVmL9MWs6eaaxAnFlfeUk=",
  "js/app/tasks.js": "sha256-2dl8uglXhPRBBmQYLviMQUl9EbmIGD0QB71xS5DcMEo=",
  "js/boot.js": "sha256-1wUfrIi5TI7A/7UIiy23hRXoUkl76LeFUzB847kXzB8=",
  "js/core/dates.js": "sha256-PQXp80fHwZNzT30CBp2/NuJM3ixy1BZKV8IO/F9ZvTg=",
  "js/core/i18n.js": "sha256-d6qcmACAVTi2U+29hzhivodXXsnwTP6GRVj8nkseVTo=",
  "js/core/ids.js": "sha256-2i31lBhIftnZcCzahf4t5qLj5tRclLhCKw//ldde2vI=",
  "js/core/query.js": "sha256-xVGKtSpt3uuFx91e8FFb5y0G5Xy9UU4oKF8v/GBtqus=",
  "js/core/rank.js": "sha256-OCXiWcTYEQqPeq4NbLkFYwXjh07OA8NciWLIpqoY4uE=",
  "js/core/recurrence.js": "sha256-ULncgXQGGo3KqluRCEYOuv7CtS2sD9YmB3JiDsV0tKI=",
  "js/core/schema.js": "sha256-bCOAms5yoq39GwiwkFdmN/fOlvtTfzmOocrmKfOu7EY=",
  "js/core/state.js": "sha256-/HzYV17TK4y1NN9LBxB6QYuhtoFqcqo16XEVmgauUXs=",
  "js/core/text.js": "sha256-7+nzbqvAnPLJudTmJ3g6L3oCXwPfA7EtUzOvuz+U4s8=",
  "js/data/backup.js": "sha256-kLrDoXj4z4pNFnbFMRciDJZ2zVVJ7FKnfSiMNkHfy6k=",
  "js/data/images.js": "sha256-p5zl7BkehH7hK9+senhMsp0yBASY4ksNro1KPv33cdk=",
  "js/data/legacy.js": "sha256-jEHjBa2XuMPKfq2vxwFf6EEp1PTRzSWUOM3CwYYOF84=",
  "js/data/store.js": "sha256-1RPXRE6GUUBH4tR7aYvkJ9cQ6y7pVRXsnI3qGgPCpwg=",
  "js/data/upgrade.js": "sha256-vonpTasYM6k9EsRdBzgQjKKC/1j4IFxGYRLrkSGGONU=",
  "js/i18n/ar.js": "sha256-a0dRVS2RsyPgMkR7NhfcxfElHFhGcWHiRxTJ5PdUFEA=",
  "js/i18n/en.js": "sha256-bc/Qm+b6PazNk0zOfK0CjlQcU8W20ezPsDTjwHiUzvg=",
  "js/main.js": "sha256-MflVyivt8UoDuPnnzMc2KkVmjQq5TeIba8aKJ+g81FQ=",
  "js/ui/commands.js": "sha256-Cvq7rLMrLyxjABwlIAXmODD+F+NBumuBt0DdpXX7ecs=",
  "js/ui/ctx.js": "sha256-FhPaWfQ4RpvPmrCWw3/f9ZsvGddvEA+a8UUVtHK5bY8=",
  "js/ui/datepicker.js": "sha256-kf0heCR3OTaFQsL+wpaI6RaCNWkedkjP1d303mtRva8=",
  "js/ui/details.js": "sha256-4WQ2dbByj/c2IqBj2YS2nyB2XwtK/QmYHI8pb4SG2F8=",
  "js/ui/dom.js": "sha256-doxetodxgq136nnIeWCJiDKIr32fRWF89a+s+NcVdTI=",
  "js/ui/drag.js": "sha256-9htH7wjbWDw2HAXuBJnxN4HUjNJlPP4hqcqWnZAzd5E=",
  "js/ui/exports.js": "sha256-xGvoFIsqXxIBsX6Up+8Tm7Gws5uOeKNKR9P9CIKZBIw=",
  "js/ui/overlay.js": "sha256-MBNvwiPPtMR36804rNAJkmTJYeIVS4IdgC7ZX7HoBj8=",
  "js/ui/pwa.js": "sha256-sIWXNlbCXoIGZYrZfAd6vCCcVqD/isswxyyiG+Rim/M=",
  "js/ui/settings.js": "sha256-MzRj/FLEmVWIysUVCOUPKRIU5elB/lfPdBqyMpOr4bQ=",
  "js/ui/transfer.js": "sha256-OtOs9+uP5P6x/96IraYxvGctNn7qWswlWiMggn92poo=",
  "js/ui/views/calendar.js": "sha256-CzuibxZ7vwWdPqhKOGxQzEWp3w8MiwxYnYQZ2Cu1WHU=",
  "js/ui/views/card.js": "sha256-9yEIs7Dq0gwICW8biV5M2KEbH9kPPO3L1uF454XZ2yA=",
  "js/ui/views/day.js": "sha256-jE5t2eAzAkmHraRgChr552IzJvBynChl87CkmdbepGs=",
  "js/ui/views/inbox.js": "sha256-ncO8bEjoHMMUzkBMIGo08ddkBFHGmqwgbOoi7/GhDQw=",
  "js/ui/views/search.js": "sha256-SZFONXcG+EDs8qqUSSZBhWX+KhE4BGNigo8mt7rgAns=",
  "js/ui/views/stats.js": "sha256-O83XZ3VSRfPrI5CloBkeBPqMpao7cB4d69wY0s7jXc8=",
  "js/ui/views/stored.js": "sha256-8e8LgJHTgINq5fTX1uCGChwoUaAjThcCtHVAXz16huA=",
  "mahami-cards-180.png": "sha256-Tw7k6svpmSxAm9q8ctKcnlv1PWxoWeC3isSicZ9cqaY=",
  "mahami-cards-192.png": "sha256-xadQeGDajtp1TQgH8bGBLKGc2nH516FVZbM460/2y5I=",
  "mahami-cards-512-maskable.png": "sha256-xPPOkbuSMUb0NXDxUhgZwuuT5W5xW0jApxJCTqBQ74E=",
  "mahami-cards-512.png": "sha256-9vvGDkT8rK2zeN4K/eI1SoAYmCCq6hWqId/i6uxZXG0=",
  "manifest.json": "sha256-hNHybRxJHXzbPCmeASzFvfN6EKwkFWeEbsEW5wr2iOk="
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
