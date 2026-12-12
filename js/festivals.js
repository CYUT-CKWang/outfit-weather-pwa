// 台灣節日與穿搭建議。農曆節日先寫死 2026–2028 的國曆日期，之後每年補上。
// colors：建議色系（color.js 的 family key）；avoid：建議避開；window：節日前幾天就開始提示

const LUNAR = {
  2026: { eve: '02-16', cny: '02-17', lantern: '03-03', qingming: '04-05', dragon: '06-19', qixi: '08-19', moon: '09-25' },
  2027: { eve: '02-05', cny: '02-06', lantern: '02-20', qingming: '04-05', dragon: '06-09', qixi: '08-08', moon: '09-15' },
  2028: { eve: '01-25', cny: '01-26', lantern: '02-09', qingming: '04-04', dragon: '05-28', qixi: '08-26', moon: '10-03' },
};

const FESTIVALS = [
  { key: 'newyear', name: '元旦', date: '01-01', colors: ['white', 'red', 'beige'], tip: '新年新氣象，穿乾淨明亮的顏色' },
  { key: 'eve', name: '除夕', lunar: 'eve', colors: ['red', 'burgundy', 'beige', 'white'], avoid: ['black'], tip: '圍爐吃年夜飯，帶一點紅色或酒紅最喜氣，避免全身黑' },
  { key: 'cny', name: '春節', lunar: 'cny', days: 5, colors: ['red', 'burgundy', 'beige', 'white', 'yellow'], avoid: ['black'], tip: '走春拜年，紅色、酒紅、米白都很討喜，避免全黑或全白' },
  { key: 'valentine', name: '西洋情人節', date: '02-14', colors: ['pink', 'red', 'white', 'burgundy'], tip: '約會穿搭，粉色、酒紅或乾淨白色加分', styles: ['約會'] },
  { key: 'lantern', name: '元宵節', lunar: 'lantern', colors: ['red', 'yellow', 'beige'], tip: '晚上看燈會，注意保暖並穿好走的鞋' },
  { key: 'qingming', name: '清明節', lunar: 'qingming', colors: ['black', 'white', 'gray', 'navy', 'beige'], avoid: ['red', 'pink', 'orange', 'yellow'], tip: '掃墓以素色、好活動為主，避免鮮豔顏色', styles: ['休閒'] },
  { key: 'mother', name: '母親節', rule: 'mother', colors: ['pink', 'white', 'beige', 'red'], tip: '陪媽媽吃飯，溫柔的粉色或米白很適合' },
  { key: 'dragon', name: '端午節', lunar: 'dragon', colors: ['white', 'beige', 'green', 'teal', 'blue'], tip: '天氣熱，選透氣淺色；看龍舟記得防曬' },
  { key: 'father', name: '父親節', date: '08-08', colors: ['navy', 'white', 'blue', 'beige'], tip: '陪爸爸吃飯，簡單有質感的藍白色系' },
  { key: 'qixi', name: '七夕情人節', lunar: 'qixi', colors: ['pink', 'red', 'white', 'purple'], tip: '約會穿搭，粉色、紫色或白色都浪漫', styles: ['約會'] },
  { key: 'moon', name: '中秋節', lunar: 'moon', colors: ['beige', 'brown', 'olive', 'denim', 'yellow'], avoid: ['white'], tip: '烤肉賞月，穿耐髒好活動的深色或大地色，避免淺色白衣' },
  { key: 'teacher', name: '教師節', date: '09-28', colors: [], tip: '' },
  { key: 'national', name: '國慶日', date: '10-10', colors: ['red', 'white', 'navy', 'blue'], tip: '紅白藍配色應景又不突兀' },
  { key: 'halloween', name: '萬聖節', date: '10-31', colors: ['black', 'orange', 'purple'], tip: '黑色加一點橘色或紫色就很有氣氛' },
  { key: 'xmas', name: '聖誕節', date: '12-25', window: 1, colors: ['red', 'burgundy', 'green', 'white', 'olive'], tip: '酒紅、墨綠搭白色，聖誕感又不會太浮誇' },
  { key: 'nye', name: '跨年', date: '12-31', colors: ['black', 'white', 'burgundy', 'yellow'], tip: '晚上戶外很冷，多帶一件外套，黑色加一點亮點最有派對感' },
].filter((f) => f.colors.length);

function ymd(d) {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
}

function secondSundayOfMay(year) {
  const d = new Date(Date.UTC(year, 4, 1));
  const first = (7 - d.getUTCDay()) % 7; // 第一個星期日
  return `05-${String(1 + first + 7).padStart(2, '0')}`;
}

function festivalDate(f, year) {
  if (f.date) return `${year}-${f.date}`;
  if (f.rule === 'mother') return `${year}-${secondSundayOfMay(year)}`;
  if (f.lunar) return LUNAR[year] && LUNAR[year][f.lunar] ? `${year}-${LUNAR[year][f.lunar]}` : null;
  return null;
}

const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// 回傳今天的節日（含春節連假、節日前一天的提示）
export function getFestival(date = new Date()) {
  const today = typeof date === 'string' ? date : ymd(date);
  const year = Number(today.slice(0, 4));
  for (const f of FESTIVALS) {
    const start = festivalDate(f, year);
    if (!start) continue;
    const end = addDays(start, (f.days || 1) - 1);
    if (today >= start && today <= end) return { ...f, when: 'today', dateStr: start };
    if (f.window && today >= addDays(start, -f.window) && today < start) return { ...f, when: 'soon', dateStr: start };
  }
  return null;
}

// 接下來 N 天內的節日（顯示「快到了」用）
export function upcomingFestival(date = new Date(), within = 7) {
  const today = typeof date === 'string' ? date : ymd(date);
  for (let i = 1; i <= within; i++) {
    const f = getFestival(addDays(today, i));
    if (f && f.when === 'today') return { ...f, inDays: i };
  }
  return null;
}
