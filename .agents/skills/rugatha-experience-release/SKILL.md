---
name: rugatha-experience-release
description: Prepare and release Rugatha experience-session, event, and registration pages. Use for dates, venue, player count, fees, confirmation and registration flow, newsletter references, and production event checks.
---

# Rugatha 體驗活動頁

- 對照 `experience/index.html`、`experience/register/experience_info.json` 與報名頁實際運作；核對活動 ID、團名、台北日期時間、場地、名額、費用、截止、是否提供角色卡和是否開放。驗收活動頁、報名入口與行事曆是同一場。預覽確認不等於成功報名或保留名額。
- 若有報名設定變動，先確認網站靜態部署與 Firestore 設定的影響分開。可跑 `node scripts/publish-experience-event.mjs` dry-run 查事件與差異；只有授權涉及實際報名設定才用 `--apply`。不為驗收而占用正式名額、開關報名、碰真實個資或改 Firestore 權限。
- 用適用的 `tests/experience-*.test.mjs` 和假資料測試正常、額滿、截止和取消流程；檢查手機上的時區、表單錯誤、提交確認、公開連結、metadata 和 GA4。宣傳信的生成不等於寄出，發布網站也不授權發信。正式驗收走 `rugatha-site-publishing`。
