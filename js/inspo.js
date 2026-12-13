// 右側「參考穿搭」：從 data/inspo.json（排程自動整理的 StyleHint（UNIQLO、GU）/ WEAR / Pinkoi 參考資料）挑最像的一張。
// 找不到或不確定時，顯示搜尋按鈕，並讓使用者按「像／不像」，App 會記住。
import { COLOR_FAMILIES } from './color.js';
import { loadPrefs } from './prefs.js';

const FEEDBACK_KEY = 'inspo-feedback';
let dataPromise;

export function loadInspo() {
  if (!dataPromise) {
    dataPromise = fetch('./data/inspo.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => (Array.isArray(d.items) ? d.items : []).filter(validEntry))
      .catch(() => []);
  }
  return dataPromise;
}

// 只接受 https 圖片與已知網站的連結，避免資料被竄改時塞進奇怪的網址
const OK_HOSTS = ['www.stylehint.com', 'api.stylehint.com', 'im.uniqlo.com', 'www.pinkoi.com', 'cdn01.pinkoi.com', 'cdn02.pinkoi.com', 'cdn03.pinkoi.com', 'cdn04.pinkoi.com', 'wear.jp', 'images.wear2.jp'];
function okUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' && OK_HOSTS.includes(x.hostname); } catch (_) { return false; }
}
function validEntry(e) {
  return e && typeof e.id === 'string' && okUrl(e.img) && okUrl(e.url);
}
const notExpired = (e) => !e.expires || e.expires * 1000 > Date.now();

const loadFeedback = () => { try { return JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '{}'); } catch (_) { return {}; } };
function saveFeedback(sig, id, like) {
  const f = loadFeedback();
  f[sig] = f[sig] || {};
  f[sig][id] = like ? 1 : -1;
  localStorage.setItem(FEEDBACK_KEY, JSON.stringify(f));
}

const famOf = (it) => (it.colors && it.colors[0] && it.colors[0].family) || 'gray';
const BIG = ['top', 'outer', 'bottom', 'skirt', 'dress'];
// 穿搭的「特徵」：大件單品的類別＋色系
const signature = (o) => o.items.filter((i) => BIG.includes(i.category)).map((i) => `${i.category}:${famOf(i)}`).sort().join('|');

function score(o, e) {
  const mine = o.items.filter((i) => BIG.includes(i.category || ''));
  const theirs = Array.isArray(e.items) ? e.items : [];
  let s = 0;
  for (const m of mine) {
    if (theirs.some((t) => t.category === m.category && t.family === famOf(m))) s += 3; // 一樣的單品類型＋顏色
    else if (theirs.some((t) => t.family === famOf(m))) s += 1; // 只有顏色一樣
    else if (theirs.some((t) => t.category === m.category)) s += 0.5;
  }
  // 鞋子、帽子同色系小加分
  for (const m of o.items.filter((i) => ['shoes', 'hat'].includes(i.category))) {
    if (theirs.some((t) => t.category === m.category && t.family === famOf(m))) s += 0.5;
  }
  return s;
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

// 搜尋關鍵字：例如「海軍藍 外套」
const CAT_WORD = { top: '上衣', outer: '外套', bottom: '褲子', skirt: '裙子', dress: '洋裝', shoes: '鞋', bag: '包', hat: '帽子' };
function keyword(o) {
  const main = o.outer || o.top || o.dress || o.bottom;
  if (!main) return '穿搭';
  const fam = COLOR_FAMILIES[famOf(main)]?.name.split('/')[0] || '';
  return `${fam}${CAT_WORD[main.category] || ''}`;
}

function searchLinks(o) {
  const main = o.outer || o.top || o.dress || o.bottom;
  const tag = main ? CAT_WORD[main.category] : '穿搭';
  return h('div', { class: 'ref-links' },
    h('a', { class: 'btn small', target: '_blank', rel: 'noopener', href: `https://www.stylehint.com/tw/zh-tw/outfit?hashtag=${encodeURIComponent(tag)}` }, 'StyleHint 類似穿搭 ↗'),
    h('a', { class: 'btn small', target: '_blank', rel: 'noopener', href: `https://www.pinkoi.com/search?q=${encodeURIComponent(keyword(o))}` }, 'Pinkoi 找類似 ↗'));
}

// 來源標籤：StyleHint 的穿搭有 GU 單品就標 GU
function srcLabel(e) {
  if (e.source === 'pinkoi') return 'Pinkoi';
  if (e.source === 'wear') return 'WEAR';
  const b = Array.isArray(e.brands) ? e.brands : [];
  return b.includes('GU') ? (b.includes('UNIQLO') ? 'StyleHint・UNIQLO＋GU' : 'StyleHint・GU') : 'StyleHint';
}

// used：同一頁已經用掉的參考照（避免三套出現同一張）
export function refPanel(o, used = new Set()) {
  const box = h('div', { class: 'ref' }, h('div', { class: 'ref-title' }, '參考穿搭'), h('div', { class: 'ref-loading' }, '…'));
  loadInspo().then((list) => {
    box.querySelector('.ref-loading')?.remove();
    const sig = signature(o);
    const fb = loadFeedback()[sig] || {};
    const g = loadPrefs().refGender;
    const ranked = list
      .filter((e) => notExpired(e) && fb[e.id] !== -1 && (g === 'any' || !g || !e.gender || e.gender === g))
      .map((e) => ({ e, s: score(o, e) + (fb[e.id] === 1 ? 5 : 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const slot = h('div', { class: 'ref-slot' });
    // 從 from 開始找下一張「別套沒用過」的照片
    const nextFree = (from) => {
      for (let k = 0; k < ranked.length; k++) {
        const j = (from + k) % ranked.length;
        if (!used.has(ranked[j].e.id)) return j;
      }
      return -1;
    };
    let idx = ranked.length ? nextFree(0) : -1;
    if (idx >= 0) used.add(ranked[idx].e.id);
    const move = (dropCurrent) => {
      const cur = ranked[idx];
      if (cur) used.delete(cur.e.id);
      if (dropCurrent) ranked.splice(idx, 1); else idx++;
      idx = ranked.length ? nextFree(idx % ranked.length) : -1;
      if (idx >= 0) used.add(ranked[idx].e.id);
      show();
    };
    const show = () => {
      slot.replaceChildren();
      const cur = ranked[idx];
      if (!cur) { slot.append(h('p', { class: 'hint' }, '還沒有相似的參考照')); return; }
      const sure = cur.s >= 4 || fb[cur.e.id] === 1;
      slot.append(
        h('a', { href: cur.e.url, target: '_blank', rel: 'noopener', class: 'ref-img' },
          h('img', { src: cur.e.img, alt: '參考穿搭', loading: 'lazy', referrerpolicy: 'no-referrer' })),
        h('div', { class: 'ref-src' }, srcLabel(cur.e)));
      if (!sure) {
        slot.append(h('div', { class: 'ref-ask' }, h('span', {}, '這張像嗎？'),
          h('button', { class: 'mini-btn', onclick: () => { saveFeedback(sig, cur.e.id, true); fb[cur.e.id] = 1; show(); } }, '👍'),
          h('button', { class: 'mini-btn', onclick: () => { saveFeedback(sig, cur.e.id, false); move(true); } }, '👎')));
      } else if (ranked.length > 1) {
        slot.append(h('button', { class: 'mini-btn wide', onclick: () => move(false) }, '換一張'));
      }
    };
    show();
    box.append(slot, searchLinks(o));
  });
  return box;
}
