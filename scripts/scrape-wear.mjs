// 每天由 GitHub Actions 執行：讀 WEAR（日本穿搭網站）的人氣穿搭，整理圖片網址與單品（類別＋色系），
// 合併到 data/inspo.json。只讀公開頁面（遵守 robots.txt，不碰 /_next/data/），每個請求間隔幾秒。
// 本機測試：node scripts/scrape-wear.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = new URL('../data/inspo.json', import.meta.url);
const SITE = 'https://wear.jp';
const LISTS = ['/men-coordinate/', '/women-coordinate/'];
const MAX_DETAIL = Number(process.env.WEAR_MAX || 80); // 每天最多看幾套的單品明細
const DELAY_MS = Number(process.env.WEAR_DELAY || 3000);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// WEAR 類別 keyword → App 類別
const SCARF = /stole-shawl|muffler|neck-warmer|bandana-scarf/;
export function categoryOf(cat = '', child = '') {
  switch (cat) {
    case 'tops': return child === 'cardigan' ? 'outer' : 'top';
    case 'jacket-outerwear': return 'outer';
    case 'pants': return 'bottom';
    case 'skirt': return 'skirt';
    case 'onepiece': case 'allinone-salopette': return 'dress';
    case 'bag': return 'bag';
    case 'shoes': return 'shoes';
    case 'hat': return 'hat';
    case 'fashion-accessories': return /belt|sunglasses|eyeglasses|stole-shawl|muffler|neck-warmer|gloves/.test(child) ? 'accessory' : null;
    case 'accessory': case 'wrist-watch': return 'accessory';
    case 'wallet-accessory': return SCARF.test(child) ? 'accessory' : null;
    default: return null;
  }
}

// WEAR 色系（例如「ブラック系」）→ App 色系
const COLOR_RULES = [
  ['navy', /ネイビー/], ['white', /ホワイト/], ['black', /ブラック/], ['gray', /グレー|シルバー/], ['beige', /ベージュ|アイボリー|クリーム/],
  ['brown', /ブラウン|キャメル/], ['olive', /カーキ|オリーブ/], ['burgundy', /ワイン|ボルドー/], ['pink', /ピンク/], ['red', /レッド/],
  ['orange', /オレンジ/], ['yellow', /イエロー|ゴールド/], ['green', /グリーン/], ['purple', /パープル/], ['blue', /ブルー/],
];
export function familyOf(group = '', name = '', child = '') {
  const hit = COLOR_RULES.find(([, re]) => re.test(group));
  if (!hit) return null;
  if (hit[0] === 'blue' && /denim|デニム/i.test(`${child}${name}`)) return 'denim';
  return hit[0];
}

const nextData = (html) => {
  const m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  return m ? JSON.parse(m[1]) : null;
};

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ja-JP' });
  const page = await ctx.newPage();
  // 圖片、廣告等不用載入，只要頁面資料
  await page.route('**/*', (r) => (['document', 'script', 'xhr', 'fetch'].includes(r.request().resourceType()) && /wear\.jp/.test(r.request().url()) ? r.continue() : r.abort()));

  // 1. 人氣穿搭列表（男、女各一頁）
  const tiles = [];
  for (const path of LISTS) {
    await page.goto(SITE + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const d = await page.evaluate(() => JSON.parse(document.querySelector('#__NEXT_DATA__')?.textContent || '{}'));
    const fb = d?.props?.pageProps?.fallback || {};
    const key = Object.keys(fb).find((k) => /ContentTiles/.test(k));
    for (const t of (key && fb[key].content_tiles) || []) {
      const c = t.coordinate_tile && t.coordinate_tile.coordinate;
      if (c && c.id && c.member && c.member.user_name) tiles.push(c);
    }
    await sleep(DELAY_MS);
  }
  const seen = new Set();
  const list = tiles.filter((c) => !seen.has(c.id) && seen.add(c.id));
  // 男女交錯，兩邊數量差不多
  const men = list.filter((c) => c.sex_id === 1), women = list.filter((c) => c.sex_id !== 1);
  const mixed = [];
  for (let i = 0; mixed.length < list.length; i++) { if (men[i]) mixed.push(men[i]); if (women[i]) mixed.push(women[i]); if (!men[i] && !women[i]) break; }

  // 2. 每套的單品明細
  const out = [];
  for (const c of mixed.slice(0, MAX_DETAIL)) {
    const url = `${SITE}/${encodeURIComponent(c.member.user_name)}/${c.id}/`;
    try {
      const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (!res || !res.ok()) throw new Error(String(res && res.status()));
      const pp = nextData(await page.content())?.props?.pageProps || {};
      const co = pp.coordinate || c;
      const items = (pp.coordinateItems || []).map((ci) => {
        const it = ci.item || {};
        const cat = (it.item_category || {}).keyword || '';
        const child = (it.item_child_category || {}).keyword || '';
        return { name: it.name || '', category: categoryOf(cat, child), family: familyOf((ci.color_group || {}).name, it.name, child) };
      }).filter((t) => t.category);
      const img = (co.image && (co.image.url_500 || co.image.url_1000)) || (c.image && (c.image.url_1000 || c.image.url_276));
      if (items.length && img) {
        out.push({
          id: `wear-${c.id}`,
          source: 'wear',
          url,
          img,
          expires: null, // WEAR 圖片網址不會過期
          gender: co.sex_id === 1 ? 'men' : co.sex_id === 2 ? 'women' : '',
          stars: (co.like_count || co.save_count || 0),
          items,
        });
      }
    } catch (e) {
      console.warn('略過', c.id, e.message);
    }
    await sleep(DELAY_MS);
  }
  await browser.close();

  // 3. 和其他來源合併後寫檔
  if (out.length < 10) throw new Error(`只抓到 ${out.length} 套，可能網站改版，保留舊資料`);
  let others = [];
  try { others = JSON.parse(readFileSync(OUT, 'utf8')).items.filter((x) => x.source !== 'wear'); } catch (_) {}
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items: [...others, ...out] }) + '\n');
  console.log(`WEAR：列表 ${list.length} 套，存入 ${out.length} 套`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
