---
name: rugatha-pc-release
description: Prepare or publish Rugatha player-character profiles, player and guest roster changes, and PC appearance links. Use for pc_lib, PC article templates, bilingual bios, class or campaign status, portraits, and chapter backlinks.
---

# Rugatha PC 頁

- 先讀 `pc/README.md`、`shared/update_rules.md`，對照同 campaign 的現有 PC。以 JSON 格式的 `pc/pc_lib` 為資料源：確認中英姓名、種族／職業、`campaign` 字串陣列、Guest／正式 PC 身分、人物生平、圖與必要尺寸；角色參與不同 campaign 的狀態與整體生死分開判斷，不因資料沒寫就推斷。
- `pc/index.html` 從 `pc_lib` 建列表；`pc/articles/<slug>.html` 用 `.pc-page-standard[data-pc-name]`、精確英文名稱與 `pc-article.js`。列表 slug、實體檔名、正文 loader 及 canonical 要一致。改名要檢查既有網址、章節引用、別名，不隨意斷掉舊連結。
- 對照正文維護 `campaigns/pages/pcs.json` 與 `guest.json`；若在 NPC 欄位是 `pc:` 特例也查。只補實際登場，不把提及、玩家與角色當成同一件事。驗收 PC 列表 → 詳細頁 → 出演章節再返回；測雙語、圖、狀態、社群預覽和 GA。
- 私人玩家資料、私人角色卡及未獲許可的肖像不放進公開索引。若同時更新章節或時間線，再走對應 skill；正式發布遵循 `rugatha-site-publishing`。
