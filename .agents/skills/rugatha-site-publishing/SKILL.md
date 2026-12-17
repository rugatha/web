---
name: rugatha-site-publishing
description: Route a Rugatha website publishing task to the correct page template and release skill. Use for mixed-page updates, new page types, release planning, and reviewing a change before the production Pages deployment.
---

# Rugatha 官網發布

先看 `AGENTS.md`、`shared/update_rules.md` 和實際頁面類型。以同 campaign 或同分類中已發布的近鄰作模板，不以頁名猜資料來源。若一個修改同時動到多種頁型，各自執行適用的 skill：

| 頁型 | Skill | 主要連動 |
| --- | --- | --- |
| 團錄章節、單章 Legends、Plus 互動章 | `rugatha-chapter-release` | 正文、導航、GA、角色與時間線 |
| 故事弧目錄、campaign 入口 | `rugatha-story-arc-release` | 章節列表、封面、關係圖、最新進度 |
| PC 角色頁或卡片 | `rugatha-pc-release` | `pc_lib`、文章、角色狀態及出演章節 |
| NPC 人物頁或卡片 | `rugatha-npc-release` | 角色資料、獨立頁、關聯、出演章節 |
| 地點／公眾世界資料 | `rugatha-world-page-release` | 生成頁、地圖、神祇、種族、帝王、時間線 |
| 體驗團／活動／報名 | `rugatha-experience-release` | 活動資料、報名、名額、通知與隱私 |

其他一般頁面（首頁、關於我們、工具）先查同類已發布頁的實際 loader、語言切換、版型與對外連結；會員或管理頁不可套用公眾索引模板。純文案只改受影響項目；增減頁或改 canonical，才同查索引、導覽和舊連結。

公開頁對照既有 GA4、唯一 canonical、title、description、OG/Twitter、可匿名讀取的預覽圖；不要把私有內容塞進索引或共用資料。中英、手機及桌面、從使用者會走的入口開頁核對。發現頁型沒有獨立檢查器，就按實際模板驗收，不宣稱 CI 已涵蓋語意。

正式部署只有使用者有要求才做。若涉及公開範圍，先用 `scripts/package-pages.mjs` 打包到 repo 外，明確確認應發布與應排除的檔案。核對同一 commit 的 Pages 部署和正式網址；必要時用新訪客及回訪驗證。不要把 GA 安裝和 GA 報表收到資料混為一談。
