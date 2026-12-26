# weight-trend 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先完整讀完第一層與第二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- 討論定案、出現隱性技術取捨、解坑或換題時依共用庫 `docs/KNOWLEDGE.md` 自動記錄重點；使用者說「`收尾`」時依共用庫標準收尾 SOP 辦理。
- App 交付內容修改後執行 `node tools/prepare-preview.mjs` 準備預覽版號並建置 `offline.html`，再跑 `node --test tools/verify.mjs`。用 `node tools/preview.mjs` 預覽。
- 未經當次授權不執行 Git 提交或 GitHub 推送。新 App 首發採 **GH 單線發布解耦**，由常駐窗口「GH 發布員」單線排隊建倉與啟用 Pages。

## 本專案特有需求與設定

- **產品定位**：Top 100 公投榜 #066｜健康健身與醫療照護 — 體重移動平均趨勢 **Weight Trend**（對標 Happy Scale / Libra），資料夾／儲存庫／Pages 路徑統一為 `weight-trend`。
- **80/20 純淨核心**：免登入、零廣告、零雲端、3 秒即開；每日速記體重、自動繪製 7/14 日平滑移動平均線（EMA 間距加權 / SMA 簡單平均）消除水腫焦慮、目標倒數與小里程碑、開箱預設 35 天範例資料、一鍵 JSON 備份還原與 CSV 匯出、PWA 加入主畫面引導。
- **Beta 期狀態（`v001 · Beta`）**：
  - `version.js` 維持嚴格格式 `const RELEASE = 'v001';`（供 `sw.js`、`offline.mjs`、`history.mjs`、`verify.mjs` 與清單同步工具解析），頁首低調純文字顯示 `v001 · Beta · by TaiOne`。
  - App 專屬 UI 詞彙優先完成 `en` + `zh-TW` 雙語完整翻譯；`locales.js` 保留完整 18 語系架構與範本通用翻譯，其餘 16 語系的 App 專屬標籤暫回退英文。轉正（移除 `Beta` 標記）前須補齊 18 語系並通過 5 角色黑盒假人驗貨（Persona QA）。
  - `tools/directory-names.json` 已填妥完整 18 語系當地名稱。
- **儲存與封存隔離**：僅使用 `localStorage.getItem` / `setItem` / `removeItem` 存取 `weight-trend.data` 與 `weight-trend.language`，以完整相容 `tools/history.mjs` 歷史單檔自動隔離與損毀資料自癒。
- **地區分類**：(C) 可泛化工具（不標記 `data-region`）。
- **R053 分享二分**：屬純個人隱私健康紀錄工具，主頁不放分享按鈕。
- **統計**：GoatCounter 端點 `https://taione.goatcounter.com/count`，固定路徑 `/weight-trend/`，僅正式站線上頂層開啟時統計一次瀏覽，不傳任何體重或備註資料。
