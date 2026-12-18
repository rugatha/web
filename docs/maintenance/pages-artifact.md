# Pages 部署與體積檢查

正式流程由 [Deploy Pages](../../.github/workflows/pages.yml) 定義：準備資料和通知頁 → 依白名單打包 → 檢查章節 → 上傳並部署。沒有前端 bundler；網站原生檔以既有位置提供，發布網站不會一併部署 Firebase。

## 比較整理前後有沒有破壞網址

在兩份乾淨、文件齊全的 checkout 中，照 workflow 用同版本 Node.js 重建資料及通知頁，分別打包到 repo 外的空目錄。不要比較未完整下載的 sparse checkout 和完整成品。

在每份 checkout 根目錄執行（下面以「修改後」為例；基準版改輸出目錄）：

```sh
node scripts/build-admin-catalog.mjs
node scripts/build-chapter-content.mjs
node scripts/build-experience-notification.mjs
node scripts/package-pages.mjs /tmp/rugatha-after
python3 scripts/check-chapter-release.py --root /tmp/rugatha-after
node scripts/report-pages-artifact.mjs /tmp/rugatha-after --against /tmp/rugatha-before
```

最後一行比對**所有檔案的路徑與 SHA-256**，會列出新增、消失或更改的檔案。若只整理維護文件和工具，應當完全相同。若這次也有意更新公開內容，先確認差異屬於預期，再部署並抽查對外路徑。

## 怎麼判讀體積

建立報告時的基準（2026-12-17）：1,032 個正式檔、582 個 HTML、約 248 MB 未壓縮。`species/` 約 218 MB（88%），但種族尚未納入首頁導覽；僅列為體積盤點，不改其頁面、圖片、入口或發布範圍。下一輪效能工作優先量測已正式開放的入口。

每次正式 build 都會在 GitHub Actions Summary 列出未壓縮的檔案數、各區大小和最大的個別檔案。單看大小可用：

```sh
node scripts/report-pages-artifact.mjs /tmp/rugatha-after
```

- 部署體積不等於一次頁面載入、傳輸量或速度。動手縮圖或調整載入前，先量實際入口在冷快取與回訪時下載了什麼、哪個資源拖延畫面。
- 優先維持逐章資料、既有縮圖／閱讀圖分流、公開 Storage 路徑、回訪及離線相容性。大檔不代表沒人用，不因排行榜直接刪除或搬動。
- 任何正式路徑、Firebase 權限、快取或會影響報名／會員行為的變更，另做針對性驗收。頁面正常開啟不代表所有後端操作都已實測。

## 搜尋與社群預覽描述

Pages 白名單打包後，部署流程會在暫存產物執行
`python3 scripts/update-search-descriptions.py --root <暫存目錄>`。
入口頁用符合搜尋目的的中英文描述，並同步該頁已有的 Open Graph／Twitter 描述。
團錄、角色、地點詳情則保留頁面原本的名稱和內容，只在適用處補上 Rugatha 的 D&D／TRPG 脈絡。
自訂文案可在搜尋描述工具的入口對照表更新；詳情頁仍以來源描述為基礎。
不要新增 meta keywords；`noindex` 頁、登入工具、私人內容及未上線的種族頁不在這個流程的推廣範圍。
此步驟不改 URL、canonical、頁面標題或內文。單元測試：
`python3 -B tests/test_search_descriptions.py`。
