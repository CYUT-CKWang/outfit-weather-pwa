# 今天穿什麼（outfit-weather-pwa）

衣櫃管理與每日天氣穿搭推薦的 iPhone 網頁 App（PWA）。

- **全部免費**：照片辨識在 iPhone 上執行，不呼叫付費 AI；網站用 GitHub Pages 免費架設。
- **資料只在你的手機**：衣服照片與資料存在 iPhone 本機（IndexedDB），不會上傳到 GitHub 或任何伺服器。可在「設定」匯出備份。

## 目前進度

| 步驟 | 內容 | 狀態 |
| --- | --- | --- |
| 1 | 衣櫃資料庫：拍照、自動抓顏色、AI 猜類別、UNIQLO 商品編號 | ✅ 完成 |
| 2 | 天氣與台灣節日推薦引擎（每次 3 套，色彩學把關） | 待做 |
| 3 | UNIQLO StyleHint / Pinkoi 參考連結與缺件建議 | 待做 |
| 4 | iPhone 捷徑「鬧鐘停止」自動播報 | 待做 |

## 功能說明（步驟 1）

- **拍照建檔**：點右下角 ＋，拍照或從相簿選。照片會自動縮小再存，節省空間。
- **自動抓顏色**：從照片中間區域抓出主要顏色，並歸類成中文色系（黑、白、灰、米/卡其、海軍藍、丹寧藍、酒紅等）。中性色會被標記，之後推薦時用來判斷好不好搭。抓錯時可以「點照片取色」或「自選」。
- **AI 猜類別**：用開源 CLIP 模型在手機上辨識是上衣、外套、褲子、鞋子等。第一次會下載約 150 MB 模型（建議連 Wi-Fi），之後會快取。猜錯手動改即可。
- **UNIQLO 商品編號**：輸入標籤上的 6 位數編號，可一鍵到 UNIQLO 台灣官網查詢。
- **厚度、季節、風格**：推薦引擎會用這些資料依天氣挑衣服。

## 檔案結構

```
index.html            主頁面
styles.css            樣式
manifest.webmanifest  PWA 設定（App 名稱、圖示）
sw.js                 離線快取
js/app.js             介面與新增/編輯流程
js/db.js              本機資料庫、備份與還原
js/color.js           抓顏色、色系分類
js/classify.js        裝置端 AI 類別辨識
icons/                App 圖示
```

不需要任何建置工具，改完檔案推上 GitHub 就會更新。

## 上線與安裝到 iPhone

1. 到 repo 的 **Settings → General → Danger Zone → Change visibility**，改成 **Public**（只公開程式碼，你的衣櫃資料不在這裡）。
2. 到 **Settings → Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，按 Save。
3. 約 1 分鐘後網址會是 `https://cyut-ckwang.github.io/outfit-weather-pwa/`。
4. 用 iPhone 的 **Safari** 打開網址 → 點下方「分享」→「加入主畫面」。之後從主畫面圖示開啟。

> 注意：iPhone 長時間沒打開某個網頁 App 時，Safari 可能清除它的資料。App 已向系統請求「持久保存」，但仍建議定期到「設定」匯出備份。

## 本機測試

```bash
npx http-server -p 8080 -c-1
# 打開 http://localhost:8080
```
