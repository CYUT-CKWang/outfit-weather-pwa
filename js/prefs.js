// 個人偏好與穿著紀錄（存在 localStorage）
const KEY = 'outfit-prefs';
const HISTORY = 'outfit-history';
const SUGGESTED = 'outfit-suggested';
const KEEP_DAYS = 400; // 保留一年多，季節回顧用

export const DEFAULT_PREFS = {
  useGPS: true,
  city: '臺北市',
  sensitivity: 'normal', // normal | cold | hot
  weekdayOccasion: '休閒',
  weekendOccasion: '休閒',
  commute: 'transit', // scooter | transit | car | walk
  avoidColors: [],
  refGender: 'any', // 參考穿搭照：any | women | men
};

export function loadPrefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch (_) { return { ...DEFAULT_PREFS }; }
}
export function savePrefs(p) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

// 今天要用的場合
export function occasionFor(prefs, date = new Date()) {
  const day = date.getDay();
  return day === 0 || day === 6 ? prefs.weekendOccasion : prefs.weekdayOccasion;
}

// 穿著紀錄：[{ date: 'YYYY-MM-DD', ids: [...] }]
export function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY) || '[]'); } catch (_) { return []; }
}
export function recordWear(date, ids) {
  const h = loadHistory().filter((x) => x.date !== date);
  h.unshift({ date, ids });
  localStorage.setItem(HISTORY, JSON.stringify(h.slice(0, KEEP_DAYS)));
}
export function recentIds(today, days = 2) {
  const cutoff = new Date(today + 'T00:00:00Z');
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  const c = cutoff.toISOString().slice(0, 10);
  return loadHistory().filter((x) => x.date >= c && x.date < today).flatMap((x) => x.ids);
}
export function wornToday(today) {
  return loadHistory().find((x) => x.date === today) || null;
}

// 推薦紀錄：{ 'YYYY-MM-DD': ['組合 key', ...] }（同一天重複推薦只算一次）
export function loadSuggested() {
  try { const v = JSON.parse(localStorage.getItem(SUGGESTED) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  catch (_) { return {}; }
}
export function recordSuggested(date, keys) {
  const all = loadSuggested();
  all[date] = [...new Set([...(all[date] || []), ...keys])];
  const dates = Object.keys(all).sort().reverse().slice(0, KEEP_DAYS);
  localStorage.setItem(SUGGESTED, JSON.stringify(Object.fromEntries(dates.map((d) => [d, all[d]]))));
}

// 備份用：把紀錄一起匯出／還原（只接受格式正確的資料）
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').map((x) => x.slice(0, 100)).slice(0, 20) : []);
export function exportRecords() {
  return { history: loadHistory(), suggested: loadSuggested() };
}
export function importRecords(r) {
  if (!r || typeof r !== 'object') return;
  if (Array.isArray(r.history)) {
    const h = r.history.filter((x) => x && DATE.test(x.date)).map((x) => ({ date: x.date, ids: ids(x.ids) }));
    const merged = new Map([...h, ...loadHistory()].map((x) => [x.date, x]));
    localStorage.setItem(HISTORY, JSON.stringify([...merged.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, KEEP_DAYS)));
  }
  if (r.suggested && typeof r.suggested === 'object') {
    for (const [d, keys] of Object.entries(r.suggested)) if (DATE.test(d)) recordSuggested(d, ids(keys));
  }
}
