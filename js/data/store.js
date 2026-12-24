// التخزين المحلي. كل تعديل معاملة IndexedDB واحدة، ولا تتغير الذاكرة إلا بعد نجاحها.
import { upgradeDatabase } from './upgrade.js';
import { DEFAULT_COLUMNS, DEFAULT_PREFS, MEMORY_STORES, SCHEMA_VERSION, STORES } from '../core/schema.js';
import { byTime, Mutation, revert, State } from '../core/state.js';

export class SaveError extends Error {
  constructor(cause) { super(cause?.message ?? 'save failed', { cause }); this.name = 'SaveError'; }
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error ?? new DOMException('aborted', 'AbortError'));
});
const result = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export class Store {
  constructor(name = 'mahami') {
    this.name = name;
    this.state = new State();
    this.rev = 0;
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.db = null;
    this.channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(`${name}-sync`) : null;
    if (this.channel) this.channel.onmessage = (e) => { if (e.data.rev > this.rev) this.refresh(); };
  }

  async open() {
    this.db ??= await new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, SCHEMA_VERSION);
      req.onupgradeneeded = (event) => {
        if (event.oldVersion === 1) {
          upgradeDatabase(req.transaction);
          return;
        }
        const db = req.result;
        for (const store of STORES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
        const events = req.transaction.objectStore('events');
        events.createIndex('task', 'taskId');
        events.createIndex('type', 'type');
        // الأعمدة الافتراضية ضمن معاملة الإنشاء نفسها، فلا تتكرر مع نافذتين
        for (const column of DEFAULT_COLUMNS) req.transaction.objectStore('columns').put({ ...column, createdAt: '' });
        req.transaction.objectStore('meta').put({ id: 'rev', value: 1 });
        req.transaction.objectStore('meta').put({ ...DEFAULT_PREFS });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
    this.db.onversionchange = () => { this.db?.close(); this.db = null; };
    this.db.onclose = () => { this.db = null; };
    await this.#load();
  }

  async #load() {
    const tx = this.db.transaction([...MEMORY_STORES, 'events']);
    const finished = done(tx);
    const reads = MEMORY_STORES.map((s) => result(tx.objectStore(s).getAll()));
    const moves = result(tx.objectStore('events').index('type').getAll('move'));
    const rows = await Promise.all(reads);
    const data = Object.fromEntries(MEMORY_STORES.map((s, i) => [s, rows[i]]));
    data.events = await moves;
    await finished;
    this.state.load(data);
    this.rev = this.state.meta.get('rev')?.value ?? 0;
  }

  #enqueue(job) {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }

  /** يعيد القراءة إن غيّرت نافذة أخرى البيانات. */
  refresh() {
    return this.#enqueue(async () => {
      if (!this.db) await this.open();
      const row = await result(this.db.transaction('meta').objectStore('meta').get('rev'));
      if ((row?.value ?? 0) === this.rev) return;
      await this.#load();
      this.#emit({ external: true });
    });
  }

  #emit(info) { for (const fn of this.listeners) fn(info); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /**
   * ينفّذ fn على أحدث نسخة ويحفظ تغييراتها دفعة واحدة.
   * إن سبقتنا نافذة أخرى نعيد القراءة ثم نعيد التنفيذ، فلا تُكتب نسخة قديمة فوق أحدث منها.
   */
  mutate(fn, { silent = false } = {}) {
    return this.#enqueue(async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        // الاتصال قبل الحساب: إعادة الفتح تعيد القراءة، ويجب أن تُحسب التغييرات على النسخة الأحدث
        try { if (!this.db) await this.open(); } catch (error) { throw new SaveError(error); }
        const t = new Mutation(this.state);
        const value = fn(t);
        const changes = t.list;
        if (!changes.length && !t.purged.size) return { value, op: null };
        let saved;
        try {
          saved = await this.#write(changes, t.purged);
        } catch (error) {
          throw new SaveError(error);
        }
        if (saved) {
          this.state.apply(changes);
          if (t.purged.size) this.state.forgetMovesOf(t.purged);
          this.rev = saved;
          this.state.meta.set('rev', { id: 'rev', value: saved });
          this.channel?.postMessage({ rev: saved });
          if (!silent) this.#emit({ stores: new Set(changes.map((c) => c.store)) });
          return { value, op: { id: t.opId, at: t.iso, changes } };
        }
        await this.#load();
      }
      throw new SaveError(new Error('busy'));
    });
  }

  undo(op) { return this.mutate((t) => revert(t, op)); }

  async #write(changes, purged) {
    const names = new Set(['meta', ...changes.map((c) => c.store)]);
    if (purged.size) names.add('events');
    const tx = this.db.transaction([...names], 'readwrite', { durability: 'strict' });
    const finished = done(tx);
    finished.catch(() => {});
    const current = (await result(tx.objectStore('meta').get('rev')))?.value ?? 0;
    if (current !== this.rev) { tx.abort(); return 0; }
    try {
      for (const { store, id, after } of changes) {
        if (after) tx.objectStore(store).put(after); else tx.objectStore(store).delete(id);
      }
      for (const taskId of purged) {
        const req = tx.objectStore('events').index('task').openKeyCursor(taskId);
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          tx.objectStore('events').delete(cursor.primaryKey);
          cursor.continue();
        };
      }
      tx.objectStore('meta').put({ id: 'rev', value: current + 1 });
    } catch (error) {
      try { tx.abort(); } catch { /* أُلغيت من قبل */ }
      throw error;
    }
    await finished;
    return current + 1;
  }

  async read(store, id) {
    if (!this.db) await this.open();
    return result(this.db.transaction(store).objectStore(store).get(id));
  }

  async eventsOf(taskId) {
    if (!this.db) await this.open();
    const rows = await result(this.db.transaction('events').objectStore('events').index('task').getAll(taskId));
    return rows.filter((e) => !e.undone).sort(byTime);
  }

  /** نسخة متسقة من كل المخازن، من القرص مباشرة. */
  async dump() {
    if (!this.db) await this.open();
    const tx = this.db.transaction(STORES);
    const rows = await Promise.all(STORES.map((s) => result(tx.objectStore(s).getAll())));
    return Object.fromEntries(STORES.map((s, i) => [s, rows[i]]));
  }

  /** استبدال كامل في معاملة واحدة: ينجح كله أو تبقى البيانات الحالية. */
  replaceAll(data) {
    return this.#enqueue(async () => {
      try {
        if (!this.db) await this.open();
        const tx = this.db.transaction(STORES, 'readwrite', { durability: 'strict' });
        const finished = done(tx);
        finished.catch(() => {});
        const current = (await result(tx.objectStore('meta').get('rev')))?.value ?? 0;
        try {
          for (const store of STORES) {
            tx.objectStore(store).clear();
            for (const rec of data[store] ?? []) if (!(store === 'meta' && rec.id === 'rev')) tx.objectStore(store).put(rec);
          }
          tx.objectStore('meta').put({ id: 'rev', value: current + 1 });
        } catch (error) {
          try { tx.abort(); } catch { /* أُلغيت من قبل */ }
          throw error;
        }
        await finished;
      } catch (error) {
        throw new SaveError(error);
      }
      await this.#load();
      this.channel?.postMessage({ rev: this.rev });
      this.#emit({ replaced: true });
    });
  }
}
