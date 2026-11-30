# 0027 小遊戲的小貓改用 App 的 CatBody，疊在畫布上，不另外畫

狀態：採用

（部分取代 0026「動態精靈統一由 Canvas 2D 繪製」）
日期：2026-11-30

## 背景

0026 讓小遊戲的地貌、敵人、子彈、小貓都畫在 Canvas 2D 上。小貓因此另外畫了一套俯視背影（`catSprite.ts`），之後又為了翻滾加了正面。

使用者連退三次：
- 背影「不討喜」。
- 翻滾把臉貼在後腦、壓扁轉身，「嚇死人」。
- 重畫後仍然「壓扁很醜」，他太太說「貓貓超醜」。

主席上網查了可愛射擊遊戲的畫法：
- 角色幾乎都讓臉朝玩家，或採斜側。
- 射擊遊戲的「翻滾」是傾斜畫格，不是壓扁轉身。

接著把 App 的小貓（`CatBody`，衣櫥同一套娃娃裝）和遊戲裡的貓並排給使用者看。他選了 App 小貓的 `fly` 姿勢，翻滾選「原地轉一圈、不壓扁」。

## 決定

- 小遊戲的小貓直接用 `src/ui/kit/CatBody.tsx`：姿勢 `fly`，轉 90 度讓頭朝畫面上方（使用者說「臉朝上」），往左移動時鏡像。毛色照家裡的貓，套裝用 `GAME_SUITS[].outfit`，跟衣櫥是同一套配件。領隊多披衣櫥的小披風（`cape`）。數值在 `GAME_SQUAD_ART`。
- 小貓用 DOM 疊在畫布上（`src/ui/game/SquadLayer.tsx`），位在畫布之上、HUD 之下：
  - React 只在套裝或毛色改變時重畫。
  - 每一格由 `updateSquadLayer` 直接改 transform（`cqw` 換算邏輯座標）與 class，不經過 React。
  - 畫布只畫小貓地上的影子。
- 翻滾是整隻原地小跳、旋轉 360 度，大小不變、不壓扁。減少動態時不轉，只閃一下邊。
- 引擎不變：位置、翻滾時間、無敵仍在 `src/game/engine.ts`，不碰 DOM，不進存檔。

## 放棄的做法

- 繼續在 Canvas 上另外畫一套貓（`catSprite.ts`，已刪除）：
  - 重做三次都被退，跟 App 裡她熟悉的小貓長得不一樣。
  - 換視角得另外畫一整套。
- 把 `CatBody` 的 SVG 轉成圖片再畫進 Canvas：
  - SVG 裡用了 CSS 變數，轉圖要先把顏色算出來。
  - 會失去 `CatBody` 自帶的動態（`ItemMotion`、姿勢動畫）。
  - 最多 5 隻，疊 DOM 的成本很小。

## 後果

- 遊戲裡的貓跟小貓頁、衣櫥完全一致。之後新增娃娃裝，遊戲會自動有，不必再畫一份。
- 小貓蓋在畫布的子彈、名牌之上；全畫面閃光（畫在畫布上）會在小貓下面。
- 疊層依賴 `.cb-game-stage` 的 `container-type`，位置用 `cqw` 換算。容器查詢單位要 iOS 16 以上。
- 五隻貓時開發機的幀時間 16.7 ms（`tools/gallery/game-run.mjs`）。手機沒量。

## 證據

- `src/ui/game/SquadLayer.tsx`
- `src/core/constants/game.ts`（`GAME_SQUAD_ART`）
- `src/ui/game/renderer.ts`（只畫影子）
- `src/ui/game/CardShooterModal.tsx`
- `tools/gallery/game-squad.html`（翻滾逐格）
- `docs/adr/0026-card-shooter-isolated-engine.md`
