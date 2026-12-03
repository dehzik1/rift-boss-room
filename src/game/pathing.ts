import type { Tile } from './types'

/**
 * Player pathfinding, matching the OSRS client's BFS.
 *
 * Neighbor order is the client's (OSRS Wiki "Pathfinding", and the client
 * pathfinder): west, east, south, north, then southwest, southeast, northwest,
 * northeast. Cardinals are tried before diagonals, so when two shortest routes
 * exist the one that steps straight first is kept. Diagonals are still taken
 * whenever they make the route shorter.
 *
 * A diagonal step is rejected when either adjacent cardinal tile is blocked
 * or off the map. That is the "no cutting corners" rule.
 *
 * Coordinates: x increases east, y increases north.
 *
 * If the goal tile is blocked or unreachable, the target becomes the visited
 * tile inside the 21×21 window centered on the goal (goal ± 10) with the
 * smallest squared Euclidean distance to the goal footprint. Ties go to the
 * shorter BFS distance, then to whichever tile the scan meets first, which is
 * west-to-east and south-to-north. Tiles at BFS distance >= 100 are ignored.
 * If that window holds nothing reachable, there is no path.
 *
 * The room is 20×20, so the client's 128×128 search limit never clips a route
 * and the 25-checkpoint compression would not change the steps we store.
 */

export interface Grid {
  width: number
  height: number
  blocked: ReadonlySet<string>
}

export interface PathResult {
  /** Steps after the start tile, ending on `end` when a route exists. */
  steps: Tile[]
  /** Tile the walker actually stops on. Null when nothing in the 21×21 window is reachable. */
  end: Tile | null
  reachedGoal: boolean
}

/** West, east, south, north, then the four diagonals. */
export const OSRS_NEIGHBOR_ORDER: readonly { dx: number; dy: number }[] = [
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: 1, dy: 1 },
]

export const APPROACH_RADIUS = 10
export const APPROACH_COST_CAP = 1000
export const APPROACH_DISTANCE_CAP = 100

export function keyOf(x: number, y: number): string {
  return `${x},${y}`
}

export function inBounds(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height
}

export function isBlocked(grid: Grid, x: number, y: number): boolean {
  return grid.blocked.has(keyOf(x, y))
}

/** One legal step. Diagonals require both shoulder tiles to be open. */
export function canStep(grid: Grid, x: number, y: number, dx: number, dy: number): boolean {
  if (dx === 0 && dy === 0) return false
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false
  const nx = x + dx
  const ny = y + dy
  if (!inBounds(grid, nx, ny) || isBlocked(grid, nx, ny)) return false
  if (dx !== 0 && dy !== 0) {
    if (!inBounds(grid, x + dx, y) || isBlocked(grid, x + dx, y)) return false
    if (!inBounds(grid, x, y + dy) || isBlocked(grid, x, y + dy)) return false
  }
  return true
}

export function findPath(grid: Grid, start: Tile, goal: Tile): PathResult {
  const goals = new Set<string>()
  if (inBounds(grid, goal.x, goal.y) && !isBlocked(grid, goal.x, goal.y)) {
    goals.add(keyOf(goal.x, goal.y))
  }
  return search(grid, start, goals, goal)
}

/**
 * Path to the closest reachable tile within Chebyshev `range` of `target`
 * (the target tile itself is not a standing tile). Discovery order is the
 * BFS order, so the first in-range tile found is the nearest, with the
 * client's tie break.
 */
export function findPathToRange(grid: Grid, start: Tile, target: Tile, range: number): PathResult {
  const goals = new Set<string>()
  for (let y = target.y - range; y <= target.y + range; y++) {
    for (let x = target.x - range; x <= target.x + range; x++) {
      if (!inBounds(grid, x, y) || isBlocked(grid, x, y)) continue
      const cheb = Math.max(Math.abs(x - target.x), Math.abs(y - target.y))
      if (cheb >= 1 && cheb <= range) goals.add(keyOf(x, y))
    }
  }
  return search(grid, start, goals, target)
}

interface Node {
  x: number
  y: number
  dist: number
}

function search(grid: Grid, start: Tile, goals: Set<string>, anchor: Tile): PathResult {
  const startKey = keyOf(start.x, start.y)
  if (goals.has(startKey)) {
    return { steps: [], end: { x: start.x, y: start.y }, reachedGoal: true }
  }

  const queue: Node[] = [{ x: start.x, y: start.y, dist: 0 }]
  const parent = new Map<string, string>()
  const distance = new Map<string, number>([[startKey, 0]])
  const visited = new Set<string>([startKey])

  let found: Tile | null = null
  let head = 0
  while (head < queue.length && !found) {
    const cur = queue[head]
    head += 1
    for (const dir of OSRS_NEIGHBOR_ORDER) {
      if (!canStep(grid, cur.x, cur.y, dir.dx, dir.dy)) continue
      const nx = cur.x + dir.dx
      const ny = cur.y + dir.dy
      const key = keyOf(nx, ny)
      if (visited.has(key)) continue
      visited.add(key)
      parent.set(key, keyOf(cur.x, cur.y))
      const nextDist = cur.dist + 1
      distance.set(key, nextDist)
      if (goals.has(key)) {
        found = { x: nx, y: ny }
        break
      }
      queue.push({ x: nx, y: ny, dist: nextDist })
    }
  }

  if (found) {
    return { steps: reconstruct(parent, start, found), end: found, reachedGoal: true }
  }

  const approach = closestApproach(grid, anchor, distance)
  if (!approach) return { steps: [], end: null, reachedGoal: false }
  if (approach.x === start.x && approach.y === start.y) {
    return { steps: [], end: approach, reachedGoal: false }
  }
  return {
    steps: reconstruct(parent, start, approach),
    end: approach,
    reachedGoal: false,
  }
}

function closestApproach(grid: Grid, anchor: Tile, distance: Map<string, number>): Tile | null {
  let best: Tile | null = null
  let bestCost = APPROACH_COST_CAP
  let bestDist = APPROACH_DISTANCE_CAP
  const x0 = anchor.x - APPROACH_RADIUS
  const x1 = anchor.x + APPROACH_RADIUS
  const y0 = anchor.y - APPROACH_RADIUS
  const y1 = anchor.y + APPROACH_RADIUS
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (!inBounds(grid, x, y)) continue
      const dist = distance.get(keyOf(x, y))
      if (dist === undefined || dist >= APPROACH_DISTANCE_CAP) continue
      const cost = squaredDistanceToFootprint(x, y, anchor.x, anchor.y, 1, 1)
      if (cost < bestCost || (cost === bestCost && dist < bestDist)) {
        bestCost = cost
        bestDist = dist
        best = { x, y }
      }
    }
  }
  return best
}

function squaredDistanceToFootprint(
  x: number,
  y: number,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
): number {
  let dx = 0
  if (x < anchorX) dx = anchorX - x
  else if (x > anchorX + width - 1) dx = x - (anchorX + width - 1)
  let dy = 0
  if (y < anchorY) dy = anchorY - y
  else if (y > anchorY + height - 1) dy = y - (anchorY + height - 1)
  return dx * dx + dy * dy
}

function reconstruct(parent: Map<string, string>, start: Tile, end: Tile): Tile[] {
  const steps: Tile[] = []
  let key = keyOf(end.x, end.y)
  const startKey = keyOf(start.x, start.y)
  const guard = gridGuard(parent.size + 2)
  for (let i = 0; i < guard && key !== startKey; i++) {
    const [xs, ys] = key.split(',')
    steps.push({ x: Number(xs), y: Number(ys) })
    const prev = parent.get(key)
    if (!prev) break
    key = prev
  }
  steps.reverse()
  return steps
}

function gridGuard(n: number): number {
  return Math.max(8, n)
}
