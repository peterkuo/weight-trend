# weight-trend 接手紀錄

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**
> **版號**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`，頁首純文字顯示 `v001 · Beta · by TaiOne`）

## 目標與使用情境

- 9 人陪審團公投榜 #066｜健康健身與醫療照護 — **體重移動平均趨勢 Weight Trend**（對標 Happy Scale / Libra）。
- 80/20 純淨核心：免登入、零廣告、零雲端、純前端靜態網頁。開箱附 35 天真實感範例資料，速記每日體重並自動畫 7 日／14 日平滑移動平均線（EMA 間距加權 / SMA 簡單平均）消除水腫焦慮，搭配每週速率、小里程碑與目標倒數。
- 適用裝置：桌面（1280×800）、手機直橫向（390×844 / 844×390）與平板全裝置 RWD，含一鍵 JSON 備份還原、CSV 匯出與 PWA 加入主畫面引導。
- 地區分類：(C) 可泛化工具，不標記 `data-region`。

## 使用者已確認的偏好、專案例外及原因

- 使用者當次明確授權一次完成實作、自動化驗收、本機 Git 首次提交、填妥多語目錄名稱、登記 Local 清單與釋放鎖。
- **GH 單線發布解耦**：本對話依規範禁止執行 `gh repo create`、空等 `gh-throttle.mjs` 冷卻、推送 GitHub 或修改 `webApps` 公開清單；後續統一由常駐窗口「**GH 發布員**」單線建倉、推送、啟用 Pages 與投遞 `directory-queue`。
- **Beta 標記**：`version.js` 嚴守三位數格式 `const RELEASE = 'v001';`，頁首低調顯示 `v001 · Beta · by TaiOne`。App 專屬 UI 詞彙已完成繁中（`zh-TW`）與英文（`en`）完整雙語，`locales.js` 保留完整 18 語系架構與範本通用翻譯，其餘 16 語系 App 專屬標籤暫回退英文，待轉正前補譯並執行 5 角色黑盒假人驗貨（Persona QA）。
- **R053 分享二分**：純個人隱私健康紀錄工具，主頁不放分享按鈕。

## 檔案分工、資料保存、版本與快取機制

- `index.html`、`style.css`：暖米紙極簡雙欄（桌面）／單欄（手機）RWD 介面、等寬數字、≥ 44px 觸控區、安全區留白、無外部 CDN。
- `trend.js`：純函數核心引擎（本地日期、kg/lb 換算、間距加權 EMA 與曆日視窗 SMA、線性迴歸週速率、目標倒數與小里程碑、範例資料、JSON 備份序列化與驗證、CSV 公式注入防護匯出）。
- `app.js`：狀態管理、純內聯 SVG 趨勢圖互動檢視、速記與同日編輯、單步 Undo 復原、二次確認清空、JSON 匯入（合併／覆蓋）、損毀儲存自癒。
- `site.js`、`sw.js`、`download.js`、`versions.js`、`locales.js`、`version.js`：對齊 `webapp-kit` 雙快取隔離（瀏覽器自動查版 vs 安裝版手動更新）、離線單檔下載、按需歷史版本與 18 語系架構。
- `icons/app-180.png`、`app-192.png`、`app-512.png`：由 `tools/icons.mjs` 原創生成平滑趨勢曲線圖示（非範例加號）。
- 儲存鍵名：`weight-trend.data` 與 `weight-trend.language`（僅呼叫 `localStorage.getItem/setItem/removeItem`，相容 `history.mjs` 自動隔離）。

## 單檔離線版產生與驗收、授權和素材來源

- 執行 `node tools/prepare-preview.mjs` 產生 `offline.html`（內嵌 `style.css`、`version.js`、`locales.js`、`trend.js`、`app.js` 與 MIT `LICENSE`，保留 `#feedback` 回報連結，不含統計與 SW）。
- 授權：MIT License（`© 2026 TaiOne`），零第三方執行期套件。詳見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態

- 查核日期：2026-12-26。
- 基準：`webapp-kit` 最新 `template`、`AGENTS.md`、`START.md`、`publishing.md`、`languages.md`、`legal.md`、`docs/TASTE.md`。
- 完整規則快照已寫入 `docs/WEBAPP-RULES.md`。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態

- **Local 清單（`webapp-kit/webApps.html`）**：驗收完成後以 `node tools/catalog.mjs --add weight-trend "體重移動平均趨勢"` 與 `--refresh` 登記（私人位址僅留本機）。
- **GitHub 公開目錄（`webApps`）**：**尚未同步（待 GH 發布員單線建倉、部署 Pages 後投遞 `directory-queue` 並收錄）**。
- `tools/directory-names.json` 已填妥完整 18 語系當地名稱並通過驗證。

## 本機預覽、測試、建置及發布指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

- 跨案穩定性快篩（於 `webapp-kit` 執行）：
  - `node tools/stability-lint.mjs weight-trend`
  - `node tools/stability-smoke.mjs weight-trend`

## GitHub 儲存庫、分支、Pages 來源、正式網址（待 GH 發布員建立）

- 預計儲存庫：`peterkuo/weight-trend`（Public）
- 分支與來源：`main` 根目錄（含 `.nojekyll`）
- 預計正式網址：`https://peterkuo.github.io/weight-trend/`
- 英文 About：`Calm, offline daily weight logger with 7- and 14-day moving average curves and goal countdown.`
- 目前遠端狀態：**尚未建立 GitHub 儲存庫與遠端推送（待 GH 發布員單線處理）**。

## 統計、搜尋驗證及索引狀態

- GoatCounter：共用端點 `https://taione.goatcounter.com/count`，固定路徑 `/weight-trend/`，僅正式站線上頂層開啟時送出一次瀏覽，已通過模擬隔離單元測試。後台收件待正式上線後獨立核對。
- Google Search Console 與 Sitemap：待 GH 發布員建倉與首次收錄後由既定流程處理。

## 已測項目與結果、實機待測項目

- **靜態與單元測試（`node --test tools/verify.mjs`）**：**20/20 PASS**（含 18 語系結構、雙快取 SW 隔離、離線單檔一致性與 MIT 授權、GoatCounter 隔離、歷史版本封存安全檢查、孤兒互動控件檢查、`tools/directory-names.json` 18 語系驗證、`trend.js` EMA/SMA/換算/目標預估/損毀復原/JSON/CSV 安全單元測試）。
- **JS 語法檢查（`node --check`）**：`trend.js`、`app.js`、`site.js`、`locales.js`、`download.js`、`versions.js`、`sw.js`、`version.js` 全數通過。
- **跨案穩定性快篩（`webapp-kit/tools/stability-lint.mjs`）**：**0 error(s), 0 warn(s)**。
- **無頭瀏覽器通用 5 關混沌煙霧測試（`webapp-kit/tools/stability-smoke.mjs`）**：**5/5 gates PASS**。
- **無頭 Edge CDP 核心流程與雙視窗 E2E 驗收（測完已刪除暫存腳本）**：PASS — 確認 0 `console.error` / `pageerror`、無重複 `id`、無寫死根路徑、桌面 `1280x800` 與手機 `390x844` 無水平溢位、手機互動控件皆 ≥ 44px 且通過 Hit-Test、開箱 35 筆範例曲線渲染、清除範例與 Undo、新增速記＋XSS 消毒防護、重整後儲存還原、`kg`/`lb` 換算、EMA/SMA 切換、「？」說明頁與回報連結、編輯／刪除／Undo、清空二次確認視窗、`en` / `zh-TW` / `de`（最長字）/ `ar`（RTL）無爆版、`file://` 實開 `offline.html` 完整互動。
- **實機待測（上線後補測）**：iPhone/iPad Safari 加入主畫面與頂部安全區、Android Chrome 安裝與手動更新、真實離線斷網重開。

## 已知限制與下一步

- Beta 期其餘 16 語系（除 `en`、`zh-TW` 外）App 專屬詞彙暫回退英文，轉正前需補譯並執行 5 角色黑盒假人驗貨（Persona QA）。
- **下一步（由 GH 發布員單線執行）**：
  1. 建立公開儲存庫 `peterkuo/weight-trend` 並推送本機 `main`。
  2. 啟用 GitHub Pages（`main` 根目錄），設定英文 About 與 Website。
  3. 驗證正式站 `https://peterkuo.github.io/weight-trend/` 的 `version.js`、`offline.html` 與畫面顯示，並執行 `directory-queue` 投遞收錄 `webApps`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T16:07:19.532Z
- **GitHub 儲存庫**：https://github.com/peterkuo/weight-trend（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/weight-trend/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs weight-trend --sync --queue` 投遞至 `webApps` 待合批收錄。
