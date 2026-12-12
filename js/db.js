// 衣櫃資料庫：全部存在 iPhone 本機的 IndexedDB，不上傳任何伺服器。
const DB_NAME = 'outfit-wardrobe';
const DB_VERSION = 1;
const STORE = 'items';

let dbPromise;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('category', 'category');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const result = fn(store);
        t.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

export function newId() {
  return (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const saveItem = (item) => tx('readwrite', (s) => s.put({ ...item, updatedAt: Date.now() }));
export const deleteItem = (id) => tx('readwrite', (s) => s.delete(id));
export const getItem = (id) => tx('readonly', (s) => s.get(id));
export async function listItems() {
  const items = await tx('readonly', (s) => s.getAll());
  return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

// ---- 備份 / 還原（照片轉成 base64 一起存進 JSON） ----
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function dataURLToBlob(url) {
  const res = await fetch(url);
  return res.blob();
}

export async function exportBackup() {
  const items = await listItems();
  const out = [];
  for (const it of items) {
    out.push({ ...it, photo: it.photo ? await blobToDataURL(it.photo) : null });
  }
  return new Blob([JSON.stringify({ app: 'outfit-weather-pwa', version: 1, exportedAt: new Date().toISOString(), items: out })], {
    type: 'application/json',
  });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (!data || !Array.isArray(data.items)) throw new Error('不是有效的備份檔');
  let count = 0;
  for (const it of data.items) {
    if (!it.id) continue;
    await saveItem({ ...it, photo: it.photo ? await dataURLToBlob(it.photo) : null });
    count++;
  }
  return count;
}

// 請 Safari 盡量不要清掉本機資料
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (_) {}
  return false;
}
