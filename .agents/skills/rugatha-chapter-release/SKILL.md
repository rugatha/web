---
name: rugatha-chapter-release
description: Prepare, edit, audit, or release Rugatha campaign chapters and story arcs. Use for chapter work involving GA4, metadata, the page template, navigation, bilingual text, PC/Guest/NPC appearances, or the in-world timeline.
---

# Rugatha 章節發布檢查

1. 先讀 repo 的 `AGENTS.md` 和 `shared/update_rules.md`。確認 campaign、故事弧、章節 ID 與發布範圍。以同弧已發布的相鄰章節比對版型：一般章節、Legends 單章 `index.html`、Plus 互動與鎖定模板不是同一種。勿將私人正文、選項結果或私有圖放進公開 HTML、metadata 或公開資料。

2. 用同一章的實際正文對照五項：
   - **GA4**：章節 HTML 本身使用官網既有 GA4 資料串流，只載入與初始化一次。故事弧首頁有裝不算章節有裝；不另外重送預設瀏覽事件。
   - **Metadata**：核對 title、description、正式 canonical、OG/Twitter 文字和公開預覽圖；新章不得複製前一章的標題、章節 URL 或劇情摘要。必要時用既有 HTML 正規化工具，審閱差異，別順帶改無關頁面。
   - **版型**：沿用對應章節 shell、樣式與正文 loader；逐一核對中英、章名與日期、首圖和 alt。一般正文來源是 `campaigns/data/chapter-content.json`。互動章確認 choices config、鎖定與揭示流程，不能用一般公開 loader 代替。
   - **章節導航**：同步 `chapter-nav.json`、`chapter-titles.json` 和 `shared/rugatha.config.js`；故事弧名稱有變才同步 `story-arc-titles.json`。從故事弧列表點入本章，再測前一章、下一章和回到故事弧，保留已知跨團分流、別名、單篇、首次與末章例外。比對相鄰章節的返回方向。
   - **登場角色與時間軸**：逐段比對中英正文，區分實際登場與僅提及、別名與本人，以及 PC、Guest、NPC。同步 `campaigns/pages/{pcs,guest,npcs}.json`，名稱依 `pc/pc_lib`，NPC ID 依 `npc/data/characters.json`；保留正當的 `pc:` 顯示引用。核對劇中日期而非發布日，與前後章及相關跨團線核對先後和因果。只有世界重大事件才新增或更正 `timeline/data/events.json`，維持原紀元分組、升冪及雙語。缺依據時不要補設定，把歧義列為待確認。即使不改資料，也記下「角色已核對，無變更」「時間軸已核對，無需新增」及原因。

3. 在 repo 根目錄跑 `python3 scripts/check-chapter-release.py`；CI 同樣會掃正式打包成品，未通過就不能部署。程式只能確認結構、欄位與引用，不能替代逐段比對正文或判斷何謂重大事件。實際預覽新章的導航、雙語、首圖、角色卡及版型；受保護路徑只在權限允許時驗收，不得以移除解鎖限制換取通過。

4. 只有收到正式發布指示，才執行既有 Pages 發布流程。核對同一 commit 的 Deploy Pages 成功和正式網址，檢查回訪者是否仍拿到舊版。分開報告「正式 HTML 含 GA 碼」、「瀏覽器已送出事件」和「GA 報表已入帳」；每項只報已實測的結果。
