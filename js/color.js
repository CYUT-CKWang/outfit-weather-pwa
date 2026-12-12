// 顏色工具：從照片抓主色、把顏色歸到中文色系。全部在手機上計算，不用網路。

export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h *= 60;
  }
  return [h, s, l];
}

// 色系定義。neutral = 中性色（黑白灰米卡其丹寧等，幾乎什麼都能配）。
export const COLOR_FAMILIES = {
  black: { name: '黑', neutral: true },
  white: { name: '白', neutral: true },
  gray: { name: '灰', neutral: true },
  beige: { name: '米/卡其', neutral: true },
  brown: { name: '棕/咖啡', neutral: true },
  navy: { name: '海軍藍', neutral: true },
  denim: { name: '丹寧藍', neutral: true },
  olive: { name: '軍綠', neutral: true },
  red: { name: '紅', neutral: false },
  burgundy: { name: '酒紅', neutral: false },
  pink: { name: '粉', neutral: false },
  orange: { name: '橘', neutral: false },
  yellow: { name: '黃', neutral: false },
  green: { name: '綠', neutral: false },
  teal: { name: '湖水綠', neutral: false },
  blue: { name: '藍', neutral: false },
  purple: { name: '紫', neutral: false },
};

export function colorFamily(hex) {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  if (l < 0.13) return 'black';
  if (l > 0.9 && s < 0.35) return 'white';
  if (s < 0.12) return l < 0.2 ? 'black' : l > 0.85 ? 'white' : 'gray';
  // 低彩度的暖色 → 米/卡其/棕
  if (h >= 20 && h < 55 && s < 0.5) return l > 0.55 ? 'beige' : 'brown';
  if (h >= 15 && h < 45 && l < 0.4) return 'brown';
  if (h >= 55 && h < 90 && s < 0.45 && l < 0.5) return 'olive';
  if (h >= 200 && h < 245) {
    if (l < 0.3) return 'navy';
    if (s < 0.45) return 'denim';
    return 'blue';
  }
  if (h < 12 || h >= 340) {
    if (l < 0.35) return 'burgundy';
    if (l > 0.7) return 'pink';
    return 'red';
  }
  if (h >= 300 && h < 340) return l > 0.6 ? 'pink' : h > 320 && l < 0.35 ? 'burgundy' : 'purple';
  if (h < 40) return 'orange';
  if (h < 65) return 'yellow';
  if (h < 160) return 'green';
  if (h < 200) return 'teal';
  if (h < 245) return 'blue';
  return 'purple';
}

export function describeColor(hex) {
  const key = colorFamily(hex);
  return { hex, family: key, name: COLOR_FAMILIES[key].name, neutral: COLOR_FAMILIES[key].neutral };
}

// 從圖片抓 3 個主要顏色（k-means）。只看中間 70% 區域，減少背景干擾。
export function extractColors(img, k = 3) {
  const size = 80;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
  const cx = sw * 0.15, cy = sh * 0.15;
  ctx.drawImage(img, cx, cy, sw * 0.7, sh * 0.7, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // 先估計背景色（四個角落的平均），跟背景很像的像素權重降低
  const corner = (x, y) => { const i = (y * size + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const corners = [corner(0, 0), corner(size - 1, 0), corner(0, size - 1), corner(size - 1, size - 1)];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, p) => s + p[c], 0) / 4);

  const px = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const p = [data[i], data[i + 1], data[i + 2]];
    const d = Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]);
    if (d < 25) continue; // 太像背景就跳過
    px.push(p);
  }
  const points = px.length > 200 ? px : Array.from({ length: data.length / 4 }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);

  // k-means
  let centers = Array.from({ length: k }, (_, i) => points[Math.floor(((i + 0.5) / k) * points.length)].slice());
  let assign = new Array(points.length).fill(0);
  for (let iter = 0; iter < 10; iter++) {
    for (let p = 0; p < points.length; p++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (points[p][0] - centers[c][0]) ** 2 + (points[p][1] - centers[c][1]) ** 2 + (points[p][2] - centers[c][2]) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      assign[p] = best;
    }
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
    points.forEach((p, i) => { const s = sums[assign[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    centers = sums.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[i]));
  }
  const counts = new Array(k).fill(0);
  assign.forEach((a) => counts[a]++);
  // 同一色系只留比例最大的那個（合併比例）
  const byFamily = new Map();
  centers
    .map((c, i) => ({ ...describeColor(rgbToHex(...c)), ratio: counts[i] / points.length }))
    .sort((a, b) => b.ratio - a.ratio)
    .forEach((c) => {
      const prev = byFamily.get(c.family);
      if (prev) prev.ratio += c.ratio;
      else byFamily.set(c.family, c);
    });
  return [...byFamily.values()].filter((c) => c.ratio > 0.05).sort((a, b) => b.ratio - a.ratio);
}

// 從圖片上某一點取色（給使用者點照片修正主色用）
export function pickColorAt(img, xRatio, yRatio) {
  const canvas = document.createElement('canvas');
  canvas.width = 9; canvas.height = 9;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sw = img.naturalWidth, sh = img.naturalHeight;
  ctx.drawImage(img, xRatio * sw - 4, yRatio * sh - 4, 9, 9, 0, 0, 9, 9);
  const d = ctx.getImageData(0, 0, 9, 9).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  return describeColor(rgbToHex(r / n, g / n, b / n));
}
