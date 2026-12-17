# 專案維護規則

先用 [網站與 repo 地圖](docs/maintenance/repository-map.md) 找到真正的來源、模板及生成物；網站內容更新遵循 `shared/update_rules.md`。

整理目錄時，既有公開路徑、相對引用、PWA 和部署入口都是相容性界線。純維護整理應用 [Pages 產物比對](docs/maintenance/pages-artifact.md) 驗證對外路徑與檔案內容皆未變。

新增、修改或發布網站頁面前，先依 [Rugatha 官網發布 skill](.agents/skills/rugatha-site-publishing/SKILL.md) 選擇符合頁型的流程。

新增、修改或發布團錄章節前，使用 [Rugatha 章節發布 skill](.agents/skills/rugatha-chapter-release/SKILL.md)，並執行 `python3 scripts/check-chapter-release.py`。

每次新增、移除或修改 `.gitignore` 規則，必須一併對照 `scripts/package-pages.mjs` 的公開目錄／根目錄檔案白名單及排除規則，依預期發布範圍同步調整。新增網站最上層目錄時也須做同樣檢查。

從 `.gitignore` 移除不代表一定要公開；應確認檔案用途。加入 `.gitignore` 也不會自動停止發布已追蹤的檔案，因為打包腳本包含 Git 已追蹤檔案。涉及發布範圍的變動，須在 repo 外的全新暫存目錄執行打包，確認應發布的檔案存在、應排除的檔案不存在。
