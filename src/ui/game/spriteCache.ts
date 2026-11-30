// 離屏圖塊快取與資源回收器：預烤地貌長條與常用貼圖，並於切換地貌／超出 LRU 上限／關閉彈窗時主動將 canvas.width=0, height=0 釋放 GPU 記憶體。
import { GAME_LIMITS, GAME_VIEW } from '../../core/constants/game';
import type { GameBiomeId } from '../../core/types';

export interface CanvasSurface {
  width: number;
  height: number;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface GameAssetCacheOptions {
  maxEntries?: number;
  createCanvas?: (width: number, height: number) => CanvasSurface;
}

export interface GameAssetCache {
  getBiomeStrip(
    biomeId: GameBiomeId,
    dark: boolean,
    dpr: number,
    painter: (ctx: CanvasRenderingContext2D) => void,
  ): CanvasSurface | null;
  getSprite(
    key: string,
    logicalWidth: number,
    logicalHeight: number,
    dpr: number,
    painter: (ctx: CanvasRenderingContext2D) => void,
  ): CanvasSurface | null;
  evictUnused(keepKeys?: ReadonlySet<string>): number;
  dispose(): void;
  stats(): { biomeCached: boolean; spriteCount: number; disposedCount: number };
}

function defaultCreateCanvas(width: number, height: number): CanvasSurface {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** 顯式歸零畫布尺寸，通知瀏覽器／iOS Safari 立即回收底層繪圖記憶體。 */
export function releaseSurface(surface: CanvasSurface | null | undefined): boolean {
  if (!surface) return false;
  if (surface.width === 0 && surface.height === 0) return false;
  surface.width = 0;
  surface.height = 0;
  return true;
}

/** 將快取畫布貼到目標 2D Context（僅在瀏覽器環境下執行）。 */
export function blitSurface(
  ctx: CanvasRenderingContext2D,
  surface: CanvasSurface,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  ctx.drawImage(surface as unknown as CanvasImageSource, dx, dy, dw, dh);
}

export function createGameAssetCache(options?: GameAssetCacheOptions): GameAssetCache {
  const maxEntries = Math.max(1, options?.maxEntries ?? GAME_LIMITS.spriteCacheMaxEntries);
  const makeCanvas = options?.createCanvas ?? defaultCreateCanvas;

  let activeBiomeKey: string | null = null;
  let activeBiomeSurface: CanvasSurface | null = null;
  const sprites = new Map<string, CanvasSurface>();
  let disposedCount = 0;

  const reclaim = (surface: CanvasSurface | null | undefined) => {
    if (releaseSurface(surface)) {
      disposedCount += 1;
    }
  };

  return {
    getBiomeStrip(biomeId, dark, dpr, painter) {
      const key = `${biomeId}:${dark ? 'd' : 'l'}:${dpr}`;
      if (activeBiomeKey === key && activeBiomeSurface) {
        return activeBiomeSurface;
      }

      // 切換地貌、日夜模式或 DPR 時立刻回收上一張地貌長條畫布
      reclaim(activeBiomeSurface);
      activeBiomeSurface = null;
      activeBiomeKey = null;

      const w = Math.max(1, Math.round(GAME_VIEW.width * dpr));
      const h = Math.max(1, Math.round(GAME_VIEW.height * dpr));
      const surface = makeCanvas(w, h);
      const ctx = surface.getContext('2d');
      if (!ctx) {
        reclaim(surface);
        return null;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      painter(ctx);

      activeBiomeKey = key;
      activeBiomeSurface = surface;
      return surface;
    },

    getSprite(key, logicalWidth, logicalHeight, dpr, painter) {
      const fullKey = `${key}:${dpr}`;
      const existing = sprites.get(fullKey);
      if (existing) {
        // 刷新 LRU 順序
        sprites.delete(fullKey);
        sprites.set(fullKey, existing);
        return existing;
      }

      while (sprites.size >= maxEntries) {
        const oldestKey = sprites.keys().next().value;
        if (oldestKey === undefined) break;
        const oldest = sprites.get(oldestKey);
        sprites.delete(oldestKey);
        reclaim(oldest);
      }

      const w = Math.max(1, Math.round(logicalWidth * dpr));
      const h = Math.max(1, Math.round(logicalHeight * dpr));
      const surface = makeCanvas(w, h);
      const ctx = surface.getContext('2d');
      if (!ctx) {
        reclaim(surface);
        return null;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      painter(ctx);

      sprites.set(fullKey, surface);
      return surface;
    },

    evictUnused(keepKeys) {
      let removed = 0;
      for (const [k, surface] of [...sprites.entries()]) {
        if (keepKeys && keepKeys.has(k)) continue;
        sprites.delete(k);
        reclaim(surface);
        removed += 1;
      }
      return removed;
    },

    dispose() {
      reclaim(activeBiomeSurface);
      activeBiomeSurface = null;
      activeBiomeKey = null;

      for (const surface of sprites.values()) {
        reclaim(surface);
      }
      sprites.clear();
    },

    stats() {
      return {
        biomeCached: activeBiomeSurface !== null,
        spriteCount: sprites.size,
        disposedCount,
      };
    },
  };
}
