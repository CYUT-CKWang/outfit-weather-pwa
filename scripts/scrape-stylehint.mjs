// 每天由 GitHub Actions 執行：用瀏覽器打開 StyleHint 台灣站，整理熱門穿搭的圖片網址與單品（類別＋色系），
// 存到 data/inspo.json 給 App 右側「參考穿搭」使用。StyleHint 的圖片網址約 5 天失效，所以要每天更新。
// 本機測試：node scripts/scrape-stylehint.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = new URL('../data/inspo.json', import.meta.url);
const SITE = 'https://www.stylehint.com';
const PAGES = Number(process.env.SH_PAGES || 2); // 每頁 100 套
const JP_PAGES = Number(process.env.SH_JP_PAGES || 1); // 日本熱門（GU 穿搭多）
const MAX_DETAIL = Number(process.env.SH_MAX || 220); // 每天最多看幾套的單品明細
const DELAY_MS = 800; // 每個請求間隔，避免造成對方負擔

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 商品名稱 → App 類別（先比對比較特定的字）
const CAT_RULES = [
  ['hat', /(?<!連)帽(?!T|衫|外套)|beanie|\bcap\b|\bhat\b|bucket|キャップ|ハット|ビーニー|ニット帽/i],
  ['skip', /襪|socks?|內衣|bra(?!-feel)|內褲|ソックス|靴下|ショーツ\(下着|インナー/i],
  ['accessory', /圍巾|披肩|領巾|scarf|stole|皮帶|腰帶|belt|手錶|眼鏡|太陽眼鏡|項鍊|耳環|マフラー|ストール|スカーフ|ベルト|メガネ|サングラス|ネックレス|ピアス|イヤリング|手袋/i],
  ['bag', /包|bag|tote|pouch|バッグ|トート|ポーチ|リュック/i],
  ['shoes', /鞋|靴|sneaker|shoe|boot|sandal|loafer|スニーカー|シューズ|ブーツ|サンダル|ローファー|パンプス/i],
  ['dress', /洋裝|連身|dress|jumpsuit|ワンピース|オールインワン|サロペット/i],
  ['skirt', /裙|skirt|スカート/i],
  ['outer', /外套|大衣|夾克|羽絨|風衣|派克|開襟|西裝|jacket|coat|parka|blazer|cardigan|vest|down|blouson|ジャケット|コート|ブルゾン|パーカ(?!ー)|ダウン|カーディガン|ベスト|ジレ|アウター/i],
  ['bottom', /褲|pants|jeans|trousers|shorts|chino|slacks|パンツ|ジーンズ|デニム(?!ジャケット|シャツ)|スラックス|ショーツ|チノ/i],
  ['top', /T恤|T 恤|襯衫|針織|毛衣|上衣|衛衣|帽T|連帽|POLO|背心|shirt|tee|sweater|knit|sweat|hoodie|blouse|top|polo|crew neck|turtleneck|Tシャツ|シャツ|ニット|セーター|スウェット|パーカー|トレーナー|ブラウス|タンクトップ|カットソー|ポロ/i],
];
export function categoryOf(name = '') {
  const hit = CAT_RULES.find(([, re]) => re.test(name));
  return hit ? hit[0] : null;
}

// UNIQLO 顏色名稱（例如 "09 BLACK"）→ App 色系
const COLOR_RULES = [
  ['burgundy', /WINE|BURGUNDY/], ['navy', /NAVY/], ['olive', /OLIVE|KHAKI/], ['beige', /BEIGE|NATURAL|CREAM|CAMEL|OFF WHITE/],
  ['white', /WHITE/], ['black', /BLACK/], ['gray', /GRAY|GREY/], ['brown', /BROWN|MOCHA/], ['pink', /PINK/],
  ['red', /RED/], ['orange', /ORANGE/], ['yellow', /YELLOW|MUSTARD/], ['teal', /TEAL|TURQUOISE/], ['green', /GREEN|MINT/],
  ['purple', /PURPLE|LAVENDER/], ['blue', /BLUE/],
];
export function familyOf(colorName = '', productName = '') {
  const c = colorName.toUpperCase();
  const hit = COLOR_RULES.find(([, re]) => re.test(c));
  if (!hit) return null;
  if (hit[0] === 'blue' && /牛仔|丹寧|jean|denim/i.test(productName)) return 'denim';
  return hit[0];
}

function expiresOf(url) {
  const m = /[?&]Expires=(\d+)/.exec(url || '');
  return m ? Number(m[1]) : null;
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // 記下網站自己呼叫資料時用的標頭（地區、語言），之後用同樣方式讀取
  let siteHeaders = null;
  page.on('request', (req) => {
    if (!siteHeaders && /\/v2\/jp\/outfit\?/.test(req.url())) siteHeaders = req.headers();
  });
  await page.goto(`${SITE}/tw/zh-tw/`, { waitUntil: 'networkidle', timeout: 90000 });
  if (!siteHeaders) throw new Error('沒抓到 StyleHint 的資料請求，網站可能改版');
  const pick = (h) => Object.fromEntries(Object.entries(h).filter(([k]) => /^accept-(region|language)$|^x-sh-/i.test(k)));
  const headers = pick(siteHeaders);

  const get = (path) => page.evaluate(async ({ path, headers }) => {
    const r = await fetch(path, { headers, credentials: 'include' });
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    return r.json();
  }, { path, headers });

  // 1. 熱門穿搭列表：台灣（UNIQLO 為主）＋日本（GU 的穿搭比較多）
  const list = [];
  for (const [country, pages] of [['Taiwan', PAGES], ['Japan', JP_PAGES]]) {
    for (let p = 1; p <= pages; p++) {
      const q = new URLSearchParams({ result_limit: '100', page: String(p), option_location_country: country, option_gender: '0', option_recency: '1', ranking_manner: 'daily_ranking', ie_cache_fix: String(Date.now()) });
      const d = await get(`/v2/jp/outfit?${q}`);
      list.push(...(d.outfit_list || []).map((o) => ({ ...o, _country: country })));
      if (!d.next_page_flg) break;
      await sleep(DELAY_MS);
    }
  }
  const seenIds = new Set();
  const uniq = list.filter((o) => !seenIds.has(o.id_outfit) && seenIds.add(o.id_outfit));
  // 台灣和日本交錯，讓兩邊都有
  const tw = uniq.filter((o) => o._country === 'Taiwan'), jp = uniq.filter((o) => o._country === 'Japan');
  const mixed = [];
  for (let i = 0; i < Math.max(tw.length, jp.length); i++) { if (tw[i]) mixed.push(tw[i]); if (jp[i]) mixed.push(jp[i]); }

  // 2. 每套的單品明細（類別、顏色、性別）
  const out = [];
  for (const o of mixed.slice(0, MAX_DETAIL)) {
    try {
      const d = await get(`/v1/jp/outfit/${o.id_outfit}`);
      const items = (d.tagged_item_list || []).map((t) => ({
        name: t.product_name || '',
        category: categoryOf(t.product_name),
        family: familyOf(t.color_name, t.product_name),
      })).filter((t) => t.category && t.category !== 'skip');
      // 性別：看單品標示的 WOMEN / MEN 哪個多
      const g = (d.tagged_item_list || []).map((t) => t.gender);
      const w = g.filter((x) => x === 'WOMEN').length, m = g.filter((x) => x === 'MEN').length;
      const gender = w > m ? 'women' : m > w ? 'men' : '';
      const brands = [...new Set((d.tagged_item_list || []).map((t) => t.brand_name).filter(Boolean))];
      const img = o.source_image_url;
      if (items.length && img) {
        out.push({
          id: `sh-${o.id_outfit}`,
          source: 'stylehint',
          url: `${SITE}/tw/zh-tw/outfit/${o.id_outfit}`,
          img,
          expires: expiresOf(img),
          gender,
          stars: o.star_count || 0,
          brands,
          items,
        });
      }
    } catch (e) {
      console.warn('略過', o.id_outfit, e.message);
    }
    await sleep(DELAY_MS);
  }
  await browser.close();

  // 3. 和其他來源（Pinkoi）合併後寫檔
  let others = [];
  try { others = JSON.parse(readFileSync(OUT, 'utf8')).items.filter((x) => x.source !== 'stylehint'); } catch (_) {}
  if (out.length < 10) throw new Error(`只抓到 ${out.length} 套，可能網站改版，保留舊資料`);
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items: [...out, ...others] }, null, 0) + '\n');
  console.log(`StyleHint：列表 ${uniq.length} 套，存入 ${out.length} 套（含 GU ${out.filter((x) => x.brands.includes('GU')).length} 套）`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
