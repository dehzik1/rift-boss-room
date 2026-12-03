import { keyOf, type Grid } from './pathing'
import type { Tile } from './types'

export const MAP_SIZE = 20

/** South of the circle, facing the boss. */
export const PLAYER_SPAWN: Tile = { x: 10, y: 3 }

/** Stands on the glowing circle. The tile itself is not walkable. */
export const BOSS_SPAWN: Tile = { x: 10, y: 12 }

/** Full-blocking stone. Diagonals cannot clip their corners. */
export const PILLARS: readonly Tile[] = [
  { x: 4, y: 16 },
  { x: 15, y: 16 },
  { x: 4, y: 6 },
  { x: 15, y: 6 },
  { x: 7, y: 12 },
  { x: 13, y: 12 },
  { x: 6, y: 9 },
  { x: 14, y: 9 },
  { x: 8, y: 5 },
  { x: 12, y: 5 },
]

function buildArena(): Grid {
  const blocked = new Set<string>()
  for (const pillar of PILLARS) blocked.add(keyOf(pillar.x, pillar.y))
  blocked.add(keyOf(BOSS_SPAWN.x, BOSS_SPAWN.y))
  return { width: MAP_SIZE, height: MAP_SIZE, blocked }
}

export const arenaGrid: Grid = buildArena()
