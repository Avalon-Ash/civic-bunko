# 0028 小遊戲加「背後視角（試玩）」：只換畫法，引擎不變

狀態：採用

（不取代 0027：俯視模式照舊用 `CatBody`）
日期：2026-11-30

## 背景

俯視模式改用 App 小貓（0027）之後，原本被退的「看後腦」背影貓沒地方用了。使用者想到 FC 時代魂斗羅基地關那種玩法：鏡頭在角色背後，用透視往畫面深處打。他說只是角度、座標、放大縮小不同，要一個原型先看。他太太說那隻背影貓是「醜得可愛」，可以留給這個模式。

主席上網查了偽 3D 射擊的做法（魂斗羅基地關、Space Harrier 這類）。共通點是邏輯維持平面，只在畫的時候依深度縮放並投影到地平線，再由遠到近排序。

## 決定

- 引擎 `src/game/engine.ts` 一行不改。引擎的 y（往上是遠方）當深度，x 照舊是左右。
- 新增 `src/ui/game/rendererBehind.ts`：
  - 用 `projectBehind` 把引擎座標換成畫面位置與縮放（`s = camBack / (camBack + playerY − y)`），所有東西依引擎 y 由遠到近排序再畫。
  - 敵人、子彈、膠囊重用俯視模式原本的畫法（`drawAt`：移到透視位置、縮放、再把原點挪回東西自己的座標）。
  - 地板是透視棋盤格加中間跑道，路邊景物跟著捲動靠近。
- 小貓用背影貓 `src/ui/game/catSprite.ts`，從 git 還原，只給這個模式用：
  - 領隊戴紅領巾。
  - 拿掉正面與臉。
  - 翻滾改成整隻旋轉一圈，不壓扁。
  - 數值放在 `src/core/constants/gameBehind.ts`（`GAME_BEHIND`、`GAME_CAT_ART`、`GAME_SUIT_BACK`）。
- 背後視角只能左右移動：上下輸入在 `CardShooterModal` 擋掉，引擎照常收到 `moveY: 0`。
- 大廳有切換鈕「俯視／背後視角（試玩）」。選擇只在記憶體，關掉 App 就回到俯視。

## 放棄的做法

- 引擎加一個真正的 z 軸：要動碰撞、彈道、隊形，還要重測。考前不動引擎。
- 背後視角也用 `CatBody` 疊 DOM：`CatBody` 沒有背面姿勢，要畫新的一套。使用者指定要那隻後腦貓。
- 用 WebGL 或 3D 函式庫：五隻貓加彈幕用 Canvas 2D 縮放就夠，不想加套件。

## 後果

- 碰撞照引擎的平面判定，畫面是透視的，所以看起來「擦過」與「打中」會有一點落差。原型先接受。
- 恐龍裝 Lv.2–3 的全高雷射光柱在這個模式沒有畫，只看得到火焰彈。
- 上下閃避沒了，躲子彈只能靠左右移動和翻滾。
- 俯視、背後兩套小貓畫法並存：`catSprite.ts` 只屬於背後視角。新增娃娃裝時，俯視模式會自動有；背後視角要在 `GAME_SUIT_BACK` 補背影顏色（型別是 `Record<GameSuitId, …>`，沒補 `tsc` 會報錯）。
- 開發機（RTX 4070）五隻貓時，幀時間中位數 17.6 ms、p95 18.1 ms（`node tools/gallery/game-run.mjs <資料夾> light 2 behind`）。手機沒量。

## 證據

- `src/ui/game/rendererBehind.ts`
- `src/ui/game/catSprite.ts`
- `src/core/constants/gameBehind.ts`
- `src/ui/game/CardShooterModal.tsx`（`view`）
- `src/ui/game/GameLobby.tsx`
- `tools/gallery/game-behind-roll.html`（翻滾逐格）
- `tools/gallery/game-shots.mjs`、`tools/gallery/game-run.mjs`（第 4／5 個參數 `behind`）
- `docs/adr/0027-game-squad-uses-app-cat.md`
