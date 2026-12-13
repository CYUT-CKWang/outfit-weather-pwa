// 使用說明與版本更新紀錄（設定頁最上面），更新後第一次打開會提示
export const APP_VERSION = 'v2.5';

export const CHANGELOG = [
  {
    v: 'v2.5', date: '2026-12-13', notes: [
      '參考穿搭多了兩個來源：日本最大的穿搭網站 WEAR，以及 StyleHint 上的 GU 穿搭',
      '參考照下方會標出來源（StyleHint・GU、WEAR、Pinkoi），點照片可以到原網站看單品',
    ],
  },
  {
    v: 'v2.4', date: '2026-12-13', notes: [
      '新增「購物車」：在外面看到想買的東西先拍下來，App 會算出能跟衣櫃搭出幾套，用人體模型列出最好看的 3 套，並給一句結論',
      '衣櫃已經有同類別、同色系的單品時，會提醒你小心重複買',
      '買了之後按「已購買，移到衣櫃」就會自動加進衣櫃',
      '新增和編輯衣物的頁面右上角有 ✕，可以直接返回',
    ],
  },
  {
    v: 'v2.3', date: '2026-12-13', notes: [
      '穿搭左邊改成人體模型，帽子、圍巾、外套、上衣、包包、手錶、皮帶、褲子、鞋子都放在身上對應的位置',
      '點任何單品可以放大看照片、名稱和品牌',
      '同一頁的三套穿搭不會再出現同一張參考照，「換一張」也會跳過別套用過的照片',
    ],
  },
  {
    v: 'v2.2', date: '2026-12-13', notes: [
      '新增照片後，AI 會自動辨識顏色、類別和名稱，猜錯再手動改（也可以按「重新辨識」）',
      '名稱改成依類別的下拉選單，品牌改成下拉選單（UNIQLO、GU、NET、Agility 等），兩者都可以選「其他」自己輸入',
      '拿掉商品編號欄位（以前填的編號仍保留在資料裡）',
      '更新不會動到衣櫃資料，舊的名稱和品牌會照樣顯示',
    ],
  },
  {
    v: 'v2.1', date: '2026-12-13', notes: [
      '季節回顧：每季最後 14 天，「今日」頁會列出本季最常出現的 3 套組合，附上穿了幾次、推薦了幾次，並和 StyleHint 熱門穿搭比對給你一句鼓勵',
      '「設定」可以隨時看各季的回顧',
      '穿著紀錄改成保留一年，推薦紀錄也會記下來；匯出備份會一起帶走這些紀錄',
    ],
  },
  {
    v: 'v2', date: '2026-12-13', notes: [
      '衣櫃縮圖加上類別標籤；沒有照片的單品會自動畫出「類別圖示＋顏色」小圖',
      '新增「帽子」類別，推薦時會依紫外線和氣溫加上帽子',
      '穿搭改成由帽子往下排到鞋子，配件放在對應的位置（眼鏡在頭旁、項鍊在脖子旁、手錶和包包在手邊、皮帶在腰間）',
      '每套穿搭右邊顯示參考穿搭照，並可一鍵搜尋 StyleHint／Pinkoi',
      '資安加強：AI 辨識程式改由本站提供、查天氣只送大約位置、還原備份會檢查內容',
    ],
  },
  {
    v: 'v1', date: '2026-12-12', notes: [
      '衣櫃資料庫：拍照新增單品、自動抓顏色、AI 猜類別，資料只存在 iPhone',
      '依天氣、台灣節日與色彩學推薦 3 套穿搭，可語音播報',
    ],
  },
];

const USAGE = [
  '用 Safari 打開網站 → 分享 → 「加入主畫面」，就能像 App 一樣使用',
  '到「衣櫃」按右下角 ＋ 拍照或選照片，AI 會自動填好顏色、類別和名稱，確認後儲存；沒照片也可以直接從選單挑名稱',
  '「今日」會依天氣和節日給 3 套穿搭，按「今天穿這套」會記錄，之後兩天會避開重複',
  '右邊的參考照不確定時會問你「像嗎？」，按 👍／👎 之後會越來越準',
  '每季最後 14 天，「今日」頁會出現本季最常穿的 3 套組合回顧',
  '在「設定」填體質、場合、通勤方式和不想穿的顏色，推薦會更貼近你',
  '看到想買的東西，到「購物車」拍下來，看看跟衣櫃好不好搭、有沒有重複買',
  '資料只存在這支 iPhone，記得偶爾到「設定」匯出備份',
];

function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (v != null && v !== false) n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
  return n;
}

export function renderHelp(root) {
  root.replaceChildren(
    h('details', { class: 'help', open: true },
      h('summary', {}, `使用說明（目前版本 ${APP_VERSION}）`),
      h('ol', {}, USAGE.map((u) => h('li', {}, u)))),
    h('details', { class: 'help' },
      h('summary', {}, '版本更新說明'),
      CHANGELOG.map((c) => h('div', { class: 'ver' },
        h('strong', {}, `${c.v}（${c.date}）`),
        h('ul', {}, c.notes.map((n) => h('li', {}, n)))))));
}

// 更新後第一次打開：回傳新版本的重點（只回傳一次），沒有就回傳 null
export function checkNewVersion() {
  const seen = localStorage.getItem('seen-version');
  localStorage.setItem('seen-version', APP_VERSION);
  if (seen === APP_VERSION) return null;
  if (!seen && !localStorage.getItem('outfit-prefs') && !localStorage.getItem('weather-cache')) return null; // 全新使用者不用跳更新提示
  return CHANGELOG[0];
}
