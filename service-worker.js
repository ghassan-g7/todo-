// عامل الخدمة: نسخة كاملة من ملفات التطبيق لكل إصدار.
// القائمة والبصمات أدناه يولّدها tools/precache.mjs؛ لا تعدّلها يدوياً.
/* precache:start */
const VERSION = 'b6e7c59860e8';
const ASSETS = {
  "css/app.css": "sha256-ekhCFxPeiTC2bUYeR6W56GDdYQRXaB2s719EdcdI3Nc=",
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
  "js/core/query.js": "sha256-1b0UMt4IjBTK0g0zOuKDLgxySx8lUhWsJh4EZQw7A2E=",
  "js/core/rank.js": "sha256-OCXiWcTYEQqPeq4NbLkFYwXjh07OA8NciWLIpqoY4uE=",
  "js/core/recurrence.js": "sha256-NAigHnreb1ffsYwU0ifTXbjLj8sLERoizPM0h1q2z/s=",
  "js/core/schema.js": "sha256-bV2oV/rmEt4ASKZoaGWkEq04CyBl0G9mFRAwW14FZNk=",
  "js/core/state.js": "sha256-mtjCgUkJLt1zUkTQKbKevWkFE5lLq9UdZcd1deeBPB8=",
  "js/core/text.js": "sha256-iGC6yJgaIUGw9iQ5rPMHmMKOxQhUIzy4SDSxARU0OiM=",
  "js/data/backup.js": "sha256-1/+dEUKYIBlGUvuth72CV1hA/IW/AIvmzJzD1M62yzw=",
  "js/data/images.js": "sha256-RZTYFNKke0Z+g9beZGoSl7TA7Bf6SocvVr/DJlhPTww=",
  "js/data/legacy.js": "sha256-jEHjBa2XuMPKfq2vxwFf6EEp1PTRzSWUOM3CwYYOF84=",
  "js/data/store.js": "sha256-8nuh+7MdbfUWMvObB01eW/KaTcbRu7nOWu0jhd1mdjY=",
  "js/main.js": "sha256-BSLdy9sqAdPBgxdn/d9/hIquzHssRQTpV3I8rhGjbaI=",
  "js/ui/commands.js": "sha256-4ZlsBPHoyFHioDsLGBTTEwY+R5k+Zgd9JcOCcz5wZlA=",
  "js/ui/ctx.js": "sha256-C9tWoBWrApPJrmgd7uIQtgUai3JCjZXoQNU7jqq501Q=",
  "js/ui/datepicker.js": "sha256-ETCWjohJwZzkyr/6pKNGXTZvm7a3yuslERFUlBWHZI4=",
  "js/ui/details.js": "sha256-7r6yL9WhsReK8EpwHlFDrqcgOHgOnx+Ff/93wk91e1c=",
  "js/ui/dom.js": "sha256-LHj6RjkpRZOBHtXwBbA9YRVJipFECJW398QRRJ40kbE=",
  "js/ui/drag.js": "sha256-kRjcJa26xKxpjVqVN+wVmPdTvBrPFxFhMqdz2UwtTSs=",
  "js/ui/exports.js": "sha256-T5Rrl865JNhNurslwXnOLYiw7gNzBmDZW7LcoiZUghs=",
  "js/ui/overlay.js": "sha256-SE8zW1YGYt8UR3orp+k7mCpHRD7wsLgAVVS1YN+DHfg=",
  "js/ui/pwa.js": "sha256-DBpDa+MH7JmyTDuEHnUSkWk0TeUOJpVq0WlVL7pQcM0=",
  "js/ui/settings.js": "sha256-V+dNaI3xkt01PbI0JTnLIgWYO+mdBdvOETcdJ2M/OVw=",
  "js/ui/transfer.js": "sha256-zrKKSiDOfYj000shvv0vHuLfCIoPADhCwMHES2j2lNo=",
  "js/ui/views/calendar.js": "sha256-g2RGq09t3pl4i3b6r4RES+LFItIVzQB9kKg45THxDP4=",
  "js/ui/views/card.js": "sha256-ZKzGnKhhiV0Q2yK6UVFDEqQ7mbIrfZa1q2K8L3BNe3o=",
  "js/ui/views/day.js": "sha256-SaISLX/dtiu4nX0nq/pk/b5aX9MG8uEYzLY6pMX2UBk=",
  "js/ui/views/inbox.js": "sha256-sBnQ9/r7RKgzERJR+mOx6eaim+wqevBN2PLnQm3Ua9w=",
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
