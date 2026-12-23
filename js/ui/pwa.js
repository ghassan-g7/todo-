// عامل الخدمة: جاهزية العمل دون اتصال وعرض التحديث في لحظة آمنة.
import { app, notice } from './ctx.js';
import { announce, toast } from './overlay.js';

let registration = null;
let applying = false;
let installPrompt = null;
let lastCheck = 0;

const setOffline = (value) => {
  if (app.ui.pwa.offline === value) return;
  app.ui.pwa.offline = value;
  app.refreshSettings?.();
};

function offer() {
  app.ui.pwa.update = true;
  notice('update', { text: 'تحديث متاح', action: 'تحديث الآن', run: applyUpdate });
}

/** التحديث المنتظر يعني أن كل ملفاته اكتمل تنزيلها. */
function watch(worker, hadController) {
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && hadController) {
      setTimeout(() => { if (registration.waiting) offer(); }, 600);
    }
    if (worker.state === 'activated') {
      if (app.ui.pwa.offline !== 'ready' && !hadController) toast('مهامي جاهز للعمل دون اتصال');
      setOffline('ready');
    }
    if (worker.state === 'redundant' && !registration.active) setOffline('failed');
  });
}

export function applyUpdate() {
  if (!registration?.waiting) { location.reload(); return; }
  applying = true;
  app.savePlace(true);
  announce('يجري التحديث');
  registration.waiting.postMessage('activate');
}

export async function checkForUpdate() {
  if (!registration) { toast('التحديثات غير متاحة في هذا المتصفح', { kind: 'error' }); return; }
  try {
    await registration.update();
    if (registration.waiting) offer();
    else if (!registration.installing) toast('أنت تستخدم أحدث إصدار');
  } catch {
    toast('تعذّر التحقق من التحديث. الإصدار الحالي يعمل كالمعتاد', { kind: 'error' });
  }
}

/** فحص هادئ عند العودة إلى التطبيق، مرة كل ساعة على الأكثر. */
export function quietCheck() {
  if (!registration || Date.now() - lastCheck < 3600000) return;
  lastCheck = Date.now();
  registration.update().catch(() => {});
}

export async function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  app.ui.pwa.install = false;
  app.refreshSettings?.();
}

export async function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; app.ui.pwa.install = true; app.refreshSettings?.(); });
  if (!('serviceWorker' in navigator)) { setOffline('unsupported'); return; }
  const { serviceWorker } = navigator;
  serviceWorker.addEventListener('controllerchange', () => {
    if (applying) { location.reload(); return; }
    if (app.ui.pwa.update) notice('update', { text: 'حُدّث التطبيق في نافذة أخرى', action: 'إعادة التحميل', run: () => { app.savePlace(true); location.reload(); } });
  });
  try {
    const hadController = !!serviceWorker.controller;
    setOffline(hadController ? 'ready' : 'preparing');
    registration = await serviceWorker.register('service-worker.js', { updateViaCache: 'none' });
    lastCheck = Date.now();
    if (registration.waiting && hadController) offer();
    if (registration.installing) watch(registration.installing, hadController);
    else if (registration.active) setOffline('ready');
    registration.addEventListener('updatefound', () => { if (registration.installing) watch(registration.installing, !!serviceWorker.controller); });
  } catch {
    // دون اتصال قد يفشل التسجيل بينما النسخة المخزّنة سليمة
    setOffline(serviceWorker.controller ? 'ready' : 'failed');
  }
}
