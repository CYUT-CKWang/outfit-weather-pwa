import { describeColor } from './color.js';
import { exportRecords, importRecords } from './prefs.js';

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

// 只接受備份檔裡的圖片 data URL，不會去連任何外部網址
const IMG_DATA_URL = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
function dataURLToBlob(url) {
  if (typeof url !== 'string' || !IMG_DATA_URL.test(url)) return null;
  const [head, b64] = url.split(',');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}

// 還原時只保留 App 認得的欄位，型別不對就丟掉
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const strArr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.slice(0, 50)).slice(0, 20) : []);
const HEX = /^#[0-9a-fA-F]{6}$/;
function sanitizeItem(it) {
  return {
    id: str(it.id, 100),
    createdAt: Number(it.createdAt) || Date.now(),
    category: str(it.category, 30), sub: str(it.sub, 50),
    warmth: [1, 2, 3].includes(it.warmth) ? it.warmth : 2,
    seasons: strArr(it.seasons), styles: strArr(it.styles),
    name: str(it.name), brand: str(it.brand, 100), productCode: str(it.productCode, 100), notes: str(it.notes, 2000),
    colors: Array.isArray(it.colors)
      ? it.colors.filter((c) => c && HEX.test(c.hex)).slice(0, 10)
          .map((c) => ({ ...describeColor(c.hex.toLowerCase()), ...(typeof c.ratio === 'number' ? { ratio: c.ratio } : {}) }))
      : [],
  };
}

export async function exportBackup() {
  const items = await listItems();
  const out = [];
  for (const it of items) {
    out.push({ ...it, photo: it.photo ? await blobToDataURL(it.photo) : null });
  }
  return new Blob([JSON.stringify({ app: 'outfit-weather-pwa', version: 1, exportedAt: new Date().toISOString(), items: out, records: exportRecords() })], {
    type: 'application/json',
  });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (!data || !Array.isArray(data.items)) throw new Error('不是有效的備份檔');
  let count = 0;
  for (const it of data.items) {
    if (!it || typeof it.id !== 'string' || !it.id) continue;
    await saveItem({ ...sanitizeItem(it), photo: dataURLToBlob(it.photo) });
    count++;
  }
  importRecords(data.records);
  return count;
}

// 請 Safari 盡量不要清掉本機資料
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (_) {}
  return false;
}
