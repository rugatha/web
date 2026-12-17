# 網站與 repo 地圖

先選你正在改的內容，再分辨**來源資料、頁面殼和產物**。網站路徑就是對外介面：不用為了目錄一致，搬動公開 HTML、JS、JSON 或圖片。

| 要改什麼 | 優先編輯的來源 | 頁面／產物 |
| --- | --- | --- |
| 團錄正文、劇中日期 | [章節正文 JSON](../../campaigns/data/chapter-content.json) | [逐章生成資料](../../campaigns/data/chapters/)；HTML 只負責呈現 |
| 章節順序、標題、故事弧封面與導覽 | [共用 campaign 設定](../../shared/rugatha.config.js)、[章節導航](../../campaigns/data/chapter-nav.json)、[章名](../../campaigns/data/chapter-titles.json)、[故事弧名稱](../../campaigns/data/story-arc-titles.json) | [故事弧及章節頁](../../campaigns/pages/) |
| 章節登場角色 | [PC](../../campaigns/pages/pcs.json)、[Guest](../../campaigns/pages/guest.json)、[NPC](../../campaigns/pages/npcs.json) | 團錄相關角色、人物頁的出演連結 |
| PC 或 NPC 角色介紹 | [PC 主資料](../../pc/pc_lib)、[NPC 主資料](../../npc/data/characters.json) | [PC 文章](../../pc/articles/)、[NPC 頁](../../npc/npc_page/pages/)；有靜態介紹的 NPC 頁需同步 |
| 地點與其相關章節 | [地點主資料](../../map/location/assets/location.json)；[地圖用資料](../../map/assets/locations.json) 另有用途 | [地點生成頁](../../map/location/)，不要手改生成頁 |
| 神祇、種族、世界時間線 | [神祇資料](../../deities/data/)、[種族資料](../../species/data/)、[時間線事件](../../timeline/data/events.json) | [神祇](../../deities/)、[種族](../../species/)（尚未納入首頁導覽）、[帝王](../../emperors/)、[時間線](../../timeline/) |
| 體驗團與報名 | [目前活動與報名設定](../../experience/register/experience_info.json) | [體驗團](../../experience/)、[報名頁](../../experience/register/)；Firestore 報名設定是獨立流程 |
| 網站共用元件或 PWA | [共用前端](../../shared/)、[樣式](../../styles/)、[網站素材](../../assets/)、[Service Worker](../../sw.js) | 多頁共用；先查引用與快取，不用搬檔來統一命名 |
| 會員、管理、角色卡、骰子等工具 | [會員](../../member/)、[管理](../../admin/)、[工具箱](../../toolbox/)、[骰子](../../d20/) | 可載入的頁面殼不代表資料已公開；權限由既有 Firebase Rules 管理 |

## 不要從產物反改來源

- 章節：改 `campaigns/data/chapter-content.json`，用 `npm run chapters:build` 重建逐章資料。
- 地點：改主資料後走 `npm run locations:build`；相關章節清單也由生成流程更新。
- 快報通知：模板在 [scripts/templates/](../../scripts/templates/)，部署時生成供瀏覽器載入的 HTML。
- Agent 從 [AGENTS.md](../../AGENTS.md) 和 [頁型 skills](../../.agents/skills/) 開始；人從 [README](../../README.md) 或本頁開始。工具、測試、部署依序看 [scripts](../../scripts/README.md)、[tests](../../tests/README.md) 和 [Pages](pages-artifact.md)。

## 目錄的界線

- **正式站可取用**：以 [Pages 打包白名單](../../scripts/package-pages.mjs) 為準。即使目錄叫 `admin`，登入殼仍可能是公開檔，真正的權限不可靠目錄命名判斷。
- **維護與工具**：`docs/`、`.agents/`、`scripts/`、`tests/`、`.github/`。不要為了找得到就把它們加入公開白名單。
- **Firebase**：`functions/`、`config/firebase/`、`firebase.json`。GitHub Pages 部署不會更新 Functions 或 Security Rules。
