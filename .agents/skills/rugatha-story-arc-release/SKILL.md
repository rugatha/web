---
name: rugatha-story-arc-release
description: Create, revise, or publish Rugatha story-arc landing pages and campaign entry pages. Use for arc covers, bilingual arc titles, chapter order, graph links, and the distinction between arc lists and standalone stories.
---

# Rugatha 故事弧／Campaign 頁

- 先讀 `shared/update_rules.md`。一般故事弧沿用同 campaign 的 `campaigns/pages/<campaign>/<arc>/index.html`：`data-campaign`、`data-arc`、故事弧封面及 `data-role="chapter-list"`，由 `shared/rugatha.config.js` 和 `campaigns/scripts/detail.js` 繪製列表。Campaign 入口用該層實例，不套成章節頁。Legends 單篇有時 `index.html` 就是正文 shell，改用章節 skill，不另建重複頁面。
- 同步 config 的 campaign／故事弧／章節節點、連結覆寫及封面，以及 `campaigns/data/story-arc-titles.json` 中英名稱。新增或調整章節順序時，同查 `chapter-titles.json`、`chapter-nav.json`、實際 HTML 路徑及跨團共用或分支；不要無意把草稿提早放進列表。正文變更再使用 `rugatha-chapter-release`。
- 列表的縮圖與閱讀封面沿用既有公開圖片規則；static title、description、canonical、OG/Twitter 指向故事弧本身，不用某一章的網址。故事弧頁與章節頁各自核對 GA4，不以一頁代替另一頁。
- 驗收 campaign → 故事弧 → 第一／最新章，以及關係圖指向、返回路徑、中英切換、圖片、章節順序、手機列表與快取；新圖確認可匿名讀取。執行 repo 的章節檢查；有正式發布指示才走 Pages。
