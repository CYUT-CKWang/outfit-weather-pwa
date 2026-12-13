// 穿搭推薦引擎：依天氣、節日、偏好，從衣櫃組出 3 套，並用色彩學規則把關。
// 純函式，不碰畫面，方便測試。
import { COLOR_FAMILIES, hexToRgb, rgbToHsl } from './color.js';

// ---------- 溫度 → 穿衣需求 ----------
// 體感溫度（已依怕冷/怕熱調整）→ 上衣厚度、是否要外套、外套厚度、可否短褲/涼鞋
export function dressNeeds(weather, prefs = {}) {
  const offset = prefs.sensitivity === 'cold' ? -3 : prefs.sensitivity === 'hot' ? 3 : 0;
  const t = weather.dressTemp + offset;
  const n = { temp: t };
  if (t >= 28) Object.assign(n, { band: 'hot', top: [1], outer: 'none', outerWarmth: [], shortsOK: true, sandalsOK: true, scarf: false });
  else if (t >= 23) Object.assign(n, { band: 'warm', top: [1, 2], outer: 'none', outerWarmth: [1], shortsOK: true, sandalsOK: true, scarf: false });
  else if (t >= 18) Object.assign(n, { band: 'mild', top: [1, 2], outer: 'optional', outerWarmth: [1, 2], shortsOK: false, sandalsOK: false, scarf: false });
  else if (t >= 13) Object.assign(n, { band: 'cool', top: [2, 3], outer: 'required', outerWarmth: [2, 3], shortsOK: false, sandalsOK: false, scarf: false });
  else Object.assign(n, { band: 'cold', top: [2, 3], outer: 'required', outerWarmth: [3], shortsOK: false, sandalsOK: false, scarf: true });
  // 早晚溫差大（≥8 度）→ 建議帶薄外套
  if (n.outer === 'none' && weather.swing >= 8 && t < 27) { n.outer = 'optional'; n.outerWarmth = [1]; }
  if (prefs.commute === 'scooter' && n.outer === 'optional') n.outer = 'preferred';
  n.rainy = !!weather.rainy;
  return n;
}

// ---------- 小工具 ----------
const primary = (it) => (it.colors && it.colors[0]) || { family: 'gray', hex: '#888888', neutral: true };
const famOf = (it) => primary(it).family;
const isNeutral = (fam) => COLOR_FAMILIES[fam]?.neutral ?? true;
const hueOf = (it) => rgbToHsl(...hexToRgb(primary(it).hex))[0];
const subHas = (it, ...words) => words.some((w) => (it.sub || '').includes(w) || (it.name || '').includes(w));
const isShorts = (it) => it.category === 'bottom' && subHas(it, '短褲');
const isSandals = (it) => it.category === 'shoes' && subHas(it, '涼鞋', '拖鞋');
const isSuede = (it) => subHas(it, '麂皮', '帆布');
const seasonNow = (date) => ['冬', '冬', '春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬'][date.getMonth()];

function hueDist(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// ---------- 色彩學評分 ----------
// 回傳 { score, reject, note }
export function colorHarmony(items) {
  // 「大面積」單品（上衣/外套/下身/洋裝）比較重要；鞋包配件可以當點綴色
  const big = items.filter((i) => ['top', 'outer', 'bottom', 'skirt', 'dress'].includes(i.category));
  const small = items.filter((i) => !big.includes(i));
  const accentsBig = [...new Set(big.map(famOf).filter((f) => !isNeutral(f)))];
  const accentsAll = [...new Set(items.map(famOf).filter((f) => !isNeutral(f)))];
  const famsAll = new Set(items.map(famOf));

  if (accentsAll.length >= 3) return { score: -100, reject: true, note: '顏色太多' };
  if (famsAll.size >= 5) return { score: -100, reject: true, note: '顏色太雜' };

  let score = 0, note = '';
  if (accentsAll.length === 0) {
    score += 10;
    note = '全身中性色，低調耐看';
    // 黑配海軍藍容易看起來像穿錯，扣一點
    const fams = big.map(famOf);
    if (fams.includes('black') && fams.includes('navy')) { score -= 6; note = '黑配海軍藍要注意層次'; }
  } else if (accentsAll.length === 1) {
    const accentItems = items.filter((i) => famOf(i) === accentsAll[0]);
    if (accentItems.length === 1) { score += 16; note = `中性色打底，用${COLOR_FAMILIES[accentsAll[0]].name}色當亮點`; }
    else {
      // 同一個亮色出現在多件：上下同色（非同色系套裝）比較怪
      const cats = accentItems.map((i) => i.category);
      if (cats.includes('top') && (cats.includes('bottom') || cats.includes('skirt'))) { score -= 12; note = '上下都同一個亮色，有點搶'; }
      else { score += 8; note = `${COLOR_FAMILIES[accentsAll[0]].name}色前後呼應`; }
    }
  } else {
    // 兩個亮色：要嘛相近色（色相差 ≤ 45），要嘛互補色但其中一個是小配件
    const [a, b] = accentsAll.map((f) => items.find((i) => famOf(i) === f));
    const d = hueDist(hueOf(a), hueOf(b));
    const oneIsSmall = small.includes(a) || small.includes(b);
    if (d <= 45) { score += 6; note = '相近色搭配，柔和有層次'; }
    else if (d >= 150 && oneIsSmall) { score += 4; note = '互補色小面積點綴，很有精神'; }
    else if (accentsBig.length >= 2) return { score: -100, reject: true, note: '兩個亮色衝突' };
    else { score -= 8; note = '兩個亮色，配件可以換成中性色會更穩'; }
  }
  // 全身同一個中性色（例如全黑）可以，但淺色全白要小心髒
  if (famsAll.size === 1 && famOf(items[0]) === 'white') score -= 3;
  return { score, reject: false, note };
}

// ---------- 怪組合過濾 ----------
function hardReject(set, needs) {
  const all = set.items;
  const styles = all.flatMap((i) => i.styles || []);
  if (styles.includes('運動') && styles.includes('正式')) return '運動和正式混搭';
  if (set.bottom && isShorts(set.bottom) && set.outer && set.outer.warmth === 3) return '短褲配厚外套';
  if (set.shoes && isSandals(set.shoes) && set.outer && set.outer.warmth >= 2) return '涼鞋配外套';
  if (set.shoes && isSandals(set.shoes) && !needs.sandalsOK) return '天氣太冷不適合涼鞋';
  if (set.bottom && isShorts(set.bottom) && !needs.shortsOK) return '天氣太冷不適合短褲';
  if (needs.band === 'hot' && all.some((i) => i.warmth === 3)) return '太熱不適合厚衣';
  if (needs.band === 'cold' && set.top && set.top.warmth === 1 && !set.outer) return '太冷';
  return null;
}

// ---------- 單件評分 ----------
function itemFit(it, needs, ctx) {
  let s = 0;
  const season = ctx.season;
  if (it.seasons && it.seasons.length) s += it.seasons.includes(season) ? 4 : -4;
  if (it.category === 'top' || it.category === 'dress') s += needs.top.includes(it.warmth) ? 6 : -6;
  if (it.category === 'outer') s += needs.outerWarmth.includes(it.warmth) ? 6 : -8;
  if (it.category === 'bottom' || it.category === 'skirt') {
    if (needs.band === 'hot') s += it.warmth === 1 ? 5 : it.warmth === 3 ? -8 : -1;
    if (needs.band === 'warm') s += it.warmth === 3 ? -6 : 2;
    if (!isNeutral(famOf(it))) s -= 3; // 亮色褲裙比較難穿，稍微降低
    if (needs.band === 'cold') s += it.warmth === 1 ? -4 : 2;
  }
  if (it.category === 'hat' && ['hot', 'warm'].includes(needs.band) && it.warmth === 3) s -= 8; // 熱天不戴毛帽
  if (it.category === 'hat' && needs.band === 'cold' && it.warmth === 1) s -= 3;
  if (needs.rainy && it.category === 'shoes' && isSuede(it)) s -= 6;
  if (needs.rainy && ['bottom', 'skirt'].includes(it.category) && famOf(it) === 'white') s -= 4;
  if (ctx.occasion && it.styles && it.styles.length) s += it.styles.includes(ctx.occasion) ? 4 : 0;
  if (ctx.avoidColors && ctx.avoidColors.includes(famOf(it))) s -= 15;
  if (ctx.recent && ctx.recent.has(it.id)) s -= 10; // 最近兩天穿過
  return s;
}

function festivalScore(items, fest) {
  if (!fest) return 0;
  let s = 0;
  const fams = items.map(famOf);
  if (fest.colors) s += fams.filter((f) => fest.colors.includes(f)).length * 4;
  if (fest.avoid) {
    s -= fams.filter((f) => fest.avoid.includes(f)).length * 5;
    // 春節避免「全身」黑：所有大件都黑才重扣
    const big = items.filter((i) => ['top', 'outer', 'bottom', 'skirt', 'dress'].includes(i.category));
    if (big.length && big.every((i) => fest.avoid.includes(famOf(i)))) s -= 15;
  }
  if (fest.styles) s += items.filter((i) => (i.styles || []).some((x) => fest.styles.includes(x))).length * 2;
  return s;
}

function styleCoherence(items) {
  const tagged = items.filter((i) => i.styles && i.styles.length);
  if (tagged.length < 2) return 0;
  const count = {};
  tagged.forEach((i) => i.styles.forEach((s) => (count[s] = (count[s] || 0) + 1)));
  const best = Math.max(...Object.values(count));
  return best === tagged.length ? 6 : best >= tagged.length - 1 ? 2 : -4;
}

// ---------- 主程式 ----------
export function recommend(wardrobe, weather, { prefs = {}, festival = null, date = new Date(), recentIds = [] } = {}) {
  const needs = dressNeeds(weather, prefs);
  const ctx = {
    season: seasonNow(date),
    occasion: prefs.occasion || null,
    avoidColors: prefs.avoidColors || [],
    recent: new Set(recentIds),
  };
  const by = (cat) => wardrobe.filter((i) => i.category === cat);
  const tops = by('top'), outers = by('outer'), dresses = by('dress');
  const bottoms = [...by('bottom'), ...by('skirt')];
  const shoes = by('shoes'), bags = by('bag');
  const scarves = by('accessory').filter((a) => subHas(a, '圍巾'));

  const missing = [];
  if (!tops.length && !dresses.length) missing.push('上衣');
  if (!bottoms.length && !dresses.length) missing.push('褲子或裙子');
  if (needs.outer === 'required' && !outers.length) missing.push('外套');
  if (missing.length && !(tops.length && bottoms.length) && !dresses.length) return { needs, outfits: [], missing };

  // 每類先挑分數前幾名，避免組合爆炸
  const topN = (arr, n) => arr.map((it) => ({ it, s: itemFit(it, needs, ctx) })).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.it);
  const T = topN(tops, 8), B = topN(bottoms, 8), D = topN(dresses, 4);
  const O = needs.outer === 'none' ? [null] : needs.outer === 'required' && outers.length ? topN(outers, 5) : [null, ...topN(outers, 5)];
  const S = shoes.length ? topN(shoes, 5) : [null];
  const G = bags.length ? [null, ...topN(bags, 3)] : [null];

  const bases = [];
  T.forEach((t) => B.forEach((b) => bases.push({ top: t, bottom: b })));
  D.forEach((d) => bases.push({ dress: d }));

  const candidates = [];
  for (const base of bases) for (const outer of O) for (const shoe of S) for (const bag of G) {
    const set = { ...base, outer, shoes: shoe, bag };
    set.items = [set.top, set.dress, set.bottom, set.outer, set.shoes, set.bag].filter(Boolean);
    if (hardReject(set, needs)) continue;
    const harmony = colorHarmony(set.items);
    if (harmony.reject) continue;
    let score = harmony.score + styleCoherence(set.items) + festivalScore(set.items, festival);
    score += set.items.reduce((s, i) => s + itemFit(i, needs, ctx), 0);
    if (needs.outer === 'preferred' && !outer) score -= 6;
    if (needs.outer === 'optional' && outer && outer.warmth === 1) score += 2;
    candidates.push({ ...set, score, harmony });
  }
  // 冷天加圍巾
  if (needs.scarf && scarves.length) {
    for (const c of candidates) {
      const scarf = scarves.find((sc) => !colorHarmony([...c.items, sc]).reject);
      if (scarf) { c.items.push(scarf); c.scarf = scarf; }
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  // 挑 3 套：盡量不要重複上衣/下身/洋裝
  const picked = [];
  const used = new Set();
  const keyItems = (c) => [c.top, c.bottom, c.dress].filter(Boolean).map((i) => i.id);
  const pick = (pred, label) => {
    const c = candidates.find((x) => !picked.includes(x) && pred(x) && keyItems(x).every((id) => !used.has(id)))
      || candidates.find((x) => !picked.includes(x) && pred(x) && keyItems(x).some((id) => !used.has(id)));
    if (c) { picked.push({ ...c, label }); keyItems(c).forEach((id) => used.add(id)); }
  };
  const hasAccent = (c) => c.items.some((i) => !isNeutral(famOf(i)));
  const bigNeutral = (c) => [c.top, c.bottom, c.dress, c.outer].filter(Boolean).every((i) => isNeutral(famOf(i)));
  pick(bigNeutral, '日常最穩');
  if (!picked.length) pick(() => true, '日常最穩');
  pick(hasAccent, '有點變化');
  if (festival) pick((c) => festivalScore(c.items, festival) > 0, `${festival.name}應景`);
  else if (ctx.occasion) pick(() => true, '換個感覺');
  // 不夠 3 套就補
  while (picked.length < 3) {
    const before = picked.length;
    pick(() => true, '換個感覺');
    if (picked.length === before) break;
  }
  // 帽子、配件（手錶/飾品/眼鏡/皮帶）：最後再加，顏色不能破壞整體；每套輪流用不同件
  const rank = (arr) => arr.map((it) => ({ it, s: itemFit(it, needs, ctx) })).sort((a, b) => b.s - a.s).map((x) => x.it);
  const hats = rank([...by('hat'), ...by('accessory').filter((a) => subHas(a, '帽'))]);
  const accs = rank(by('accessory').filter((a) => !subHas(a, '圍巾', '帽')));
  const wantHat = (weather.uv ?? 0) >= 6 || needs.band === 'cold';
  const rotate = (arr, n) => arr.slice(n % arr.length).concat(arr.slice(0, n % arr.length));
  picked.forEach((o, idx) => {
    if (hats.length && (wantHat || idx === 1)) {
      const hat = rotate(hats, idx).find((x) => !colorHarmony([...o.items, x]).reject);
      if (hat) { o.items = [...o.items, hat]; o.hat = hat; o.hatReason = wantHat ? ((weather.uv ?? 0) >= 6 ? '紫外線強，戴帽子防曬' : '天冷戴帽子保暖') : null; }
    }
    if (accs.length) {
      const acc = rotate(accs, idx).find((x) => !colorHarmony([...o.items, x]).reject);
      if (acc) { o.items = [...o.items, acc]; o.acc = acc; }
    }
  });
  // 「有點變化」沒找到時，第二套用通用標籤
  return { needs, outfits: picked.slice(0, 3).map((o) => ({ ...o, reasons: explain(o, needs, weather, festival) })), missing };
}

// ---------- 說明文字 ----------
function explain(o, needs, weather, festival) {
  const r = [];
  if (o.harmony.note) r.push(o.harmony.note);
  if (o.outer) r.push(needs.outer === 'required' ? '體感偏涼，要穿外套' : '早晚溫差大，帶件外套方便穿脫');
  if (o.scarf) r.push('天冷加圍巾保暖');
  if (o.hatReason) r.push(o.hatReason);
  if (needs.rainy) r.push('可能下雨，記得帶傘');
  if (festival && festival.tip && o.label.includes(festival.name)) r.push(festival.tip);
  return r;
}

// 給語音播報、通知用的文字
export function itemName(i) {
  if (!i) return '';
  const raw = (primary(i).name || '').split('/')[0];
  const color = raw && !raw.endsWith('色') && !raw.endsWith('藍') && !raw.endsWith('綠') ? raw + '色' : raw;
  const n = i.name || i.sub || '';
  return n.includes(color) ? n : `${color}${n}`;
}
export function outfitSentence(o) {
  return [o.hat, o.scarf, o.outer, o.top, o.dress, o.bottom, o.shoes, o.bag, o.acc].filter(Boolean).map(itemName).join('、');
}
export function speechText(weather, outfits, festival) {
  const lines = [];
  lines.push(`早安，今天${weather.location || ''}${weather.text}，${Math.round(weather.tMin)}到${Math.round(weather.tMax)}度，降雨機率${weather.rainProb ?? 0}%。`);
  if (festival && festival.when === 'today') lines.push(`今天是${festival.name}。`);
  outfits.forEach((o, i) => lines.push(`第${i + 1}套，${o.label}：${outfitSentence(o)}。`));
  if (weather.rainy) lines.push('出門記得帶傘。');
  return lines.join('');
}
