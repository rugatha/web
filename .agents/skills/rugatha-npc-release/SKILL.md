---
name: rugatha-npc-release
description: Prepare or publish Rugatha non-player characters and their profile pages. Use for characters.json records, bilingual bios, NPC page shells, portraits, story relationships and locations, chapter appearances, and optional choice prompts.
---

# Rugatha NPC 頁

- 先讀 `shared/update_rules.md`，以 `npc/data/characters.json` 的現有 ID 和欄位為準。對照同系列的 `npc/npc_page/pages/*.html`，讓 registry URL、大小寫敏感檔名、對應 ID、canonical 和列表連結一致。改名或 URL 先核對舊引用；不要因改顯示名稱就重編 ID。
- 同時核對 JSON 與 HTML 裡既有的雙語靜態人物介紹；姓名、地點、生死、關係、稱號依團錄確認。關聯使用實際可解析的 ID，驗收需要的往返關聯。使用 `image` 的閱讀圖和 `imageThumb` 的列表圖，為公開頁驗證兩種 URL 和構圖。
- 實際登場才同步 `campaigns/pages/npcs.json`；核對出演章節與 NPC 出場時間線的相應資料，區分提及、別名及未確立事件。命運的抉擇只在該頁本來要支援時設置：雙語 `qaZh` / `qaEn`、正確的 `data-qa-src`、`data-qa-id` 和 `data-qa-page`，保留既有權限與存取流程。
- 驗收 NPC 列表 → 詳細頁 → 相關人物／團錄，測中英、手機、首圖、公開社群預覽與 GA4。未公開的角色、劇透或選項不放進公開 metadata。正式發布遵循 `rugatha-site-publishing`。
