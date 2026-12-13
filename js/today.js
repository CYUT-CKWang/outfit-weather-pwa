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

// 依身體位置由上往下排：每一列 = 中間的主要單品 + 右邊的小配件（眼鏡在頭旁、項鍊在脖子旁、手錶在手邊、包包在腰邊）
const BODY = ['head', 'neck', 'upper', 'waist', 'lower', 'feet'];
const has = (it, ...w) => w.some((x) => (it.sub || '').includes(x) || (it.name || '').includes(x));
function accSlot(it) {
  if (has(it, '眼鏡', '墨鏡', '耳環', '髮')) return ['head', 'side'];
  if (has(it, '項鍊', '領帶', '領巾', '飾品')) return ['neck', 'side'];
  if (has(it, '皮帶', '腰帶')) return ['waist', 'main'];
  return ['upper', 'side']; // 手錶、手鍊、戒指等在手腕
}
function bodyRows(o) {
  const rows = Object.fromEntries(BODY.map((k) => [k, { main: [], side: [] }]));
  const put = (row, where, it, label) => it && rows[row][where].push([it, label]);
  put('head', 'main', o.hat, '帽子');
  put('neck', 'main', o.scarf, '圍巾');
  put('upper', 'main', o.outer, '外套');
  put('upper', 'main', o.top, '上衣');
  put('upper', 'main', o.dress, '洋裝');
  put('lower', 'main', o.bottom, '下身');
  put('feet', 'main', o.shoes, '鞋子');
  put('lower', 'side', o.bag, '包包');
  if (o.acc) { const [row, where] = accSlot(o.acc); put(row, where, o.acc, '配件'); }
  return BODY.map((k) => [k, rows[k]]).filter(([, r]) => r.main.length || r.side.length);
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
  result.outfits.forEach((o, idx) => {
    const ids = o.items.map((i) => i.id);
    const isWorn = worn && worn.ids.join() === ids.join();
    const thumb = (it, label, small) => {
      let img;
      if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); img = h('img', { src: u, alt: '' }); }
      else img = h('div', { class: 'noimg gen' }, categoryIcon(it.category, (it.colors[0] || {}).hex, `${it.sub || ''}${it.name || ''}`));
      return h('div', { class: 'piece' + (small ? ' small' : ''), title: itemName(it) || label }, img, small ? null : h('span', {}, itemName(it) || label));
    };
    const body = h('div', { class: 'body' }, bodyRows(o).map(([k, r]) =>
      h('div', { class: `body-row row-${k}` },
        h('div', { class: 'body-main' }, r.main.map(([it, l]) => thumb(it, l, k === 'waist'))),
        h('div', { class: 'body-side' }, r.side.map(([it, l]) => thumb(it, l, true))))));
    root.append(
      h('div', { class: 'outfit' },
        h('div', { class: 'outfit-head' }, h('span', { class: 'badge' }, `${idx + 1}`), h('strong', {}, o.label)),
        h('div', { class: 'outfit-grid' }, body, refPanel(o)),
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
