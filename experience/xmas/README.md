# Rugatha 小學堂

## 現場開場

1. 主持電腦連上現場 Wi-Fi，在專案根目錄執行 `npm run quiz`。開啟 <http://127.0.0.1:8787/?host>，主持台限本機存取。
2. 點「投影畫面」，把新視窗移到投影幕。主持台會顯示未公開的解答，請勿鏡像整個桌面。
3. 手機連到相同 Wi-Fi，掃碼、填暱稱、選手套。每個瀏覽器代表一位玩家，開始前可換隊。每場最多 32 人。遊戲中可按「加入碼」讓遲到的玩家加入。
4. 開題後每人只能提交一次。搶答由伺服器收到按鍵的時間排序，主持人按順序點名口答。第 12、15、16 題倒數 5、1、2 分鐘，計時結束後伺服器拒收新答案。
5. 按「截止作答」後可切換「展示作答」及「公布解答」。單題可點一隊或多隊，再點一次取消。第 13 至 16 題按每隊答對的項目數計分。同隊多人作答由主持人判定，系統不會按人頭累加。
6. 按「確認給分並公布排行榜」，再開下一題。排行榜的「回顧與改分」可更正已結算的題目，總分會重新計算。第 20 題後可公布冠軍，平手並列。

電腦需保持喚醒。終端機按 Ctrl+C 可停機。下次執行會從 `output/quiz/game.json` 恢復。按「新場次」並確認會清除上一場並換一組 QR Code。

區網版使用 HTTP，請在可信任且允許裝置彼此連線的 Wi-Fi 使用。若有多個網卡，請用 `QUIZ_IP=192.168.1.100 npm run quiz` 指定現場電腦實際的區網 IPv4。更換網路後請重啟並重新掃碼。玩家重連時請使用原本瀏覽器與網址。

## 官網模式

同一套前端由 Pages 發布至 `/experience/xmas/`，需同步部署 Firebase 的 `xmasQuiz` callable（現有 newsletter codebase）和 `config/firebase/firestore.rules`。請確認部署差異後僅發布需更新的函式與規則。用網站管理員 Google 帳號開啟 `/experience/xmas/?host`，玩家免登入。官網與區網的場次及分數彼此獨立。

同時一個場次。作品和暱稱會在主持人展示時提供給持有場次連結的人，勿輸入私人資料。官網場次畫面在最後一次更新 12 小時後停止公開讀取，私人記錄保留到開新場。結束後建議開新場清除資料。完整題庫 `functions/quiz/questions.js` 僅保留在主持電腦與 Firebase Functions，已從公開 Git 和 Pages 排除。換電腦時請私下複製這個檔案，再執行區網版、測試或重新部署問答函式。

## 驗證

- `npm run test:quiz` 執行遊戲規則和本機 Chrome 四視窗測試。
- `npx firebase emulators:exec --project demo-rugatha-quiz --only firestore "node --test tests/xmas-quiz-firebase.test.mjs"` 檢查 Firestore 權限及 12 人同時作答。
