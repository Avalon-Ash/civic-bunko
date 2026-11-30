# 0029 背後視角改成正式玩法：依卡片穩定穿插，雷射照透視畫

狀態：採用

（部分取代 0028 的「大廳切換、只在記憶體」與「恐龍雷射在這個模式不畫」）
日期：2026-11-30

## 背景

0028 的原型做好後，使用者看過，要求三件事：
- 關卡用隨機穿插的方式出現，改回正式玩法，不要切換鈕。
- 場景要更細緻。
- 雷射要有，要找到處理方式，不要直接放棄。

## 決定

- 視角變成關卡的屬性：`GameStage.view`（`'top' | 'behind'`），由 `buildGameStage` 呼叫 `pickView(card.id)` 決定。
  - 依卡片 ID 雜湊，約 `GAME_VIEW_MIX.behindShare`（三分之一）的關卡是背後視角。
  - 雜湊的種子加前綴，跟挑地貌的種子錯開。
  - 同一張卡每次都是同一個視角，關卡列表才標得出來（「🎥 背後視角」）。
  - 目前 57 張裡有 19 張（`src/game/cardStage.test.ts` 守住比例在 ±15% 內）。
- 大廳拿掉切換鈕；`CardShooterModal` 不再收 `view`，改讀 `stage.view`。
- 恐龍 Lv.2–3 雷射的寬度與顏色抽成 `GAME_DINO_LASER`，兩種視角共用：
  - 俯視照舊畫全高光柱。
  - 背後視角從嘴邊（`behindElev`）沿地面上方射到地平線，越遠越細，亮節往遠方流。
  - 光柱畫在所有東西後面，被史萊姆擋住看起來才像打中。
  - 碰撞仍是引擎的貫穿火焰彈。
- 場景：
  - 新增 `src/ui/game/sceneryBehind.ts`：天空、遠近兩層地平線剪影（有視差、稜線邊光）、洞窟頂、側面畫法的路邊景物。
  - 配色與種類在 `GAME_BEHIND_BIOMES`（`constants/gameBehind.ts`）。
  - 路面與路肩條紋、地面小物在 `rendererBehind.ts`。
  - 定標與盲評紀錄在 `docs/plans/game-behind.md`。

## 放棄的做法

- 每次開打都擲骰子決定視角：關卡列表就標不出來，同一關重打也會不一樣。
- 背後視角重用俯視的景物（`drawBiomeSceneryProp`）：那是從上往下看的畫法，從背後看樹像一顆球、石柱像罐子。
- 讓雷射在背後視角改成一顆顆火焰彈：使用者要的是光柱。

## 後果

- 景物有兩套畫法：俯視在 `sprites.ts`，背後在 `sceneryBehind.ts`。新增地貌兩邊都要補，`GAME_BEHIND_BIOMES` 是 `Record<GameBiomeId, …>`，漏了 `tsc` 會報錯。
- 已經做過的關卡，視角在這一版之後才固定下來。之後改 `behindShare` 或種子會換掉哪幾關是背後視角，存檔不受影響（ADR 0026：通關只記「看過圖卡」）。
- 開發機（RTX 4070）背後視角五隻貓：幀時間中位數 17.6 ms、p95 18.1 ms（`node tools/gallery/game-run.mjs <資料夾> dark 1 behind`，場景加細節後重量）。手機沒量。

## 證據

- `src/game/cardStage.ts`（`pickView`）、`src/game/cardStage.test.ts`
- `src/core/constants/game.ts`（`GAME_VIEW_MIX`、`GAME_DINO_LASER`）
- `src/core/constants/gameBehind.ts`（`GAME_BEHIND_BIOMES`）
- `src/ui/game/sceneryBehind.ts`、`src/ui/game/rendererBehind.ts`
- `src/ui/game/GameLobby.tsx`、`src/ui/game/CardShooterModal.tsx`
- `tools/gallery/game-behind.html`（停格對照）
- `docs/plans/game-behind.md`（定標、錨點、盲評）
- `docs/adr/0028-game-behind-view-prototype.md`
