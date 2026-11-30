# 0030 小遊戲玩法表：每次開打照比重隨機抽，加新玩法只動一張表

狀態：採用

（部分取代 0029 的「依卡片 ID 穩定挑視角」與「關卡列表標背後視角」）
日期：2026-11-30

## 背景

使用者要再加兩種玩法：打地鼠、跑酷選答案。他交代了兩件事：

- 關卡玩法用隨機的。
- 要解耦：之後加新玩法，只要在抽籤入口加一個值。

0029 的視角是另一套抽法（依卡片 ID 雜湊）。如果再為新玩法加一個入口，就會有兩處各自抽籤。

## 決定

- **一張玩法表，一個入口。**
  - `GamePlayId`（`types.ts`）列出所有玩法：`shooter`、`shooterBehind`、`whack`、`runner`。
  - `GAME_PLAYS`（`constants/game.ts`）的型別是 `Record<GamePlayId, { name, weight }>`，`weight` 是抽中比重。
  - 抽籤只經 `pickPlay(rng, available)`（`src/game/plays.ts`）。亂數由呼叫端注入，App 用 `Math.random`，測試用固定序列。
  - 「這張卡玩不玩得了」集中在 `PLAY_AVAILABLE`（同檔）。玩不了的玩法不參加抽籤，例如題目不夠。
  - 畫面那邊，`PLAY_COMPONENTS`（`src/ui/game/CardGameModal.tsx`）把玩法對到元件。
  - 三張表都是 `Record<GamePlayId, …>`。加新玩法時，在 `GamePlayId` 加一個值，tsc 會指出另外兩張表要補哪一列。
- **每次開打重抽。**
  - 分派元件掛上時抽一次。「重來」沿用同一種玩法；換一張卡（下一關）才重抽。
  - 關卡列表不再標玩法。大廳寫「每次出發玩法都不一樣」。
  - 開發機可以用網址 `?gamePlay=<id>` 指定玩法，給看圖頁和掛機工具用；正式版不認這個參數。
- **射擊不拆。** `CardShooterSession` 原封不動，只改成收 `view` 參數，當作 `shooter`、`shooterBehind` 兩列。新玩法共用：
  - 頂列 `GameTopBar`；
  - 開場、暫停、碎片、過關、收下圖卡的覆蓋層（文字改成參數，預設值就是射擊原本的文字）；
  - 外殼掛鉤 `playShell.ts`（焦點、Esc、切走暫停、音軌）。
- **出題不自己編錯誤敘述**（`src/game/quiz.ts`，純函式）。
  - 跑酷優先用卡片連到的官方考古題：題幹、選項、答案都照原樣，`answer` 有多個都算對。
  - 跳過的官方題：題組、`parseStatus` 不是 `ok`、英文、題幹超過 `GAME_QUIZ.maxStemChars`。
  - 官方題不夠時，補「這句是哪一層的重點」。題目是卡片的原句，選項是同一張卡各層的標題。同一句也在別層出現就不出。
  - 打地鼠每一層一回合。要打的是這一層的關鍵詞；干擾詞是別層的關鍵詞，而且不出現在這一層的原文裡。只有數字的詞不出。
- **不會輸。** 打地鼠時間到就換層，跑酷答錯只顯示正解。通關仍只經「讀完整張圖卡 → `onVictory` → `markCardSeen`」，跟 0026 一樣。
- **小遊戲的作答不記入刷題進度。** 跑酷答的官方題不寫進作答紀錄、不影響弱點與到期複習。

## 放棄的做法

- 依卡片 ID 穩定挑玩法（0029 的做法）：使用者要的是隨機。關卡列表標得出玩法，這個好處抵不過。
- 自己編錯誤選項或改寫敘述：考前教錯一條法條的代價比題目單調大。題庫只來自官方 PDF，是合約。
- 把射擊拆成共用外殼加玩法：射擊她每天在玩，12-02 就凍結，風險太大。射擊之後若要拆，另外開案。
- 跑酷的選項全文畫進畫布：選項中位數 13 字、最長 62 字，門上放不下。改成門只標 A–E，全文放在場地上方的 DOM 面板。

## 後果

- 現在 57 張卡每張都玩得了四種玩法（`src/game/quiz.test.ts` 用真實資料量），比重是射擊 2、背後射擊 1、打地鼠 2、跑酷 2。
- 跑酷的官方題作答不進進度，她答對的考古題不會因此提早排下次複習。
- 射擊與新玩法各有一套外殼掛鉤（射擊在 `CardShooterModal.tsx` 裡，新玩法在 `playShell.ts`）。深淺色與減少動態的判斷已經共用 `playShell.ts`；焦點與音軌兩份並存，到拆射擊時再合併。
- 掛機（`node tools/gallery/game-run.mjs <資料夾> <scheme> <關> <玩法>`）在開發機四種都打得完並回到大廳。打地鼠發呆約 135 秒，跑酷約 64 秒。

## 證據

- `src/game/plays.ts`、`src/game/plays.test.ts`
- `src/game/quiz.ts`、`src/game/quiz.test.ts`
- `src/game/whack.ts`、`src/game/whack.test.ts`
- `src/game/runner.ts`、`src/game/runner.test.ts`
- `src/ui/game/CardGameModal.tsx`、`WhackGame.tsx`、`RunnerGame.tsx`、`rendererRunner.ts`、`playShell.ts`、`GameTopBar.tsx`
- `src/core/constants/game.ts`（`GAME_PLAYS`、`GAME_QUIZ`、`GAME_WHACK`、`GAME_RUNNER`）
- `tools/gallery/game-runner.html`（跑酷門的停格）
- `docs/adr/0029-game-behind-view-mixed-in.md`
