# 測試入口

| 修改範圍 | 先跑的檢查 |
| --- | --- |
| 章節正文或頁面 | `npm run chapters:check`、`python3 scripts/check-chapter-release.py`；再測實際導航、雙語與角色 |
| 地點頁或地點路徑 | `npm run locations:check`、`node --test tests/location-*.test.mjs` |
| 打包或純目錄整理 | [前後 Pages 產物比對](../docs/maintenance/pages-artifact.md) |
| 管理清單、快報通知 | `npm run admin:check`、`npm run newsletter:check` |
| Firebase 權限 | `npm run test:rules`、`npm run test:image-rules`；用 Emulator，不用正式資料 |
| 瀏覽器整合 | [瀏覽器測試說明](browser/README.md)；需要時先跑 `npm run test:browser:setup` |

`npm test` 和 `npm run test:all` 的完整組合以 [package.json](../package.json) 為準。正式部署狀態查 GitHub Actions，不以本機結果代替。
