---
name: rugatha-world-page-release
description: Prepare and publish Rugatha world-reference pages, including locations, maps, deities, species, rulers, and in-world timeline views. Use when changing world records, generated location routes, hierarchies, artwork, or chapter references.
---

# Rugatha 世界資料頁

- 地點：先讀 `map/README.md`。以 `map/location/assets/location.json` 的資料、slug 和層級為準；不要手改生成的 `map/location/**/index.html`。用 `scripts/generate-location-pages.mjs` 正式產生範圍內頁，執行其 `--check` 與相關 `tests/location-*.test.mjs`，檢查父子地點、地圖入口、地點關聯章節與公開 Storage 圖片。改 slug 先釐清舊連結如何維持。
- 神祇、種族、帝王：先用現有 `deities/`、`species/`、`emperors/` 的頁面和載入程式辨認準確資料源、分類與模板。神祇以 `deities/data/deities.json` 為主，核對信仰、象徵、人物連動與縮圖；種族從 `species/data/species.json` 核對現用名稱及分類。不要把待校稿的 inventory 或 review 資料誤當正式資料。
- 時間線：`timeline/data/events.json` 將紀元標題與事件交錯排列。以原章劇中日期核對，維持紀元、升冪與雙語；不要靠字串排序跨紀元日期，也不要無根據地把普通橋段升為世界事件。更新章節時才另走章節 skill。
- 對照同類頁的雙語、實際導覽、metadata、GA4 與圖片載入。生成頁應檢查來源、生成結果和正式路徑；若不在這次變更範圍，不執行其他資料同步。正式發布遵循 `rugatha-site-publishing`。
