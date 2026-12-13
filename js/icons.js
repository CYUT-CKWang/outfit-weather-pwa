// 沒有照片的單品：用「類別圖示＋主色」自動畫一張小圖（SVG，不需要網路）
const NS = 'http://www.w3.org/2000/svg';

// viewBox 0 0 100 100 的簡單剪影
const PATHS = {
  top: 'M35 15 L20 22 L8 40 L20 47 L26 38 L26 88 L74 88 L74 38 L80 47 L92 40 L80 22 L65 15 Q50 26 35 15 Z',
  outer: 'M34 12 L18 20 L8 60 L20 62 L24 44 L24 90 L48 90 L48 30 L40 14 Z M66 12 L82 20 L92 60 L80 62 L76 44 L76 90 L52 90 L52 30 L60 14 Z',
  bottom: 'M28 10 L72 10 L80 92 L58 92 L50 38 L42 92 L20 92 Z',
  skirt: 'M34 14 L66 14 L84 86 L16 86 Z',
  dress: 'M38 8 L42 8 Q50 18 58 8 L62 8 L62 26 L70 40 L84 90 L16 90 L30 40 L38 26 Z',
  shoes: 'M10 62 L10 44 L30 42 Q44 56 62 58 L84 62 Q94 66 92 76 L10 76 Z',
  bag: 'M18 38 L82 38 L88 88 L12 88 Z M36 38 Q36 16 50 16 Q64 16 64 38 L58 38 Q58 22 50 22 Q42 22 42 38 Z',
  hat: 'M30 58 Q30 24 50 24 Q70 24 70 58 Z M12 60 Q50 52 88 60 Q88 70 50 70 Q12 70 12 60 Z',
  watch: 'M40 8 L60 8 L60 30 L40 30 Z M40 70 L60 70 L60 92 L40 92 Z M50 28 A22 22 0 1 0 50.01 28 Z M50 36 A14 14 0 1 1 49.99 36 Z',
  belt: 'M6 42 L94 42 L94 58 L6 58 Z M60 36 L78 36 L78 64 L60 64 Z M64 40 L74 40 L74 60 L64 60 Z',
  glasses: 'M8 42 L44 42 L42 62 Q26 70 12 62 Z M56 42 L92 42 L88 62 Q74 70 58 62 Z M44 44 L56 44 L56 49 L44 49 Z',
  scarf: 'M24 14 L76 14 L76 30 L60 30 L60 90 L44 90 L44 30 L24 30 Z',
  accessory: 'M50 20 A30 30 0 1 0 50.01 20 Z M50 32 A18 18 0 1 1 49.99 32 Z',
};

// 太淺的顏色加深一點邊線，看得清楚
function strokeFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 200 ? '#bbb' : 'rgba(0,0,0,.25)';
}

const SUB_ICON = [[/錶/, 'watch'], [/皮帶|腰帶/, 'belt'], [/眼鏡|墨鏡/, 'glasses'], [/圍巾|領巾/, 'scarf'], [/帽/, 'hat']];

// sub：細項名稱（例如「手錶」），配件會依細項換圖示
export function categoryIcon(category, hex = '#cccccc', sub = '') {
  if (category === 'accessory' || category === 'hat') {
    const m = SUB_ICON.find(([re]) => re.test(sub || ''));
    if (m) category = m[1];
  }
  const color = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#cccccc';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'cat-icon');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[category] || PATHS.accessory);
  p.setAttribute('fill', color);
  p.setAttribute('fill-rule', 'evenodd');
  p.setAttribute('stroke', strokeFor(color));
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}
