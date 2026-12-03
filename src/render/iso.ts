import type { Tile } from '../game/types'

export interface Point {
  x: number
  y: number
}

export interface ViewLayout {
  mapSize: number
  scale: number
  hx: number
  hy: number
  originX: number
  originY: number
}

/** Unscaled diamond is 52×26. The whole 20×20 floor is one big diamond. */
const BASE_TILE_W = 52
const BASE_TILE_H = 26

/**
 * 2:1 isometric. x increases east (down-right), y increases north (up-right).
 * The room's northwest corner sits at the top of the diamond.
 */
export function computeLayout(viewW: number, viewH: number, mapSize: number): ViewLayout {
  const gridW = mapSize * BASE_TILE_W
  const gridH = mapSize * BASE_TILE_H
  const margin = 8
  const fitW = Math.max(1, viewW - margin * 2)
  const fitH = Math.max(1, viewH - margin * 2)
  const scale = Math.min(fitW / gridW, fitH / gridH)
  const hx = (BASE_TILE_W / 2) * scale
  const hy = (BASE_TILE_H / 2) * scale
  const drawnW = gridW * scale
  const drawnH = gridH * scale
  return {
    mapSize,
    scale,
    hx,
    hy,
    originX: (viewW - drawnW) / 2 + drawnW / 2,
    originY: (viewH - drawnH) / 2,
  }
}

/** Screen position of a tile center. Fractional tile coords are allowed. */
export function tileToScreen(layout: ViewLayout, x: number, y: number): Point {
  const s = layout.mapSize - 1 - y
  return {
    x: layout.originX + (x - s) * layout.hx,
    y: layout.originY + (x + s) * layout.hy + layout.hy,
  }
}

/** Inverse of {@link tileToScreen} for tile centers. Returns null off the diamond. */
export function screenToTile(layout: ViewLayout, sx: number, sy: number): Tile | null {
  const a = (sx - layout.originX) / layout.hx
  const b = (sy - layout.originY) / layout.hy
  const x = Math.floor((a + b) / 2)
  const s = Math.floor((b - a) / 2)
  const y = layout.mapSize - 1 - s
  if (x < 0 || y < 0 || x >= layout.mapSize || y >= layout.mapSize) return null
  return { x, y }
}

/** Outer diamond: top, right, bottom, left. */
export function mapCorners(layout: ViewLayout): [Point, Point, Point, Point] {
  const n = layout.mapSize
  const { originX: ox, originY: oy, hx, hy } = layout
  return [
    { x: ox, y: oy },
    { x: ox + n * hx, y: oy + n * hy },
    { x: ox, y: oy + 2 * n * hy },
    { x: ox - n * hx, y: oy + n * hy },
  ]
}

/** Painter's order. Larger values are closer to the camera (south / east). */
export function tileDepth(x: number, y: number, mapSize: number): number {
  return x + (mapSize - 1 - y)
}
