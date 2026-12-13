// 免費的裝置端 AI 類別辨識：用開源 CLIP 模型在 iPhone 上直接跑（transformers.js）。
// 第一次使用會下載模型（約 150 MB，之後會快取），之後可離線使用，不會產生任何費用。

// 套件檔放在本站 vendor/ 裡自己提供（@huggingface/transformers 3.8.1），不從外部 CDN 載入程式碼，避免 CDN 被竄改。
const VENDOR = new URL('../vendor/transformers/', import.meta.url).href;
const LIB_URL = VENDOR + 'transformers.min.js';
const MODEL_ID = 'Xenova/clip-vit-base-patch32';

// 英文描述 → App 內的類別、細項
const LABELS = [
  ['a photo of a t-shirt', 'top', 'T 恤'],
  ['a photo of a shirt with buttons', 'top', '襯衫'],
  ['a photo of a sweater', 'top', '毛衣/針織'],
  ['a photo of a hoodie', 'top', '帽 T'],
  ['a photo of a sweatshirt', 'top', '大學 T'],
  ['a photo of a jacket', 'outer', '夾克'],
  ['a photo of a coat', 'outer', '大衣'],
  ['a photo of a down puffer jacket', 'outer', '羽絨外套'],
  ['a photo of a blazer', 'outer', '西裝外套'],
  ['a photo of a cardigan', 'outer', '開襟衫'],
  ['a photo of jeans', 'bottom', '牛仔褲'],
  ['a photo of trousers', 'bottom', '長褲'],
  ['a photo of shorts', 'bottom', '短褲'],
  ['a photo of a skirt', 'skirt', '裙子'],
  ['a photo of a dress', 'dress', '洋裝'],
  ['a photo of sneakers', 'shoes', '運動鞋'],
  ['a photo of leather shoes', 'shoes', '皮鞋'],
  ['a photo of boots', 'shoes', '靴子'],
  ['a photo of sandals', 'shoes', '涼鞋'],
  ['a photo of a bag', 'bag', '包包'],
  ['a photo of a hat', 'hat', '帽子'],
  ['a photo of a baseball cap', 'hat', '棒球帽'],
  ['a photo of a knit beanie', 'hat', '毛帽'],
  ['a photo of a scarf', 'accessory', '圍巾'],
  ['a photo of a belt', 'accessory', '皮帶'],
  ['a photo of a watch', 'accessory', '手錶'],
  ['a photo of glasses', 'accessory', '眼鏡'],
  ['a photo of jewelry', 'accessory', '飾品'],
];

let classifierPromise;

export function isModelLoading() {
  return !!classifierPromise;
}

async function getClassifier(onProgress) {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { pipeline, env } = await import(LIB_URL);
      env.allowLocalModels = false;
      env.backends.onnx.wasm.wasmPaths = VENDOR; // 執行引擎也用本站的檔案
      return pipeline('zero-shot-image-classification', MODEL_ID, {
        dtype: 'q8',
        progress_callback: (p) => {
          if (onProgress && p.status === 'progress' && p.total) onProgress(Math.round((p.loaded / p.total) * 100), p.file);
        },
      });
    })().catch((e) => {
      classifierPromise = null;
      throw e;
    });
  }
  return classifierPromise;
}

// imageUrl: object URL / data URL。回傳 [{category, sub, score}]（前 3 名）
export async function guessCategory(imageUrl, onProgress) {
  const clf = await getClassifier(onProgress);
  const out = await clf(imageUrl, LABELS.map((l) => l[0]));
  return out.slice(0, 3).map((r) => {
    const l = LABELS.find((x) => x[0] === r.label);
    return { category: l[1], sub: l[2], score: r.score };
  });
}
