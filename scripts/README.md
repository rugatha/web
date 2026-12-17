# 維護工具

從 repo 根目錄執行。這裡的腳本不隨官網發布；下表區分哪些只檢查、哪些會重建或寫入。

| 用途 | 入口 | 行為 |
| --- | --- | --- |
| 章節資料 | `npm run chapters:build` / `npm run chapters:check` | 重建／檢查逐章 JSON |
| 章節上線檢查 | `python3 scripts/check-chapter-release.py` | 檢查 GA、metadata、版型、導航、資料引用；不寫檔 |
| 地點 | `npm run locations:build` / `npm run locations:check` | 重建／檢查地點頁與章節索引 |
| 管理目錄 | `npm run admin:catalog` / `npm run admin:check` | 重建／檢查管理清單 |
| 快報通知 | `npm run newsletter:build` / `npm run newsletter:check` | 從 [通知模板](templates/experience-notification.html) 生成／驗證；不寄信 |
| Pages 打包與檔案比對 | [部署與體積檢查](../docs/maintenance/pages-artifact.md) | 打包到 repo 外；比對或統計產物，不改官網 |
| 圖片和 Storage | [圖片維護文件](../docs/image-migration/) 、[package.json](../package.json) 的 `images:*` | 先看 audit；上傳、切換引用、退休及復原是不同步驟 |
| 體驗團報名設定 | `node scripts/publish-experience-event.mjs` | 預設預覽；帶 `--apply` 才會更新正式 Firestore，不要用於靜態測試 |

資料、產物與頁面入口請看 [網站與 repo 地圖](../docs/maintenance/repository-map.md)。
