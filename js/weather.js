// 天氣：Open-Meteo 免費 API（不需金鑰）。位置用 iPhone 定位，失敗就用設定裡選的城市。

export const TW_CITIES = {
  基隆市: [25.128, 121.739], 臺北市: [25.033, 121.565], 新北市: [25.012, 121.465], 桃園市: [24.993, 121.301],
  新竹市: [24.804, 120.971], 新竹縣: [24.839, 121.018], 苗栗縣: [24.560, 120.821], 臺中市: [24.148, 120.674],
  彰化縣: [24.080, 120.538], 南投縣: [23.910, 120.684], 雲林縣: [23.709, 120.431], 嘉義市: [23.480, 120.449],
  嘉義縣: [23.452, 120.256], 臺南市: [22.999, 120.227], 高雄市: [22.627, 120.301], 屏東縣: [22.669, 120.486],
  宜蘭縣: [24.702, 121.738], 花蓮縣: [23.977, 121.604], 臺東縣: [22.756, 121.144], 澎湖縣: [23.571, 119.579],
  金門縣: [24.432, 118.317], 連江縣: [26.160, 119.951],
};

// WMO 天氣代碼 → 中文
const WMO = {
  0: '晴朗', 1: '大致晴朗', 2: '多雲', 3: '陰天', 45: '有霧', 48: '有霧',
  51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '凍雨', 57: '凍雨',
  61: '小雨', 63: '下雨', 65: '大雨', 66: '凍雨', 67: '凍雨',
  71: '小雪', 73: '下雪', 75: '大雪', 77: '下雪', 80: '陣雨', 81: '陣雨', 82: '強陣雨',
  85: '陣雪', 86: '陣雪', 95: '雷雨', 96: '雷雨', 99: '雷雨',
};
export const weatherText = (code) => WMO[code] || '—';
export const weatherIcon = (code) =>
  code === 0 || code === 1 ? '☀️' : code === 2 ? '⛅' : code === 3 ? '☁️' : code <= 48 ? '🌫️' : code >= 95 ? '⛈️' : code >= 71 && code <= 86 && code !== 80 && code !== 81 && code !== 82 ? '❄️' : '🌧️';

function getPosition(timeout = 8000) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      reject,
      { enableHighAccuracy: false, timeout, maximumAge: 30 * 60 * 1000 }
    );
  });
}

// 找最近的縣市名稱（顯示用）
export function nearestCity(lat, lon) {
  let best = null, bd = Infinity;
  for (const [name, [a, b]] of Object.entries(TW_CITIES)) {
    const d = (a - lat) ** 2 + (b - lon) ** 2;
    if (d < bd) { bd = d; best = name; }
  }
  return bd < 1 ? best : null;
}

export async function resolveLocation(prefs) {
  if (prefs.useGPS !== false) {
    try {
      const [lat, lon] = await getPosition();
      return { lat, lon, label: nearestCity(lat, lon) || '目前位置', source: 'gps' };
    } catch (_) { /* 使用者拒絕或逾時 → 用城市 */ }
  }
  const city = prefs.city && TW_CITIES[prefs.city] ? prefs.city : '臺北市';
  const [lat, lon] = TW_CITIES[city];
  return { lat, lon, label: city, source: 'city' };
}

export async function fetchWeather({ lat, lon }) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lon.toFixed(2), // 只送到約 1 公里精度，保護位置隱私 timezone: 'Asia/Taipei', forecast_days: '1',
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
    daily: 'temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code,uv_index_max',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error('天氣服務暫時無法連線');
  const j = await res.json();
  const d = j.daily;
  return normalizeWeather({
    tNow: j.current.temperature_2m, feelsNow: j.current.apparent_temperature, wind: j.current.wind_speed_10m,
    tMax: d.temperature_2m_max[0], tMin: d.temperature_2m_min[0],
    feelsMax: d.apparent_temperature_max[0], feelsMin: d.apparent_temperature_min[0],
    rainProb: d.precipitation_probability_max[0] ?? 0, code: d.weather_code[0], uv: d.uv_index_max[0],
  });
}

// 也給手動輸入或測試用
export function normalizeWeather(w) {
  const out = { ...w };
  out.text = weatherText(w.code);
  out.icon = weatherIcon(w.code);
  out.rainy = (w.rainProb ?? 0) >= 50 || (w.code >= 51 && w.code <= 82) || w.code >= 95;
  // 穿衣用的「代表體感溫度」：白天主要活動時段，偏向最高與最低的中間偏低
  const hi = w.feelsMax ?? w.tMax, lo = w.feelsMin ?? w.tMin;
  out.dressTemp = Math.round((hi * 0.6 + lo * 0.4) * 10) / 10;
  out.swing = Math.round((w.tMax - w.tMin) * 10) / 10;
  return out;
}

const CACHE_KEY = 'weather-cache';
export async function getTodayWeather(prefs, { force = false } = {}) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (c && c.date === today && Date.now() - c.at < 60 * 60 * 1000) return c.data;
    } catch (_) {}
  }
  const loc = await resolveLocation(prefs);
  const weather = await fetchWeather(loc);
  const data = { ...weather, location: loc.label };
  localStorage.setItem(CACHE_KEY, JSON.stringify({ date: today, at: Date.now(), data }));
  return data;
}
