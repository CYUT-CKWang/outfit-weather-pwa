// 每天由 GitHub Actions 執行：在 Pinkoi 搜尋「顏色＋類別」（例如「海軍藍 外套」），
// 每組留幾件標題確實含該顏色的服飾，存到 data/inspo.json 給 App 右側「參考穿搭」使用。
// 本機測試：node scripts/scrape-pinkoi.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = new URL('../data/inspo.json', import.meta.url);
const SITE = 'https://www.pinkoi.com';
const PER_QUERY = Number(process.env.PK_PER || 4);
const DELAY_MS = 1200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// App 色系 → 搜尋用字（第一個用來搜尋，其他用來確認標題）
const COLORS = {
  black: ['黑色', '黑'], white: ['白色', '白'], gray: ['灰色', '灰'], beige: ['米色', '卡其', '奶茶', '杏'],
  navy: ['海軍藍', '深藍', '藏青'], denim: ['牛仔', '丹寧'], brown: ['咖啡色', '棕', '駝'], burgundy: ['酒紅'],
  olive: ['軍綠', '橄欖'], pink: ['粉色', '粉紅'],
};
const CATS = { top: '上衣', outer: '外套', bottom: '長褲', skirt: '裙子', dress: '洋裝', shoes: '鞋', bag: '包包', hat: '帽子' };
const BAD = /狗|貓|寵物|兒童|童裝|嬰|寶寶|布料|紙型|娃娃|手機殼|貼紙|材料包|課程|體驗/;
const GENDER = { 20: 'men', 30: 'women' };

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${SITE}/search?q=${encodeURIComponent('外套')}`, { waitUntil: 'domcontentloaded', timeout: 90000 });

  const out = [];
  const seen = new Set();
  for (const [fam, words] of Object.entries(COLORS)) {
    for (const [cat, catWord] of Object.entries(CATS)) {
      if (fam === 'denim' && !['outer', 'bottom', 'skirt', 'dress', 'top'].includes(cat)) continue;
      const q = `${words[0]} ${catWord}`;
      try {
        const d = await page.evaluate(async (q) => {
          const r = await fetch(`/apiv3/search/search_product?page=1&q=${encodeURIComponent(q)}`, { credentials: 'include' });
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        }, q);
        let n = 0;
        for (const p of d.products || []) {
          if (n >= PER_QUERY) break;
          const title = p.title || '';
          if (!p.tid || seen.has(p.tid) || p._ad || BAD.test(title)) continue;
          if (!words.some((w) => title.includes(w))) continue; // 標題要真的有這個顏色
          if (!title.includes(catWord.slice(0, 1)) && cat !== 'bottom') continue; // 標題要提到類別（褲子名稱太多樣，放寬）
          seen.add(p.tid);
          n++;
          out.push({
            id: `pk-${p.tid}`,
            source: 'pinkoi',
            url: `${SITE}/product/${p.tid}`,
            img: `https://cdn01.pinkoi.com/product/${p.tid}/0/${p.irev || 1}/500x0.jpg`,
            gender: GENDER[p.subcategory] || '',
            title: title.slice(0, 60),
            items: [{ category: cat, family: fam, name: title.slice(0, 40) }],
          });
        }
      } catch (e) {
        console.warn('略過', q, e.message);
      }
      await sleep(DELAY_MS);
    }
  }
  await browser.close();

  let others = [];
  try { others = JSON.parse(readFileSync(OUT, 'utf8')).items.filter((x) => x.source !== 'pinkoi'); } catch (_) {}
  if (out.length < 10) throw new Error(`只抓到 ${out.length} 件，可能網站改版，保留舊資料`);
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items: [...others, ...out] }) + '\n');
  console.log(`Pinkoi：存入 ${out.length} 件`);
}

main().catch((e) => { console.error(e); process.exit(1); });
