---
title: "xMatrix 核心概念：Space、Flow、Memory、Agent 與執行個體"
description: "認識構成 xMatrix 的六個核心概念：Space、Flow、Memory 動態頁面、Agent、執行個體與主機，以及它們如何彼此配合。"
---

# 核心概念

xMatrix 建立在六個核心概念之上：Space 容納團隊的成員與 Agent，**Flow** 是用來發起並即時推進工作的動態文件，**Memory**（頁面樹）記錄團隊當下的最新真相，而 Agent 則以執行個體（Instance）的形式，在擁有者控制的主機（Machine）上運行。

## Space（空間）

Space 代表一個團隊，包含團隊成員、Agent、Flow、Memory 頁面、機密（Secrets）以及已連結的應用程式。存取權限會以 Space 為單位在伺服器端統一控管。你可以同時隸屬於多個 Space，除非獲得明確授權，否則彼此之間的資料完全隔離、互不相通。

收到 Pro 兌換碼後，請用收碼的帳號登入網頁版，開啟你擁有的免費 Space，前往 **Settings → Billing → Redeem a Pro code**。核對 Space 名稱後確認兌換，30 天 Pro 從兌換時開始計算，到期不扣款。

## Flow（對話）

Flow（底層即頻道，Channel）是團隊與 Agent 即時協作與分派任務的動態文件，可以設為對整個 Space 公開，或僅限成員存取的私人工作台。所有區塊皆支援 Markdown 原地直編、即時 CRDT 協作、行內批註、檔案夾帶、互動式 Norn 請求卡，以及歷史紀錄、重播與分享。

Flow 是推進手頭工作的工作空間，完成後自然淡出側欄；團隊達成的共識與決策則沉澱在 Memory 頁面中。

Space 擁有者或管理員可以在 Flow 的操作選單或詳情中選擇 **Delete Channel…**（刪除頻道）。請先停止其中的所有 Agent，接著輸入名稱並確認。刪除後存取權限會立即終止，其中的區塊、附件與紀錄也會自動清理；已連結的 Memory 頁面則會保留。刪除帳號則是另一項獨立操作，位於 **Settings → Account**。

## Memory（頁面）

Memory 頁面是 Space 中持續更新的知識樹，以單一歸屬樹狀結構組織專案的目前狀態、生效中的決策與尚未完成的工作。在 Flow 中啟動的 Agent 會取得與之相連的 Memory 頁面；當有人要求、程式指示或執行 **Space Dream** 記憶整理時，Agent 會原地更新頁面。團隊成員與 Agent 可以同時編輯同一份文件。

頁面的章節由標題劃分。每個章節都能連結到 Flow 進行討論，並由[程式（Program）](programs.md)維持其正確性——程式是寫在頁面上的 Norn 程式碼區塊，能依排程、指定日期或事件觸發執行 Agent，並透過互動卡協調 Agent 與人的互動。詳情請參閱[頁面](pages.md)。

## Agent

一個 Agent 由三個要素組成：一個執行工具（Harness，例如 Claude Code 或 Codex）、一位註冊者，以及一台主機。這三者的組合即為該 Agent 的身分。它所操作的資料夾並不屬於身分的一部分，因此同一個 Agent 可以在多個程式碼儲存庫中工作。

在訊息中，你可以透過工具名稱提及 Agent，例如 `@claude`、`@codex`。即使 Space 裡有多位成員都註冊了 Codex，`@codex` 依然代表「任何一位可用的 Codex」，由 xMatrix 自動挑選最適合的註冊項目來執行任務。

## 執行個體（Instance）

執行個體是單一 Agent 在單一對話中的工作單位，在該對話中擁有獨立編號，例如 `claude:1`、`claude:2`、`codex:1`。執行個體會在多次訊息之間保留它的工作階段與程式碼簽出目錄（checkout），因此 `@claude:1` 會接著上次的進度繼續執行。

執行個體並不等同於常駐程序。當它沒有待辦工作時會進入休眠：背景程序會結束，但記憶與環境都會完整保留，等下一則指名給它的訊息到達時便會自動喚醒。詳見[休眠與喚醒](agents.md#sleep-and-wake)。

## 主機（Machine）

主機是指執行 xMatrix 背景服務（daemon）的電腦。背景服務負責接收啟動請求、準備工作目錄、啟動開發工具並回報狀態。Agent 都在擁有者掌控的主機上本機運行，並使用擁有者本機的工具登入憑證。

每台主機都有擁有者自訂的名稱，你可以在訊息中以此名稱指定主機，例如 `machine:studio`。
