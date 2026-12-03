import { describe, expect, it } from 'vitest'
import { MAP_SIZE } from '../game/map'
import { computeLayout, screenToTile, tileToScreen } from './iso'

describe('isometric picking', () => {
  it('maps every tile center back to that tile', () => {
    for (const [w, h] of [
      [800, 600],
      [1280, 720],
      [500, 500],
    ] as const) {
      const layout = computeLayout(w, h, MAP_SIZE)
      for (let y = 0; y < MAP_SIZE; y++) {
        for (let x = 0; x < MAP_SIZE; x++) {
          const point = tileToScreen(layout, x, y)
          expect(screenToTile(layout, point.x, point.y)).toEqual({ x, y })
          expect(screenToTile(layout, point.x + 0.5, point.y + 0.5)).toEqual({ x, y })
        }
      }
    }
  })
})
