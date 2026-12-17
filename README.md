# Rugatha Web

Rugatha Web 是 Rugatha 世界觀、團錄與社群工具的官方網站。前端以原生 `HTML / CSS / JavaScript` 製作並由 GitHub Pages 提供；會員登入、個人資料、收藏、QA、角色卡與圖片儲存則整合 Firebase Authentication、Cloud Firestore 與 Cloud Storage。

**正式網站：[rugatha.com](https://rugatha.com)** · [GitHub Pages 部署紀錄](https://github.com/rugatha/web/actions/workflows/pages.yml)

種族頁仍在準備，尚未納入首頁導覽。頁面或素材已存在於 repo，不等於已正式開放。

## 先找對入口

- [網站與 repo 地圖](docs/maintenance/repository-map.md)：依工作找頁面、來源資料、模板與生成檔。
- [維護工具](scripts/README.md)、[測試](tests/README.md)、[Pages 部署與體積檢查](docs/maintenance/pages-artifact.md)。
- 用 VS Code 的 Codex 時，開啟本 repo 並同步目前分支，再依 [AGENTS.md](AGENTS.md) 使用 [頁型發布 skills](.agents/skills/)。想明確指定，可輸入 `$rugatha-site-publishing` 或 `$rugatha-chapter-release`。

## 本機預覽

在專案根目錄執行，並保持終端機運作：

```sh
npm run dev
```

開啟 [本機首頁](http://127.0.0.1:8765/) 或 [報名頁](http://127.0.0.1:8765/experience/register/)。不要直接雙擊 HTML，以免 JSON 和模組載入失敗。結束預覽按 `Ctrl+C`。這是靜態預覽，不用它提交正式報名或測試真實會員寫入。

體驗團快報訂閱／退訂另提供 demo Firebase 預覽：`npm run dev:newsletter`，開啟 `http://127.0.0.1:8766/experience/subscribe/`。需先安裝 `functions/` dependencies 與 Java 21；本機試用、測試及正式部署步驟見 [快報設定說明](docs/experience-newsletter-setup.md)。

## 專案概覽

官網提供中英雙語團錄、世界觀索引、角色與地圖、體驗團活動及 D&D 工具。第一次接手，先分清楚三條流程：

| 區塊 | 現在怎麼運作 | 部署到哪裡 |
| --- | --- | --- |
| 官網與公開資料 | 瀏覽器讀靜態 HTML、CSS、JS、JSON、CSV。章節等部分資料先由 GitHub Actions 生成，不需前端 bundler。 | GitHub Pages，網址由 `CNAME` 指定 |
| 會員與權限 | Firebase Auth 登入；會員、收藏、私人角色卡、QA 和同步狀態使用 Firestore，圖片依權限存在 Storage。管理頁可以有公開 HTML 空殼，不代表資料公開。 | Firebase 的 Rules、indexes 與資料獨立維護；不是 Pages 的一部分 |
| 訂閱與報名 | 體驗團公開頁和設定檔由 Pages 提供；報名提交、名額等由後端資料與權限控制，快報訂閱／退訂還會呼叫 Cloud Functions。 | 改網頁、同步正式報名設定和部署 Function 是不同操作 |

**常見誤會**：報名預覽不會占位；Pages 成功不代表 Firebase 後端已更新；編輯 repo 有的頁面不等於把它加入正式導覽；安裝 GA4 和報表收到瀏覽資料也要分開驗證。

## 技術與部署

日常工具：Node.js 24、Python 3；跑 Firebase Emulator 請備 Java 21 以上。[GitHub Pages workflow](.github/workflows/pages.yml) 是正式網站的發布流程：

1. `main` 有更新時自動觸發；先重建管理清單、逐章資料與公開快報通知頁。
2. 依 [打包白名單](scripts/package-pages.mjs) 打包，對正式成品跑章節檢查，並在 Actions Summary 輸出體積摘要。檢查不通過，不會進入部署。
3. 核對同一個 commit 的 GitHub Actions `deploy` 成功，再從正式網址抽查。推到 `main` 不等於已上線。
4. Firebase Functions／Rules 若也有改動，依對應流程另外驗收。不要用正式帳號或名額測試本機流程；涉及寫入時使用 Emulator 或經授權的測試環境。

## 會影響維護方式的既有變更

| 主題 | 接手時要知道 |
| --- | --- |
| 後端改用 Firestore | 2026 年 10 月 RTDB 遷移已結案。不要照舊筆記接回 RTDB；獨立部署 Firestore／Storage Rules。 |
| 法術書與法術資料分開 | 會員法術書在 Firestore；公開法術資料是一組版本化 Storage catalog。訪客資料只有在本人確認匯入後才合併，不等同已同步。見 [同步上線與回退](docs/spellbook-release.md)。 |
| 公開圖片分流到 Storage | 現用清單與版本化 URL 由 [圖片維護文件](docs/image-migration/README.md) 管理；原圖不為了改頁面放回 repo。不要覆蓋仍在快取的公開圖檔。 |
| 章節拆成來源、模板與逐章產物 | 正文只改來源 JSON，發布時會重生逐章 JSON。2026 年 12 月補齊 Plus 第八故事弧的章節 GA4，並加上頁型 skills 與部署關卡。 |
| Repo 整理和體積基準 | 2026 年 12 月新增維護入口和成品比對。改結構時先保持舊路徑；體積摘要是發布檔的大小，不是單頁下載量或載入速度。 |

## 目錄結構

- **網站功能**：`campaigns/`、`pc/`、`npc/`、`map/`、`timeline/`、`experience/`、`toolbox/` 等。公開網址沿用現有結構。
- **共用前端**：`shared/`、`assets/`、`styles/`、`sw.js`。語言偏好使用共用的 `RugathaLanguageToggle` 與 `rugatha-language`，預設中文。
- **維護**：`docs/`、`scripts/`、`tests/`、`.agents/`、`.github/`。這些不隨網站公開。
- **Firebase**：`functions/`、`config/firebase/`、`firebase.json`；依各自機制部署，不等於 Pages 更新。

## 核心資料檔

[網站與 repo 地圖](docs/maintenance/repository-map.md) 列出每個頁型的來源檔、對應路徑及生成步驟。角色收藏、會員個資、QA 統計與已儲存的角色卡存於 Firestore；會員和角色圖片使用 Cloud Storage，不是 repo 裡的靜態檔。

預覽請用上面的本機 HTTP 指令，不要直接雙擊 HTML。登入、資料寫入和 Service Worker 快取需要獨立驗收。

## 開發環境與測試

執行 Firebase Rules 測試或管理工具時，請使用：

- Node.js 24（版本記錄於 `.nvmrc` 與 `package.json`）
- Python 3
- 可執行 Firebase Emulator Suite 的 Java runtime

安裝 Node.js dependencies：

```bash
npm ci
```

測試指令：

```bash
npm run test:catalog:setup # 首次／新版本：下載 checksum 驗證過的公開 catalog 到系統暫存
npm run test:rules
npm run test:spellbooks
npm test
# 首次瀏覽器驗收先準備 SDK 與 Chromium
npm run test:browser:setup
npm run test:all
```

- `test:rules`：測試正式 Firestore / Storage Rules，包括會員資料、member key、收藏、QA、角色卡、法術書與圖片權限。
- `test:spellbooks`：法術書狀態、帳號隔離、本機資料解析、匯入與頁面控制邏輯測試。
- `test:browser`：以 Chromium 與 Auth／Firestore／Storage Emulator 執行實際頁面驗收。
- `npm test`：執行 Firestore / Storage Rules、法術書、PWA 與角色卡功能測試。
- `test:all`：執行以上全部測試；詳見 [瀏覽器驗收說明](tests/browser/README.md)。

Rules 測試會啟動本機 Firebase emulators，需要 Java 21 以上。

## Firebase 設定

- `.firebaserc`：預設 Firebase project alias。
- `firebase.json`：正式 rules、indexes 與 emulator ports 的入口設定。
- `config/firebase/firestore.rules`：Firestore Security Rules。
- `config/firebase/firestore.indexes.json`：Firestore indexes。
- `config/firebase/storage.rules`：Cloud Storage Security Rules。
- `config/firebase/storage.cors.json`：Storage CORS 設定。

前端功能旗標集中在 `shared/firebase.config.js`。目前設定為：

```text
firebaseEnabled: true
qaFateEnabled: true
dataBackend: firestore
spellbookSyncEnabled: true
spellbookSyncMemberUids: []
dataWritesEnabled: true
```

Service account、RTDB export、migration report 與 rollback 檔案屬於私密資料，已由 `.gitignore` 排除，不可提交到 repository。

## 個人法術書同步

登入後以自己的雲端法術書為準；未登入時是該瀏覽器的訪客版本。玩家若要合併舊的本機資料，請使用原瀏覽器登入並確認匯入，等畫面顯示「已同步」再離開。維護時勿更換識別碼或清掉舊本機資料；同步、離線狀態與回退細節見 [法術書上線與回退](docs/spellbook-release.md) 和 [設計說明](docs/character-spellbook-design.md)。

## 法術參考資料來源

法術主檔 `spells-phb.json` 與職業施法進度 `class_spells.json` 存放於 Firebase Storage 的 `catalogs/spells/2026-10-18-v1/`。`shared/spell-catalog.js` 只保留網址、版本及 checksum，法術頁、角色卡和種族／職業頁共用同一設定。公開訪客可 get 這兩個檔案；所有客戶端（含 app 管理員）不能 list／修改／刪除，發布透過具 IAM 權限的管理工具。既有私人圖片權限不變。

測試前執行 `npm run test:catalog:setup`；來源下載到系統暫存並驗證 SHA-256，可用 `RUGATHA_SPELL_CATALOG_TEST_DIR` 指定 repo 外目錄。瀏覽器測試只讀暫存資料並連本機 Emulator。完整資料維護與回退程序見 [法術資料來源](docs/spell-catalog-storage.md)。

## Firebase 管理工具

需要 Firebase Admin SDK 的工具可安裝獨立依賴：

```bash
python3 -m venv .venv
.venv/bin/pip install -r config/python/requirements-admin.txt
```

目前保留 `scripts/setup_adventurer_choices.py`，用於同步 Plus 08 章節角色密碼、題目組別與 `lock` 設定。操作方式見 `docs/adventurer-choices-temp.md`。

此工具可能讀寫正式資料。執行前應先確認 project，先以 dry-run 檢查，再使用 `--apply` 寫入。

RTDB → Firestore 遷移已於 2026-10-10 完成結案；前端僅使用 Firestore。已移除一次性會員重鍵、角色卡匯入與圖片替換工具，以及歷史結案與問題紀錄；需要查閱時可從 Git 歷史取得。現行 Firestore / Storage 權限與角色卡回歸測試仍保留。

## 全站 HTML 正規化

專案提供批次整理腳本，用來統一全站 HTML 的：

- `meta description`
- canonical URL
- Open Graph / Twitter meta
- 正式網域 `https://rugatha.com`
- 常見模板殘留，例如多餘的 `</link>`

執行方式：

```bash
python3 shared/scripts/normalize_site_html.py
```

建議在以下情況執行：

1. 新增或大量修改 HTML 頁面後。
2. 批次產生 campaign / NPC / deity 內容頁後。
3. 調整正式網域、分享圖或 SEO 文案規則後。

## 更新流程

每次更新前，先判斷改動類型：

1. 團錄 / 章節內容更新。
2. NPC 更新。
3. 新增章節或新增故事弧。
4. 新增或修改 PC、神祇、帝王、地圖、咒語、時間線資料。
5. 純文案、樣式或資源修正。

基本順序：

1. 先修改實際內容資料或頁面。團錄正文請優先改 `campaigns/data/chapter-content.json`，不要直接寫進章節 HTML。
2. 再補資料檔與連動設定。
3. 最後檢查圖片、導覽、雙語內容、角色對照與連結是否一致。

完整內容更新規則請參考：

- [shared/update_rules.md](shared/update_rules.md)

## 團錄與章節更新

1. 改 [章節正文 JSON](campaigns/data/chapter-content.json)，不要直接改逐章生成檔。新增頁面時用同類章節作模板；單章 `index.html`、Plus 互動／鎖定章和一般章節的載入方式不同。
2. 跑 `npm run chapters:build` 重建逐章資料，再跑 `python3 scripts/check-chapter-release.py`。檢查涵蓋 GA4、metadata、模板、導航與資料引用；角色是否真的登場、劇中日期和事件是否應納入時間線，仍須對照正文。
3. 從故事弧列表點進新章，測前後章、雙語、首圖及人物卡。完整流程見 [章節發布 skill](.agents/skills/rugatha-chapter-release/SKILL.md)；新增故事弧則同查 [故事弧發布 skill](.agents/skills/rugatha-story-arc-release/SKILL.md)。

## NPC 更新

先改 [NPC 主資料](npc/data/characters.json)，再比對既有角色頁的雙語靜態介紹、圖片及出演章節。ID、大小寫敏感的檔名和既有連結不要為了改文案而更動。詳見 [NPC 維護入口](npc/README.md) 和 [NPC 發布 skill](.agents/skills/rugatha-npc-release/SKILL.md)。

## 其他資料更新

- 更新 PC 時，檢查 `pc/pc_lib`、`pc/articles/`、`pc/pics/`、`pc/three_views/` 與章節 PC 對照。
- 更新時間線時，檢查 `timeline/data/events.json` 的時間排序、中英標題與描述。
- 更新地圖時，檢查 `map/assets/locations.json` 與地圖圖片座標是否一致。
- 更新神祇時，檢查 `deities/data/deities.json` 與入口牌卡的樣式／渲染器；神祇已改為無詳情連結的圖鑑牌卡。宗教 Logo 可於資料新增 `logo` 圖片 URL。
- 更新法術來源時，在 repo 外準備 JSON，發布新的 Firebase Storage 版本；維護方式與識別碼／順序限制見 [法術資料來源](docs/spell-catalog-storage.md)。
- 更新會員成就時，檢查 `member/achievements.csv` 欄位格式。
- 更新首頁行事曆時，檢查 `shared/calendar-events.json`。
- 更新 NPC 登場資料時，同步檢查 `npc/appearance-timeline/` 所使用的團錄與 NPC 對照資料。
- 更新角色卡儲存、收藏、QA 或會員資料結構時，同步檢查 `shared/firebase-data.js`、Firestore / Storage Rules 與 Rules tests。

## 驗證建議

修改後至少做以下檢查：

1. 用本機 HTTP server 開啟受影響頁面。
2. 確認瀏覽器 console 沒有路徑、JSON parse、module 或 Firebase 初始化錯誤。
3. 確認圖片、CSS、JS、JSON、CSV 都能正常載入。
4. 確認中英文內容一致，沒有只改其中一個語言版本。
5. 若有新增 HTML 或批次修改 HTML，執行正規化腳本。
6. 若有改 JSON / JS / CSV 資料，確認格式合法，避免多餘逗號、缺漏括號或欄位錯位。
7. 若有改 Firebase data access、rules、indexes 或會員功能，執行對應的 npm tests。
8. 確認 `manifest.webmanifest`、`sw.js` 與 `shared/pwa.js` 的 PWA 路徑仍從網站根目錄載入。

## 維護原則

這個專案最重要的維護觀念是：資料一致性比單頁修改更重要。

當你更新：

- 一篇團錄
- 一個 NPC
- 一位 PC
- 一個故事弧
- 一張章節圖
- 一個世界觀事件

都應該同時檢查它對以下資料的影響：

- 導覽
- 標題
- 角色對照
- 全站設定
- 時間線
- 圖片資源
- SEO / share metadata

只改頁面而不補資料檔，通常就是最常見的錯誤來源。

法術書本次開發與測試結果見 [2026-10-18 驗收紀錄](docs/spellbook-acceptance-2026-10-18.md)。

## 公開內容圖片遷移

圖片搬移計畫與 checkbox 進度見 [to-do.md](to-do.md)，發布工具、驗收及回退紀錄見 [圖片遷移文件](docs/image-migration/README.md)。2026-11-06 已完成 Melvin／Plus c08 修復與封面／章節清理，並將 PC、神祇、帝王、地圖及其他頁面圖片搬至雲端。網站仍保留部分本機素材；要看目前實際發布了什麼，以打包白名單和最近一次 Actions 體積摘要為準。完整原圖存於私人 Storage，公開圖片不可由客戶端列出或修改。現用清單為 [campaign-current.json](docs/image-migration/campaign-current.json)、[npc-current.json](docs/image-migration/npc-current.json) 與 [site-current.json](docs/image-migration/site-current.json)；發布與驗收見 [完整遷移紀錄](docs/image-migration/site-migration-2026-11-06.md)。
