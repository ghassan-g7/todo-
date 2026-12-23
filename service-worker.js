// عامل الخدمة: نسخة كاملة من ملفات التطبيق لكل إصدار.
// القائمة والبصمات أدناه يولّدها tools/precache.mjs؛ لا تعدّلها يدوياً.
/* precache:start */
const VERSION = 'ef7994655ef6';
const ASSETS = {
  "css/app.css": "sha256-rgJ2A9yJoxCvxA0FCv18PGXagspEDo8BIzbnQNNZmS0=",
  "fonts/readex-pro-arabic.woff2": "sha256-tYFbccSOUTteZesoHdU+XWpVbW2sURpdLNANYohQ1cQ=",
  "fonts/readex-pro-latin.woff2": "sha256-cHTuuYeiU0kGntXHhOIEkEuSj0yHjpw8iNY2wBCBrlI=",
  "icon-180.png": "sha256-XfMH/zQbCbwGP5sxDSPFsxwxMIB6BnwFTa+HK9d1uAE=",
  "icon-192.png": "sha256-kimopDkRjMwVi/YJGqLV7fsvIDzH2O8MwaQ0aUoGNxs=",
  "icon-512-maskable.png": "sha256-33Me/wDMGllUbOK3+n3M9YnZWRDo6uYYZ/+OUYQwN5A=",
  "icon-512.png": "sha256-1WmlPA9ZKo2Ko/WIKJ/dlH505kujJjMa32ofPy9LKao=",
  "index.html": "sha256-c/3qVqEAqNVd0hYzKaKQubjzikyBBdTWMUaupFuTvpM=",
  "js/app/columns.js": "sha256-3sksl4vbj0WlgrOTgX+KJQQw1qvxDR2MLBQ5frFRB8o=",
  "js/app/focus.js": "sha256-Hz/Axy6iAcsuIZ+jRSnbwrFxWqiSetHXdUWQ/iW/7+o=",
  "js/app/organize.js": "sha256-ymefb3HGzyYsxQETBXsuCbwB2SCawWjYYwwRYt6iATk=",
  "js/app/reminders.js": "sha256-tetkgOQu90WkQoi/zWOXIVYHumSbUYnfzehiRMUozRI=",
  "js/app/series.js": "sha256-YRxImi+HSbO+fNL+Zno80v5QolTG7mhkt/PqpBPdylQ=",
  "js/app/tasks.js": "sha256-Hj32KTtVWgJE2IAWDAYVrn3/uyhfkfwrO7WEj4PWZVI=",
  "js/boot.js": "sha256-eWU80L3lFRmTVusmwXupZ2zPaIDtI1gQxaD04bDR+3c=",
  "js/core/dates.js": "sha256-gVWSC7hL8z16W+y2D8JI2d53tZAUfOserw316niCUxs=",
  "js/core/ids.js": "sha256-2i31lBhIftnZcCzahf4t5qLj5tRclLhCKw//ldde2vI=",
  "js/core/query.js": "sha256-+T/hqgyHYn3MpG/K+KNPMbfe6jzSwNX+nobS/M9rmWo=",
  "js/core/rank.js": "sha256-OCXiWcTYEQqPeq4NbLkFYwXjh07OA8NciWLIpqoY4uE=",
  "js/core/recurrence.js": "sha256-NAigHnreb1ffsYwU0ifTXbjLj8sLERoizPM0h1q2z/s=",
  "js/core/schema.js": "sha256-bV2oV/rmEt4ASKZoaGWkEq04CyBl0G9mFRAwW14FZNk=",
  "js/core/state.js": "sha256-YPqCEtwST0TnPq20/HlwL6zXmT/dYmFbYKSEks8nhQM=",
  "js/core/text.js": "sha256-iGC6yJgaIUGw9iQ5rPMHmMKOxQhUIzy4SDSxARU0OiM=",
  "js/data/backup.js": "sha256-1/+dEUKYIBlGUvuth72CV1hA/IW/AIvmzJzD1M62yzw=",
  "js/data/images.js": "sha256-RZTYFNKke0Z+g9beZGoSl7TA7Bf6SocvVr/DJlhPTww=",
  "js/data/legacy.js": "sha256-jEHjBa2XuMPKfq2vxwFf6EEp1PTRzSWUOM3CwYYOF84=",
  "js/data/store.js": "sha256-garBvgM9e9qfLsI8Z27Dh5OgV9/7Q+UnBrdvHVht9Og=",
  "js/main.js": "sha256-OzkQQq6O0RQNXGATMnOLc3f9kB5NolnA6X78jGWI2oA=",
  "js/ui/commands.js": "sha256-AUtAZxN8ALDMTkDSyk3gW9NatMvd9eQClpUiLNN6XuU=",
  "js/ui/ctx.js": "sha256-ecDL1ci+lm/wU84EcryHTxjK3XV7MAJVlzdJM+QiWYw=",
  "js/ui/datepicker.js": "sha256-ETCWjohJwZzkyr/6pKNGXTZvm7a3yuslERFUlBWHZI4=",
  "js/ui/details.js": "sha256-7r6yL9WhsReK8EpwHlFDrqcgOHgOnx+Ff/93wk91e1c=",
  "js/ui/dom.js": "sha256-xEDWIT0D75y7e1SaG0LcdX/nM/XrUW/1yk8SCTiY11E=",
  "js/ui/drag.js": "sha256-kRjcJa26xKxpjVqVN+wVmPdTvBrPFxFhMqdz2UwtTSs=",
  "js/ui/exports.js": "sha256-T5Rrl865JNhNurslwXnOLYiw7gNzBmDZW7LcoiZUghs=",
  "js/ui/overlay.js": "sha256-d8KlGYawcJlXNS45Rf/f9nDflMF9SeQ6ndD3L+CEUTM=",
  "js/ui/pwa.js": "sha256-EkvA1Sq3K/vHT9XTxm5f+ZHQcRRvsTR7A7wJJfFAd3I=",
  "js/ui/settings.js": "sha256-V+dNaI3xkt01PbI0JTnLIgWYO+mdBdvOETcdJ2M/OVw=",
  "js/ui/transfer.js": "sha256-9o1e+ZO1Ots+TxPw8CXV0/suQgtgdO+Qrh/kxWko8qs=",
  "js/ui/views/calendar.js": "sha256-atMo1x6ULR5xUKzo5GipOed4+Geendk/keKxuNCgB30=",
  "js/ui/views/card.js": "sha256-ZKzGnKhhiV0Q2yK6UVFDEqQ7mbIrfZa1q2K8L3BNe3o=",
  "js/ui/views/day.js": "sha256-yqRx0zOjP3H6LaPfwqlh8n1moBdLf9fgqkIeYKSXL6c=",
  "js/ui/views/inbox.js": "sha256-leLSjTd+fF84bAQ1giYJeGj7I+y1iRDS2AhnwkDY6QM=",
  "js/ui/views/search.js": "sha256-w+LcV/aGZvho1xS82zvhcXO3vcmgkEkbphM8iGxaWsM=",
  "js/ui/views/stats.js": "sha256-04j4svRlhrZa3EajJqv68kbyZPP2la2ZfoEAyrXuaWQ=",
  "js/ui/views/stored.js": "sha256-7vgCewJmxu/dLBoCnj3ywq38SyuIdsgbJgKcnlj95yE=",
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
