// صور الأغلفة: تُصغّر محلياً وتُخزّن كبايتات، ولا تُرسل إلى أي مكان.
import { newId } from '../core/ids.js';
import { UserError } from '../core/schema.js';
import { num } from '../core/text.js';

const MAX_SIDE = 1280;
const MAX_MB = 40;

export async function prepareImage(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new UserError('error.imageType');
  if (file.size > MAX_MB * 1024 * 1024) throw new UserError('error.imageBig', { size: num(MAX_MB) });
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new UserError('error.imageRead'); }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!blob) throw new UserError('error.imageMake');
  return { id: newId(), type: blob.type, bytes: await blob.arrayBuffer() };
}

export class ImageCache {
  constructor(store, onReady) { this.store = store; this.onReady = onReady; this.urls = new Map(); }

  put(image) {
    const url = URL.createObjectURL(new Blob([image.bytes], { type: image.type }));
    this.urls.set(image.id, url);
    return url;
  }

  /** الرابط إن كان جاهزاً، وإلا يبدأ التحميل ويعيد null. */
  url(id) {
    if (this.urls.has(id)) return this.urls.get(id);
    this.urls.set(id, null);
    this.store.read('images', id).then((image) => {
      if (image) { this.put(image); this.onReady(); }
    }).catch(() => this.urls.delete(id));
    return null;
  }

  clear() {
    for (const url of this.urls.values()) if (url) URL.revokeObjectURL(url);
    this.urls.clear();
  }
}
