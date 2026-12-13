// 個人偏好與穿著紀錄（存在 localStorage）
const KEY = 'outfit-prefs';
const HISTORY = 'outfit-history';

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
  localStorage.setItem(HISTORY, JSON.stringify(h.slice(0, 60)));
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
