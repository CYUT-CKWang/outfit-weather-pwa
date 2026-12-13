// 購物車：在外面看到想買的東西先拍下來，評估跟衣櫃能搭出幾套、有沒有重複買
import { listItems, listWish, getWish, deleteWish, moveWishToWardrobe } from './db.js';
import { colorHarmony, itemName } from './recommend.js';
import { COLOR_FAMILIES } from './color.js';
import { categoryIcon } from './icons.js';
import { mannequin } from './mannequin.js';

const CAT_NAME = { hat: '帽子', top: '上衣', outer: '外套', bottom: '褲子', skirt: '裙子', dress: '洋裝', shoes: '鞋子', bag: '包包', accessory: '配件' };
const famOf = (it) => (it.colors && it.colors[0] && it.colors[0].family) || 'gray';
const isScarf = (it) => /圍巾|領巾|披肩/.test(`${it.sub || ''}${it.name || ''}`);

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

// ---------- 評估 ----------
// 衣櫃裡同類別、同色系的單品（可能重複買）
export function similarOwned(wish, wardrobe) {
  return wardrobe.filter((i) => i.category === wish.category && famOf(i) === famOf(wish));
}

// 把想買的東西放進所有可能的組合，用色彩學規則篩選；回傳 { count, best, missing }
export function evaluateWish(wish, wardrobe) {
  const w = { ...wish, isNew: true };
  const by = (...cats) => wardrobe.filter((i) => cats.includes(i.category));
  const tops = by('top'), bottoms = by('bottom', 'skirt'), dresses = by('dress'), outers = by('outer');
  const shoes = by('shoes'), bags = by('bag');
  let bases = [];
  let missing = '';
  switch (wish.category) {
    case 'top':
      bases = bottoms.map((b) => ({ top: w, bottom: b }));
      if (!bottoms.length) missing = '褲子或裙子';
      break;
    case 'bottom': case 'skirt':
      bases = tops.map((t) => ({ top: t, bottom: w }));
      if (!tops.length) missing = '上衣';
      break;
    case 'dress':
      bases = [{ dress: w }, ...outers.map((o) => ({ dress: w, outer: o }))];
      break;
    case 'outer':
      bases = [...tops.flatMap((t) => bottoms.map((b) => ({ outer: w, top: t, bottom: b }))), ...dresses.map((d) => ({ outer: w, dress: d }))];
      if (!bases.length) missing = '上衣和褲子';
      break;
    default: { // 鞋、包、帽、配件：搭在現有的上衣＋下身（或洋裝）上
      const core = [...tops.flatMap((t) => bottoms.map((b) => ({ top: t, bottom: b }))), ...dresses.map((d) => ({ dress: d }))];
      const key = wish.category === 'accessory' ? (isScarf(wish) ? 'scarf' : 'acc') : wish.category;
      bases = core.map((c) => ({ ...c, [key]: w }));
      if (!core.length) missing = '上衣和褲子';
    }
  }
  const coreItems = (o) => [o.hat, o.scarf, o.outer, o.top, o.dress, o.bottom, o.shoes, o.bag, o.acc].filter(Boolean);
  const ok = bases
    .map((o) => ({ o, hm: colorHarmony(coreItems(o)) }))
    .filter((x) => !x.hm.reject)
    .sort((a, b) => b.hm.score - a.hm.score);

  // 最好看的 3 套：盡量不要重複同一件，再補上搭得來的鞋子和包包
  const best = [];
  const used = new Set();
  for (const x of ok) {
    if (best.length >= 3) break;
    const others = coreItems(x.o).filter((i) => !i.isNew).map((i) => i.id);
    if (others.length && others.every((id) => used.has(id))) continue;
    others.forEach((id) => used.add(id));
    const o = { ...x.o };
    if (!o.shoes && shoes.length) o.shoes = shoes.find((s) => !colorHarmony([...coreItems(o), s]).reject);
    if (!o.bag && bags.length) o.bag = bags.find((g) => !colorHarmony([...coreItems(o), g]).reject);
    best.push({ ...o, note: x.hm.note });
  }
  return { count: ok.length, best, missing };
}

export function verdict(ev) {
  if (ev.missing) return { cls: 'mid', text: `衣櫃還沒有${ev.missing}，先加進衣櫃才能評估` };
  if (ev.count >= 6) return { cls: 'good', text: '很好搭，值得買 👍' };
  if (ev.count >= 2) return { cls: 'mid', text: '可以搭，但選擇不多' };
  return { cls: 'bad', text: '跟衣櫃很難搭，再考慮一下' };
}

// ---------- 畫面 ----------
let urls = [];
const revoke = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
function thumb(it) {
  if (it.photo) { const u = URL.createObjectURL(it.photo); urls.push(u); return h('img', { src: u, alt: itemName(it) || '', loading: 'lazy' }); }
  return h('div', { class: 'noimg gen' }, categoryIcon(it.category, ((it.colors && it.colors[0]) || {}).hex, `${it.sub || ''}${it.name || ''}`));
}

// 購物車列表；onEdit(id)：打開編輯；onAdd()：新增
export async function renderCart({ onEdit, toast, onMoved }) {
  revoke();
  const root = document.getElementById('cart-grid');
  const [wish, wardrobe] = await Promise.all([listWish(), listItems()]);
  root.replaceChildren();
  if (!wish.length) {
    root.append(h('p', { class: 'empty' }, '在外面看到想買的衣服、鞋子或配件，點右下角 ＋ 拍下來，我幫你看看跟衣櫃好不好搭。'));
    return;
  }
  for (const it of wish) {
    const ev = evaluateWish(it, wardrobe);
    const v = verdict(ev);
    const dup = similarOwned(it, wardrobe).length;
    root.append(
      h('button', { class: 'card', onclick: () => openWishDetail(it.id, { onEdit, toast, onMoved }) },
        thumb(it),
        h('span', { class: `cat-tag verdict-${v.cls}` }, ev.missing ? '待評估' : `可搭 ${ev.count} 套`),
        dup ? h('span', { class: 'dup-tag' }, '有類似') : null,
        h('div', { class: 'card-info' },
          h('span', { class: 'dot', style: `background:${((it.colors && it.colors[0]) || {}).hex || '#ccc'}` }),
          h('span', {}, [itemName(it) || CAT_NAME[it.category] || '未分類', it.price ? `$${it.price}` : ''].filter(Boolean).join(' ')))));
  }
}

// 評估詳情
export async function openWishDetail(id, { onEdit, toast, onMoved }) {
  const it = await getWish(id);
  if (!it) return;
  const wardrobe = await listItems();
  const ev = evaluateWish(it, wardrobe);
  const v = verdict(ev);
  const dups = similarOwned(it, wardrobe);
  let dlg = document.getElementById('wish-detail');
  if (!dlg) { dlg = h('dialog', { id: 'wish-detail', class: 'sheet' }); document.body.append(dlg); }
  const close = () => dlg.close();
  const color = COLOR_FAMILIES[famOf(it)]?.name || '';
  dlg.replaceChildren(h('div', { class: 'sheet-body' },
    h('div', { class: 'sheet-head' },
      h('strong', {}, '購物評估'),
      h('button', { type: 'button', class: 'close-x', 'aria-label': '關閉', onclick: close }, '✕')),
    h('div', { class: 'wish-top' }, h('div', { class: 'wish-pic' }, thumb(it)),
      h('div', {},
        h('div', { class: 'zoom-name' }, itemName(it) || CAT_NAME[it.category] || '未分類'),
        h('div', { class: 'zoom-sub' }, [CAT_NAME[it.category], color, it.brand, it.price ? `$${it.price}` : '', it.seenAt].filter(Boolean).join('・')),
        h('div', { class: `verdict verdict-${v.cls}` }, v.text),
        ev.missing ? null : h('div', { class: 'hint' }, `跟衣櫃可以搭出 ${ev.count} 套`))),
    dups.length ? h('div', { class: 'dup-warn' },
      h('strong', {}, `⚠️ 衣櫃已經有 ${dups.length} 件類似的${color}${CAT_NAME[it.category] || ''}`),
      h('div', { class: 'dup-list' }, dups.slice(0, 6).map((d) => h('div', { class: 'dup-item' }, thumb(d), h('span', {}, itemName(d))))),
      h('div', { class: 'hint' }, '小心重複買，確定需要再下手')) : null,
    ev.best.length ? h('div', {},
      h('h3', {}, '最好看的搭法'),
      h('div', { class: 'wish-outfits' }, ev.best.map((o, i) => h('div', { class: 'wish-outfit' },
        h('div', { class: 'hint' }, `${i + 1}. ${o.note || ''}`), mannequin(o, urls))))) : null,
    h('div', { class: 'actions wish-actions' },
      h('button', { type: 'button', class: 'btn danger', onclick: async () => {
        if (!confirm('確定從購物車刪除？')) return;
        await deleteWish(it.id); close(); toast('已刪除'); renderCart({ onEdit, toast, onMoved });
      } }, '刪除'),
      h('button', { type: 'button', class: 'btn', onclick: () => { close(); onEdit(it.id); } }, '編輯'),
      h('button', { type: 'button', class: 'btn primary', onclick: async () => {
        await moveWishToWardrobe(it.id); close(); toast('已加進衣櫃 🎉'); renderCart({ onEdit, toast, onMoved }); onMoved && onMoved();
      } }, '已購買，移到衣櫃'))));
  dlg.showModal();
  dlg.scrollTop = 0;
}
