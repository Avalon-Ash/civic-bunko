# 0026 圖卡射擊小遊戲採隔離模擬引擎與混合渲染，不改存檔格式

狀態：採用
日期：2026-11-30

## 背景

考生看書疲憊時需要以短節奏小遊戲閱讀圖卡，若將每幀 60 次的位置、子彈、粒子與暫態套裝放進 `World`（`store.ts`），會讓全站 UI 每幀重繪；同時考前禁止破壞既有存檔與同步相容性（0010、0013、0018），也不得違反內容包引擎邊界（0011）。

## 決定

- 小遊戲的關卡轉換與即時模擬完全隔離於 `src/game/`（`cardStage.ts`、`engine.ts`），採無 DOM 純函式推進，不納入 `World` 或 `bus.ts`，也不讀寫 `localStorage` 與同步檔；`engine.ts` 強制各實體陣列上限並在退場時呼叫 `disposeGameState` 回收。
- 關卡波次與微閱讀內容由傳入的 `StudyCard`（`faces`、`visual`、`lawRefs`）直接轉換；RPG 地貌依 `` `${card.subjectKey ?? ''}:${card.id}` `` 雜湊決定，引擎內不出現任何內容包或科目字面值。
- 通關階段採 `boss_clear → victory_review → victory_done` 步驟切換：打敗史萊姆王後先顯示完整圖卡閱讀閘門，滑到底並達最低閱讀時間後才解鎖下一步動作並透過既有 `dispatch(world, { type: 'markCardSeen', id })` 寫回，不新增存檔或同步欄位。
- 畫面與渲染模組置於 `src/ui/game/`：背景地貌圖層與動態精靈統一由 `renderer.ts`、`sprites.ts` 在 Canvas 2D 繪製，並透過有界離屏快取 `spriteCache.ts`（限 48 項 LRU、切換地貌與關窗時釋放 canvas 緩衝）控管效能；UI 拆為 `GameHud.tsx`、`StudyFaceCard.tsx`、`GameOverlays.tsx` 與薄殼 `CardShooterModal.tsx`。

## 放棄的做法

- 將遊戲即時狀態放進 `World` 與 `UICommand`：每秒 60 幀會頻繁觸發 `bumpStore` 並重繪非遊戲分頁。
- 新增「小遊戲通關卡片」或「小遊戲小魚乾」存檔欄位：考前變動存檔結構與小魚乾經濟試算風險較高，既有 `cardsSeen` 已足以記錄看過該張圖卡。

## 後果

- 小遊戲引擎可在 Node 直接以單元測試驗證波次、套裝變身、子機跟隨與奪回流程，且零風險影響使用者存檔與同步。
- 由 `npm run lint`（含 `engine-boundary.mjs`、`no-popups.mjs`、`check-adr.mjs`）、`src/game/cardStage.test.ts` 與 `src/game/engine.test.ts` 守門。
- 代價是打贏小遊戲僅計入既有「看過圖卡」，不另外跨裝置記錄小遊戲專屬關卡數或最高連擊。

## 證據

- `src/core/constants/game.ts`
- `src/game/cardStage.ts`
- `src/game/engine.ts`
- `src/ui/game/sprites.ts`
- `src/ui/game/spriteCache.ts`
- `src/ui/game/renderer.ts`
- `src/ui/game/GameHud.tsx`
- `src/ui/game/StudyFaceCard.tsx`
- `src/ui/game/GameOverlays.tsx`
- `src/ui/game/CardShooterModal.tsx`
- `src/ui/components/cards/CardLevelScreen.tsx`
- `src/ui/screens/CardsScreen.tsx`
- `docs/adr/0010-additive-save-format-and-golden-gate.md`
- `docs/adr/0011-content-packs-and-engine-boundary.md`
