# Campaigns：團務、故事弧、章節

- 改正文或劇中日期：先改 [chapter-content.json](data/chapter-content.json)，再跑 `npm run chapters:build`；[data/chapters](data/chapters/) 是逐章生成的檔，不從這裡反改。
- 改故事弧、標題或順序：看 [共用設定](../shared/rugatha.config.js)、[導航](data/chapter-nav.json)、[章名](data/chapter-titles.json)、[故事弧名稱](data/story-arc-titles.json)。
- 改登場角色：看 [PC](pages/pcs.json)、[Guest](pages/guest.json)、[NPC](pages/npcs.json)。角色登場與世界時間線應根據正文核對，不靠名稱搜尋下結論。
- 改版型：到 [pages/](pages/) 找同團、同故事弧、同樣是否有解鎖或互動的現成頁。單篇 Legends 可能用 `index.html` 當章節頁；不要為了統一而將它改址。

更新時用 [章節發布 skill](../.agents/skills/rugatha-chapter-release/SKILL.md) 或 [故事弧發布 skill](../.agents/skills/rugatha-story-arc-release/SKILL.md)。正式 Pages 會檢查打包後的章節。
