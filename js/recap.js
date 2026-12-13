// 季節回顧：每季最後 14 天在「今日」頁顯示本季最常出現的 3 套組合（穿的次數為主、推薦次數為輔），
// 並拿去比對 StyleHint 熱門穿搭，給一句鼓勵的話。設定頁可隨時看四季紀錄。
import { listItems } from './db.js';
import { loadHistory, loadSuggested } from './prefs.js';
import { loadInspo } from './inspo.js';
import { categoryIcon } from './icons.js';

const CORE = ['outer', 'top', 'dress', 'bottom', 'skirt'];
const ORDER = { outer: 0, top: 1, dress: 2, bottom: 3, skirt: 3 };
const MEDALS = ['🥇', '🥈', '🥉'];
const famOf = (it) => (it.colors && it.colors[0] && it.colors[0].family) || 'gray';

// 一套穿搭的「組合」= 外套＋上衣＋下身（或洋裝），鞋包配件不算，才比較容易看出重複
export function comboKey(o) {
  const ids = [o.outer, o.top, o.dress, o.bottom].filter(Boolean).map((i) => i.id).sort();
  return ids.length ? ids.join(',') : null;
}

// 日期 → 季節（春 3–5、夏 6–8、秋 9–11、冬 12–2；冬天跨年，用開始那年當年份）
export function seasonOf(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  if (m >= 3 && m <= 5) return { key: `${y}-spring`, name: `${y} 春`, end: `${y}-05-31` };
  if (m >= 6 && m <= 8) return { key: `${y}-summer`, name: `${y} 夏`, end: `${y}-08-31` };
  if (m >= 9 && m <= 11) return { key: `${y}-autumn`, name: `${y} 秋`, end: `${y}-11-30` };
  const sy = m === 12 ? y : y - 1;
  const leap = (sy + 1) % 4 === 0 && ((sy + 1) % 100 !== 0 || (sy + 1) % 400 === 0);
  return { key: `${sy}-winter`, name: `${sy} 冬`, end: `${sy + 1}-02-${leap ? 29 : 28}` };
}
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export const isSeasonEnding = (today, days = 14) => daysBetween(today, seasonOf(today).end) < days;

// 統計某一季：回傳前 3 名 [{ items, worn, suggested }]
export function seasonTop(seasonKey, wardrobe, history = loadHistory(), suggested = loadSuggested(), n = 3) {
  const byId = new Map(wardrobe.map((i) => [i.id, i]));
  const stats = new Map();
  const bump = (key, field) => {
    if (!key) return;
    const s = stats.get(key) || { key, worn: 0, suggested: 0 };
    s[field]++;
    stats.set(key, s);
  };
  for (const h of history) {
    if (seasonOf(h.date).key !== seasonKey) continue;
    // 穿著紀錄存的是整套 id，只取外套/上衣/下身/洋裝當組合
    const core = (h.ids || []).filter((id) => CORE.includes(byId.get(id)?.category)).sort();
    bump(core.join(','), 'worn');
  }
  for (const [date, keys] of Object.entries(suggested)) {
    if (seasonOf(date).key !== seasonKey) continue;
    keys.forEach((k) => bump(k, 'suggested'));
  }
  return [...stats.values()]
    .map((s) => ({ ...s, items: s.key.split(',').map((id) => byId.get(id)).filter(Boolean) }))
    .filter((s) => s.items.length && s.items.length === s.key.split(',').length) // 衣服被刪掉的組合不列
    .sort((a, b) => b.worn - a.worn || b.suggested - a.suggested)
    .slice(0, n)
    .map((s) => ({ ...s, items: s.items.sort((a, b) => ORDER[a.category] - ORDER[b.category]) }));
}

// 有紀錄的季節（新到舊）
export function seasonsWithData(history = loadHistory(), suggested = loadSuggested()) {
  const m = new Map();
  [...history.map((h) => h.date), ...Object.keys(suggested)].forEach((d) => { const s = seasonOf(d); m.set(s.key, s); });
  return [...m.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
}

// StyleHint 上有幾套類似穿搭：大件單品「類型＋顏色」至少對上 2 件（只有 2 件時要全對；3 件以上可差 1 件）
export function similarCount(items, inspo) {
  const mine = items.map((i) => [i.category, famOf(i)]);
  const need = Math.max(Math.min(2, mine.length), mine.length - 1);
  return inspo.filter((e) => e.source === 'stylehint'
    && mine.filter(([c, f]) => (e.items || []).some((t) => t.category === c && t.family === f)).length >= need).length;
}

export function praise(rank, s, similar) {
  const lead = rank === 0 ? '本季最佳穿搭 🏆 ' : '';
  if (similar >= 5) return `${lead}這個配色在 StyleHint 有 ${similar} 套類似穿搭，跟大家的眼光一樣好！`;
  if (similar >= 1) return `${lead}StyleHint 上也有 ${similar} 套類似穿搭，你很有眼光！`;
  if (s.worn >= 10) return `${lead}這是你的招牌穿搭，穿了 ${s.worn} 次都不膩！`;
  if (s.worn >= 3) return `${lead}穿了 ${s.worn} 次，耐看又百搭，很會挑！`;
  if (s.worn >= 1) return `${lead}有你自己的風格，下一季也可以多穿幾次。`;
  return `${lead}推薦了 ${s.suggested} 次還沒穿過，下次試試看吧！`;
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

const urls = [];
function thumb(it) {
  if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); return h('img', { src: u, alt: it.name || '' }); }
  return h('div', { class: 'noimg gen' }, categoryIcon(it.category, ((it.colors && it.colors[0]) || {}).hex, `${it.sub || ''}${it.name || ''}`));
}

function topList(top, inspo) {
  if (!top.length) return h('p', { class: 'hint' }, '這一季還沒有紀錄');
  return h('ol', { class: 'recap-list' }, top.map((s, i) =>
    h('li', { class: 'recap-item' },
      h('span', { class: 'medal' }, MEDALS[i]),
      h('div', { class: 'recap-thumbs' }, s.items.map(thumb)),
      h('div', { class: 'recap-text' },
        h('div', { class: 'recap-count' }, `穿了 ${s.worn} 次・推薦 ${s.suggested} 次`),
        h('div', { class: 'recap-praise' }, praise(i, s, similarCount(s.items, inspo)))))));
}

// 「今日」頁季末卡片；不是季末、沒資料、或已關掉時回傳空的元素
export function recapBanner(today) {
  const box = h('div', { class: 'recap-banner', hidden: true });
  const season = seasonOf(today);
  const dismissKey = `recap-dismissed-${season.key}`;
  if (!isSeasonEnding(today) || localStorage.getItem(dismissKey)) return box;
  Promise.all([listItems(), loadInspo()]).then(([wardrobe, inspo]) => {
    const top = seasonTop(season.key, wardrobe);
    if (!top.length) return;
    box.append(
      h('div', { class: 'recap-head' },
        h('strong', {}, `🍂 ${season.name}季回顧：最常出現的穿搭`),
        h('button', { class: 'linkish', 'aria-label': '關閉', onclick: () => { localStorage.setItem(dismissKey, '1'); box.hidden = true; } }, '✕')),
      topList(top, inspo),
      h('p', { class: 'hint' }, `這一季再 ${daysBetween(today, season.end) + 1} 天結束，可以在「設定」看所有季節的回顧`));
    box.hidden = false;
  });
  return box;
}

// 設定頁：所有季節
export async function renderRecapAll(root) {
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  const [wardrobe, inspo] = await Promise.all([listItems(), loadInspo()]);
  const seasons = seasonsWithData();
  root.replaceChildren(h('h2', {}, '季節回顧'));
  if (!seasons.length) {
    root.append(h('p', {}, '開始使用並按「今天穿這套」後，每季結束前會在這裡整理你最常穿的 3 套組合。'));
    return;
  }
  for (const s of seasons) {
    root.append(h('details', { class: 'help', open: s === seasons[0] },
      h('summary', {}, `${s.name}季`),
      topList(seasonTop(s.key, wardrobe), inspo)));
  }
}
