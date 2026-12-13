// 「今日」頁：天氣、節日、3 套穿搭、語音播報
import { listItems } from './db.js';
import { getTodayWeather } from './weather.js';
import { getFestival, upcomingFestival } from './festivals.js';
import { recommend, speechText, itemName } from './recommend.js';
import { loadPrefs, occasionFor, recentIds, recordWear, wornToday, recordSuggested } from './prefs.js';
import { comboKey, recapBanner } from './recap.js';
import { categoryIcon } from './icons.js';
import { refPanel } from './inspo.js';

const $ = (s, r = document) => r.querySelector(s);
const todayStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
let shownIds = [];
let urls = [];
let lastSpeech = '';

// 人體模型：每個單品放在身上對應的位置（x、y 是中心點，w 是寬度，都用模型的百分比）
const has = (it, ...w) => w.some((x) => (it.sub || '').includes(x) || (it.name || '').includes(x));
const SPOTS = {
  hat: { x: 50, y: 7, w: 26 },
  face: { x: 80, y: 8, w: 17 }, // 眼鏡、耳環
  scarf: { x: 50, y: 19, w: 22 },
  neck: { x: 80, y: 19, w: 17 }, // 項鍊
  outer: { x: 24, y: 33, w: 34 },
  topWithOuter: { x: 62, y: 33, w: 36 },
  top: { x: 50, y: 33, w: 40 },
  dress: { x: 50, y: 44, w: 42 },
  wrist: { x: 86, y: 48, w: 17 }, // 手錶、手鍊
  belt: { x: 50, y: 49, w: 22 },
  bag: { x: 15, y: 55, w: 26 },
  bottom: { x: 50, y: 67, w: 40 },
  shoes: { x: 50, y: 91, w: 30 },
};
function accSpot(it) {
  if (has(it, '眼鏡', '墨鏡', '耳環', '髮')) return 'face';
  if (has(it, '項鍊', '領帶', '領巾', '飾品')) return 'neck';
  if (has(it, '皮帶', '腰帶')) return 'belt';
  return 'wrist';
}
function placements(o) {
  const list = [];
  const put = (it, spot, label) => it && list.push({ it, spot: SPOTS[spot], label });
  put(o.hat, 'hat', '帽子');
  put(o.scarf, 'scarf', '圍巾');
  put(o.outer, 'outer', '外套');
  put(o.top, o.outer ? 'topWithOuter' : 'top', '上衣');
  put(o.dress, 'dress', '洋裝');
  put(o.bottom, 'bottom', '下身');
  put(o.shoes, 'shoes', '鞋子');
  put(o.bag, 'bag', '包包');
  if (o.acc) put(o.acc, accSpot(o.acc), '配件');
  return list;
}
// 簡單的人形剪影（SVG，viewBox 100 x 200）
const FIGURE = 'M50 4 a10 10 0 1 1 -0.01 0 Z M44 24 L56 24 L57 28 L72 31 Q78 33 80 40 L88 92 L82 94 L72 50 L68 92 L66 120 L62 192 L53 192 L51 122 L49 122 L47 192 L38 192 L34 120 L32 92 L28 50 L18 94 L12 92 L20 40 Q22 33 28 31 L43 28 Z';
function figureSvg() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 200');
  svg.setAttribute('class', 'figure');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', FIGURE);
  svg.append(p);
  return svg;
}

// 點單品放大
function zoom(it, label) {
  let dlg = document.getElementById('zoom');
  if (!dlg) {
    dlg = h('dialog', { id: 'zoom', class: 'zoom' });
    dlg.addEventListener('click', () => dlg.close());
    document.body.append(dlg);
  }
  let big;
  if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); big = h('img', { src: u, alt: itemName(it) || label }); }
  else big = h('div', { class: 'noimg gen' }, categoryIcon(it.category, (it.colors[0] || {}).hex, `${it.sub || ''}${it.name || ''}`));
  dlg.replaceChildren(
    h('div', { class: 'zoom-box' }, big,
      h('div', { class: 'zoom-name' }, itemName(it) || label),
      h('div', { class: 'zoom-sub' }, [label, it.brand].filter(Boolean).join('・')),
      h('button', { class: 'btn', type: 'button' }, '關閉')));
  dlg.showModal();
}

function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v != null && v !== false) n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
  return n;
}

export function speak(text) {
  if (!('speechSynthesis' in window) || !text) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-TW';
  u.rate = 1;
  const v = speechSynthesis.getVoices().find((x) => x.lang === 'zh-TW');
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return true;
}

export async function renderToday({ force = false, reshuffle = false } = {}) {
  const root = $('#today');
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  root.innerHTML = '<p class="loading">取得天氣中…</p>';
  const prefs = loadPrefs();
  const date = new Date();
  const today = todayStr();

  let weather;
  try {
    weather = await getTodayWeather(prefs, { force });
  } catch (e) {
    root.innerHTML = '';
    root.append(h('div', { class: 'placeholder-card' }, h('h2', {}, '拿不到天氣'), h('p', {}, '請確認有網路，或到「設定」選擇所在城市。'),
      h('button', { class: 'btn', onclick: () => renderToday({ force: true }) }, '重試')));
    return null;
  }

  const festival = getFestival(today);
  const soon = festival ? null : upcomingFestival(today, 5);
  const wardrobe = await listItems();
  const recent = recentIds(today);
  if (reshuffle) recent.push(...shownIds);
  const result = recommend(wardrobe, weather, {
    prefs: { ...prefs, occasion: occasionFor(prefs, date) }, festival, date, recentIds: recent,
  });
  shownIds = result.outfits.flatMap((o) => [o.top, o.bottom, o.dress].filter(Boolean).map((i) => i.id));
  lastSpeech = speechText(weather, result.outfits, festival);
  recordSuggested(today, result.outfits.map(comboKey).filter(Boolean));

  root.innerHTML = '';
  // 天氣卡
  root.append(
    h('div', { class: 'weather-card' },
      h('div', { class: 'w-icon' }, weather.icon),
      h('div', { class: 'w-main' },
        h('div', { class: 'w-temp' }, `${Math.round(weather.tMin)}–${Math.round(weather.tMax)}°`),
        h('div', { class: 'w-sub' }, `${weather.location}・${weather.text}・體感 ${Math.round(weather.feelsMin ?? weather.tMin)}–${Math.round(weather.feelsMax ?? weather.tMax)}°`),
        h('div', { class: 'w-sub' }, `降雨 ${weather.rainProb ?? 0}%${weather.uv != null ? `・紫外線 ${Math.round(weather.uv)}` : ''}`)),
      h('div', { class: 'w-actions' },
        h('button', { class: 'icon-btn', 'aria-label': '播報', onclick: () => speak(lastSpeech) }, '🔊'),
        h('button', { class: 'icon-btn', 'aria-label': '重新整理', onclick: () => renderToday({ force: true }) }, '↻')))
  );
  root.append(recapBanner(today));
  if (festival) root.append(h('div', { class: 'fest' }, `🎉 ${festival.when === 'soon' ? '明天是' : '今天是'}${festival.name}：${festival.tip}`));
  else if (soon) root.append(h('div', { class: 'fest soft' }, `📅 再 ${soon.inDays} 天是${soon.name}`));

  if (!result.outfits.length) {
    root.append(h('div', { class: 'placeholder-card' }, h('h2', {}, '衣服還不夠組成穿搭'),
      h('p', {}, `至少需要：${result.missing.join('、') || '上衣和下身'}。到「衣櫃」新增吧！`)));
    return { weather, result, speech: lastSpeech };
  }
  if (result.missing.length) root.append(h('p', { class: 'hint pad' }, `衣櫃缺少：${result.missing.join('、')}，推薦可能不夠完整`));

  const worn = wornToday(today);
  const usedRefs = new Set(); // 三套的參考照不要重複
  result.outfits.forEach((o, idx) => {
    const ids = o.items.map((i) => i.id);
    const isWorn = worn && worn.ids.join() === ids.join();
    const body = h('div', { class: 'body' }, figureSvg(), placements(o).map(({ it, spot, label }) => {
      let img;
      if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); img = h('img', { src: u, alt: itemName(it) || label }); }
      else img = h('div', { class: 'noimg gen' }, categoryIcon(it.category, (it.colors[0] || {}).hex, `${it.sub || ''}${it.name || ''}`));
      return h('button', { type: 'button', class: 'spot', title: itemName(it) || label, 'aria-label': `放大 ${itemName(it) || label}`,
        style: `left:${spot.x}%;top:${spot.y}%;width:${spot.w}%`, onclick: () => zoom(it, label) }, img);
    }));
    root.append(
      h('div', { class: 'outfit' },
        h('div', { class: 'outfit-head' }, h('span', { class: 'badge' }, `${idx + 1}`), h('strong', {}, o.label)),
        h('div', { class: 'outfit-grid' }, body, refPanel(o, usedRefs)),
        h('ul', { class: 'reasons' }, o.reasons.map((r) => h('li', {}, r))),
        h('button', { class: 'btn' + (isWorn ? ' primary' : ''), onclick: (e) => {
          recordWear(today, ids);
          renderToday();
        } }, isWorn ? '✓ 今天穿這套' : '今天穿這套'))
    );
  });
  root.append(h('button', { class: 'btn wide', onclick: () => renderToday({ reshuffle: true }) }, '🔄 換一批'));
  return { weather, result, speech: lastSpeech };
}
