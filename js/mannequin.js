// 人體模型：把一套穿搭的單品放在人形剪影上對應的位置，點單品可以放大
import { categoryIcon } from './icons.js';
import { itemName } from './recommend.js';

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
function zoom(it, label, pic) {
  let dlg = document.getElementById('zoom');
  if (!dlg) {
    dlg = h('dialog', { id: 'zoom', class: 'zoom' });
    dlg.addEventListener('click', () => dlg.close());
    document.body.append(dlg);
  }
  const big = pic(it, label);
  dlg.replaceChildren(
    h('div', { class: 'zoom-box' }, big,
      h('div', { class: 'zoom-name' }, itemName(it) || label),
      h('div', { class: 'zoom-sub' }, [it.isNew ? '想買的' : label, it.brand].filter(Boolean).join('・')),
      h('button', { class: 'btn', type: 'button' }, '關閉')));
  dlg.showModal();
}


// o：{ hat, scarf, outer, top, dress, bottom, shoes, bag, acc }；urls：用完要 revoke 的圖片網址清單
export function mannequin(o, urls = []) {
  const pic = (it, label) => {
    if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); return h('img', { src: u, alt: itemName(it) || label }); }
    return h('div', { class: 'noimg gen' }, categoryIcon(it.category, ((it.colors && it.colors[0]) || {}).hex, `${it.sub || ''}${it.name || ''}`));
  };
  return h('div', { class: 'body' }, figureSvg(), placements(o).map(({ it, spot, label }) =>
    h('button', { type: 'button', class: 'spot' + (it.isNew ? ' is-new' : ''), title: itemName(it) || label, 'aria-label': `放大 ${itemName(it) || label}`,
      style: `left:${spot.x}%;top:${spot.y}%;width:${spot.w}%`, onclick: () => zoom(it, label, pic) }, pic(it, label))));
}
