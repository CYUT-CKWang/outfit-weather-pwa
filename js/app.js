import { saveItem, deleteItem, getItem, listItems, newId, exportBackup, importBackup, requestPersistence, saveWish, deleteWish, getWish } from './db.js';
import { renderCart, openWishDetail } from './cart.js';
import { extractColors, pickColorAt, describeColor } from './color.js';
import { guessCategory } from './classify.js';
import { COLOR_FAMILIES } from './color.js';
import { TW_CITIES } from './weather.js';
import { loadPrefs, savePrefs } from './prefs.js';
import { renderToday } from './today.js';
import { categoryIcon } from './icons.js';
import { renderHelp, checkNewVersion } from './help.js';
import { renderRecapAll } from './recap.js';

export const CATEGORIES = {
  hat: '帽子',
  top: '上衣',
  outer: '外套',
  bottom: '褲子',
  skirt: '裙子',
  dress: '洋裝',
  shoes: '鞋子',
  bag: '包包',
  accessory: '配件',
};
const WARMTH = { 1: '薄', 2: '中', 3: '厚' };
const SEASONS = ['春', '夏', '秋', '冬'];
const STYLES = ['休閒', '上班', '正式', '運動', '約會', '街頭'];
// 名稱下拉選單：依類別給常見品項，最後可以「其他（自己輸入）」
const NAME_OPTIONS = {
  hat: ['棒球帽', '漁夫帽', '毛帽', '紳士帽', '貝雷帽'],
  top: ['T 恤', '長袖 T 恤', '襯衫', '毛衣/針織', '帽 T', '大學 T', 'POLO 衫', '背心'],
  outer: ['夾克', '大衣', '羽絨外套', '西裝外套', '開襟衫', '風衣', '牛仔外套', '刷毛外套'],
  bottom: ['牛仔褲', '長褲', '寬褲', '卡其褲', '短褲', '運動褲'],
  skirt: ['長裙', '短裙', '百褶裙', '牛仔裙'],
  dress: ['洋裝', '連身褲'],
  shoes: ['運動鞋', '皮鞋', '靴子', '涼鞋', '樂福鞋', '拖鞋'],
  bag: ['後背包', '托特包', '側背包', '腰包', '手提包'],
  accessory: ['圍巾', '皮帶', '手錶', '眼鏡', '太陽眼鏡', '項鍊', '耳環', '手鍊'],
};
const BRANDS = ['UNIQLO', 'GU', 'NET', 'Agility', 'ZARA', 'H&M', 'MUJI', 'Nike', 'adidas', 'New Balance'];
const OTHER = '__other';

// 下拉選單＋「其他（自己輸入）」：選到其他時出現輸入框
function comboField(name, options, value, placeholder) {
  const select = el('select', { 'aria-label': name });
  const input = el('input', { placeholder, class: 'combo-input' });
  const wrap = el('div', { class: 'combo' }, select, input);
  const setOptions = (opts, val = getValue()) => {
    const list = [...opts];
    if (val && !list.includes(val)) list.push(val); // 舊資料或 AI 猜的名稱不在清單裡，也要能顯示
    select.replaceChildren(el('option', { value: '' }, '請選擇'), ...list.map((o) => el('option', { value: o }, o)), el('option', { value: OTHER }, '其他（自己輸入）'));
    setValue(val);
  };
  const setValue = (val) => {
    select.value = val || '';
    input.value = '';
    input.hidden = true;
  };
  function getValue() { return select.value === OTHER ? input.value.trim() : (select ? select.value : ''); }
  select.addEventListener('change', () => { input.hidden = select.value !== OTHER; if (!input.hidden) input.focus(); });
  setOptions(options, value);
  return { el: wrap, get value() { return getValue(); }, set value(v) { setOptions([...select.options].map((o) => o.value).filter((v2) => v2 && v2 !== OTHER), v); }, setOptions };
}

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};

const state = { filter: 'all', urls: [] };

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2500);
}

function revokeUrls() {
  state.urls.forEach((u) => URL.revokeObjectURL(u));
  state.urls = [];
}
function blobUrl(blob) {
  const u = URL.createObjectURL(blob);
  state.urls.push(u);
  return u;
}

// ---------- 衣櫃列表 ----------
async function renderWardrobe() {
  revokeUrls();
  const items = await listItems();
  const filters = $('#filters');
  filters.innerHTML = '';
  const counts = items.reduce((m, it) => ((m[it.category] = (m[it.category] || 0) + 1), m), {});
  const chip = (key, label, n) =>
    el('button', { class: 'chip' + (state.filter === key ? ' active' : ''), onclick: () => { state.filter = key; renderWardrobe(); } }, `${label} ${n}`);
  filters.append(chip('all', '全部', items.length));
  for (const [k, v] of Object.entries(CATEGORIES)) if (counts[k]) filters.append(chip(k, v, counts[k]));

  const grid = $('#grid');
  grid.innerHTML = '';
  const shown = state.filter === 'all' ? items : items.filter((i) => i.category === state.filter);
  if (!shown.length) {
    grid.append(el('p', { class: 'empty' }, items.length ? '這個分類還沒有單品' : '衣櫃還是空的，點右下角的 ＋ 拍第一件衣服吧！'));
    return;
  }
  for (const it of shown) {
    const primary = it.colors && it.colors[0];
    grid.append(
      el('button', { class: 'card', onclick: () => openEditor(it.id) },
        it.photo ? el('img', { src: blobUrl(it.photo), alt: it.name || '', loading: 'lazy' })
          : el('div', { class: 'noimg gen' }, categoryIcon(it.category, primary && primary.hex, `${it.sub || ''}${it.name || ''}`)),
        el('span', { class: 'cat-tag' }, CATEGORIES[it.category] || '未分類'),
        el('div', { class: 'card-info' },
          primary ? el('span', { class: 'dot', style: `background:${primary.hex}` }) : null,
          el('span', {}, it.name || it.sub || CATEGORIES[it.category] || '未分類')
        )
      )
    );
  }
}

// ---------- 照片處理 ----------
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function resizePhoto(file, max = 1000) {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  } finally {
    URL.revokeObjectURL(src);
  }
}

// ---------- 新增 / 編輯 ----------
// mode：'wardrobe'（衣櫃）或 'wish'（購物車）
async function openEditor(id, mode = 'wardrobe') {
  const isWish = mode === 'wish';
  const existing = id ? await (isWish ? getWish(id) : getItem(id)) : null;
  const item = existing || {
    id: newId(), createdAt: Date.now(), photo: null, colors: [], category: '', sub: '', warmth: 2,
    seasons: [], styles: [], name: '', brand: '', productCode: '', notes: '',
  };
  const dlg = $('#editor');
  const form = $('#editor-form');
  form.innerHTML = '';
  let photoUrl = item.photo ? URL.createObjectURL(item.photo) : null;
  let imgEl = null;
  let pickMode = false;

  const photoBox = el('div', { class: 'photo-box' });
  const colorRow = el('div', { class: 'color-row' });
  const aiStatus = el('span', { class: 'hint' });

  function renderColors() {
    colorRow.innerHTML = '';
    item.colors.forEach((c, i) =>
      colorRow.append(
        el('button', { type: 'button', class: 'swatch' + (i === 0 ? ' primary' : ''), title: c.name,
          onclick: () => { item.colors.unshift(item.colors.splice(i, 1)[0]); renderColors(); } },
          el('span', { class: 'dot', style: `background:${c.hex}` }), c.name)
      )
    );
    colorRow.append(
      el('button', { type: 'button', class: 'swatch ghost' + (pickMode ? ' on' : ''), onclick: () => {
        pickMode = !pickMode; renderColors(); if (pickMode) toast('點照片上衣服的位置來取色');
      } }, pickMode ? '取消取色' : '＋ 點照片取色'),
      el('label', { class: 'swatch ghost' }, '自選',
        el('input', { type: 'color', class: 'hidden-input', onchange: (e) => { item.colors.unshift(describeColor(e.target.value)); renderColors(); } }))
    );
  }

  async function setPhoto(blob) {
    item.photo = blob;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(blob);
    await renderPhoto();
    item.colors = extractColors(imgEl);
    renderColors();
    runAI({ auto: true }); // 加照片後自動辨識類別與名稱，猜錯再手動改
  }

  async function renderPhoto() {
    photoBox.innerHTML = '';
    if (!photoUrl) {
      photoBox.append(el('div', { class: 'photo-placeholder' }, '📷 拍照或選擇照片'));
      return;
    }
    imgEl = await loadImage(photoUrl);
    imgEl.className = 'photo';
    imgEl.addEventListener('click', (e) => {
      if (!pickMode) return;
      e.preventDefault(); // 取色時不要打開選照片
      const r = imgEl.getBoundingClientRect();
      const c = pickColorAt(imgEl, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      item.colors = [c, ...item.colors.filter((x) => x.family !== c.family)].slice(0, 4);
      pickMode = false;
      renderColors();
    });
    photoBox.append(imgEl);
  }

  const fileInput = el('input', { type: 'file', accept: 'image/*', class: 'hidden-input', onchange: async (e) => {
    const f = e.target.files[0];
    if (f) await setPhoto(await resizePhoto(f));
  } });

  const catSelect = el('select', { name: 'category', required: true },
    el('option', { value: '' }, '選擇類別'),
    Object.entries(CATEGORIES).map(([k, v]) => el('option', { value: k, selected: item.category === k }, v)));
  // 名稱：舊資料以前分「細項」和「名稱」兩欄，合併成一個下拉選單
  const initialName = item.name || item.sub || '';
  const nameField = comboField('名稱', NAME_OPTIONS[item.category] || [], initialName, '例如：牛津襯衫');
  catSelect.addEventListener('change', () => nameField.setOptions(NAME_OPTIONS[catSelect.value] || [], nameField.value));

  let aiRunning = false;
  async function runAI({ auto = false } = {}) {
    if (!photoUrl) return toast('請先加照片');
    if (aiRunning) return;
    aiRunning = true;
    aiBtn.disabled = true;
    aiStatus.textContent = '🤖 AI 辨識類別中…（第一次要下載約 150 MB 模型，請稍候）';
    try {
      const res = await guessCategory(photoUrl, (pct) => { aiStatus.textContent = `下載辨識模型 ${pct}%（只有第一次）`; });
      const top = res[0];
      catSelect.value = top.category;
      nameField.setOptions(NAME_OPTIONS[top.category] || [], top.sub);
      aiStatus.textContent = `AI 猜：${res.map((r) => `${r.sub} ${Math.round(r.score * 100)}%`).join('、')}，不對就手動改`;
    } catch (err) {
      console.error(err);
      aiStatus.textContent = auto ? '自動辨識失敗，請手動選擇類別（需要網路下載模型）' : '辨識失敗，請手動選擇（需要網路下載模型）';
    } finally {
      aiRunning = false;
      aiBtn.disabled = false;
    }
  }
  const aiBtn = el('button', { type: 'button', class: 'btn small', onclick: () => runAI() }, '🤖 重新辨識');

  const brandField = comboField('品牌', BRANDS, item.brand || '', '輸入品牌名稱');

  const checkGroup = (name, options, selected) =>
    el('div', { class: 'checks' }, options.map((o) =>
      el('label', { class: 'check' }, el('input', { type: 'checkbox', name, value: o, checked: selected.includes(o) }), o)));

  const wishFields = isWish ? [
    el('div', { class: 'field' }, el('span', { class: 'label' }, '價格（選填）'), el('input', { name: 'price', inputmode: 'numeric', placeholder: '例如 990', value: item.price || '' })),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '在哪裡看到（選填）'), el('input', { name: 'seenAt', placeholder: '例如 UNIQLO 信義店、IG', value: item.seenAt || '' })),
  ] : [];

  form.append(
    // 右上角 ✕：不儲存直接返回
    el('div', { class: 'editor-head' },
      el('strong', {}, isWish ? (existing ? '編輯想買的東西' : '加入購物車') : (existing ? '編輯衣物' : '新增衣物')),
      el('button', { type: 'button', class: 'close-x', 'aria-label': '關閉，返回', onclick: () => close() }, '✕')),
    el('label', { class: 'photo-label' }, photoBox, fileInput),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '顏色（第一個是主色，點一下設為主色）'), colorRow),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '類別'), el('div', { class: 'row' }, catSelect, aiBtn), aiStatus),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '名稱'), nameField.el),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '厚度'),
      el('div', { class: 'checks' }, Object.entries(WARMTH).map(([k, v]) =>
        el('label', { class: 'check' }, el('input', { type: 'radio', name: 'warmth', value: k, checked: String(item.warmth) === k }), v)))),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '適合季節'), checkGroup('seasons', SEASONS, item.seasons || [])),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '風格'), checkGroup('styles', STYLES, item.styles || [])),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '品牌'), brandField.el),
    ...wishFields,
    el('div', { class: 'field' }, el('span', { class: 'label' }, '備註'), el('textarea', { name: 'notes', rows: 2 }, item.notes || '')),
    el('div', { class: 'actions' },
      existing ? el('button', { type: 'button', class: 'btn danger', onclick: async () => {
        if (!confirm('確定刪除這件？')) return;
        await (isWish ? deleteWish(item.id) : deleteItem(item.id)); close(); toast('已刪除');
      } }, '刪除') : el('span'),
      el('button', { type: 'button', class: 'btn', onclick: () => close() }, '取消'),
      el('button', { type: 'submit', class: 'btn primary' }, '儲存'))
  );

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (!fd.get('category')) return toast('請選擇類別');
    Object.assign(item, {
      category: fd.get('category'),
      // 名稱沒改就保留舊的「細項」和「名稱」；有改才兩個一起更新
      sub: nameField.value === initialName ? item.sub : nameField.value,
      warmth: Number(fd.get('warmth') || 2),
      seasons: fd.getAll('seasons'),
      styles: fd.getAll('styles'),
      name: nameField.value === initialName ? item.name : nameField.value,
      brand: brandField.value,
      // 商品編號欄位已從畫面拿掉，舊資料保留不動
      notes: fd.get('notes').trim(),
      ...(isWish ? { price: (fd.get('price') || '').trim().slice(0, 20), seenAt: (fd.get('seenAt') || '').trim().slice(0, 100) } : {}),
    });
    if (isWish) {
      await saveWish(item);
      close();
      openWishDetail(item.id, cartHooks); // 存好馬上看評估
    } else {
      await saveItem(item);
      close();
      toast('已存進衣櫃');
    }
  };

  function close() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    dlg.close();
    if (isWish) renderCart(cartHooks); else renderWardrobe();
  }

  await renderPhoto();
  renderColors();
  dlg.showModal();
  dlg.scrollTop = 0;
}

// ---------- 設定：備份 ----------
function setupSettings() {
  $('#btn-export').onclick = async () => {
    const blob = await exportBackup();
    const file = new File([blob], `衣櫃備份-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: '衣櫃備份' }); return; } catch (_) { return; }
    }
    const a = el('a', { href: URL.createObjectURL(file), download: file.name });
    a.click();
  };
  $('#import-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const n = await importBackup(f);
      toast(`已還原 ${n} 件`);
      renderWardrobe();
    } catch (err) {
      toast('還原失敗：' + err.message);
    }
    e.target.value = '';
  };
}

// ---------- 設定：偏好 ----------
function setupPrefs() {
  const form = $('#prefs-form');
  const p = loadPrefs();
  form.city.append(...Object.keys(TW_CITIES).map((c) => el('option', { value: c }, c)));
  for (const sel of [form.weekdayOccasion, form.weekendOccasion]) sel.append(...STYLES.map((s) => el('option', { value: s }, s)));
  const avoidBox = $('#avoid-colors');
  for (const [k, v] of Object.entries(COLOR_FAMILIES)) {
    avoidBox.append(el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'avoidColors', value: k }), v.name));
  }
  form.useGPS.checked = p.useGPS;
  form.city.value = p.city;
  form.sensitivity.value = p.sensitivity;
  form.weekdayOccasion.value = p.weekdayOccasion;
  form.weekendOccasion.value = p.weekendOccasion;
  form.commute.value = p.commute;
  form.refGender.value = p.refGender;
  form.querySelectorAll('[name=avoidColors]').forEach((c) => (c.checked = p.avoidColors.includes(c.value)));
  form.addEventListener('change', () => {
    const fd = new FormData(form);
    const cityChanged = fd.get('city') !== p.city || form.useGPS.checked !== p.useGPS;
    Object.assign(p, {
      useGPS: form.useGPS.checked, city: fd.get('city'), sensitivity: fd.get('sensitivity'),
      weekdayOccasion: fd.get('weekdayOccasion'), weekendOccasion: fd.get('weekendOccasion'),
      commute: fd.get('commute'), avoidColors: fd.getAll('avoidColors'), refGender: fd.get('refGender'),
    });
    savePrefs(p);
    if (cityChanged) localStorage.removeItem('weather-cache');
    toast('已儲存偏好');
  });
}

// ---------- 購物車 ----------
const cartHooks = { onEdit: (id) => openEditor(id, 'wish'), toast, onMoved: () => renderWardrobe() };

// ---------- 啟動 ----------
function setupTabs() {
  document.querySelectorAll('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
      document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== b.dataset.tab));
      if (b.dataset.tab === 'view-today') renderToday();
      if (b.dataset.tab === 'view-settings') renderRecapAll($('#recap'));
      if (b.dataset.tab === 'view-cart') renderCart(cartHooks);
    }));
}

$('#btn-add').onclick = () => openEditor(null);
$('#btn-add-wish').onclick = () => openEditor(null, 'wish');
setupTabs();
setupSettings();
setupPrefs();
renderWardrobe();
renderToday();
renderHelp($('#help'));
const newVer = checkNewVersion();
if (newVer) {
  const tip = $('#update-tip');
  tip.append(el('strong', {}, `已更新到 ${newVer.v}！`), ' ', newVer.notes[0], '⋯ ',
    el('button', { class: 'linkish', onclick: () => { document.querySelector('[data-tab=view-settings]').click(); tip.hidden = true; } }, '看全部更新'),
    el('button', { class: 'linkish', 'aria-label': '關閉', onclick: () => { tip.hidden = true; } }, '✕'));
  tip.hidden = false;
}
requestPersistence();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

const isStandalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (!isStandalone && /iPhone|iPad/.test(navigator.userAgent)) $('#install-tip').hidden = false;
