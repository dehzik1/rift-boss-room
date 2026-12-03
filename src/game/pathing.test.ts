import { describe, expect, it } from 'vitest'
import { arenaGrid, PILLARS, PLAYER_SPAWN } from './map'
import {
  canStep,
  findPath,
  findPathToRange,
  keyOf,
  type Grid,
} from './pathing'
import type { Tile } from './types'

function openGrid(width: number, height: number, blocked: Tile[] = []): Grid {
  return {
    width,
    height,
    blocked: new Set(blocked.map((tile) => keyOf(tile.x, tile.y))),
  }
}

describe('OSRS pathing', () => {
  it('steps diagonally when that is strictly shorter', () => {
    const grid = openGrid(8, 8)
    const result = findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 })
    expect(result.reachedGoal).toBe(true)
    expect(result.steps).toEqual([{ x: 1, y: 1 }])
  })

  it('checks cardinals before diagonals, so a tie keeps the straight step first', () => {
    const grid = openGrid(12, 12)
    const result = findPath(grid, { x: 5, y: 5 }, { x: 7, y: 6 })
    expect(result.reachedGoal).toBe(true)
    expect(result.steps).toEqual([
      { x: 6, y: 5 },
      { x: 7, y: 6 },
    ])
  })

  it('walks a straight corridor in one tile steps', () => {
    const grid = openGrid(10, 6)
    const result = findPath(grid, { x: 1, y: 2 }, { x: 6, y: 2 })
    expect(result.steps.map((tile) => tile.x)).toEqual([2, 3, 4, 5, 6])
    expect(result.steps.every((tile) => tile.y === 2)).toBe(true)
  })

  it('does not cut a blocked corner', () => {
    const grid = openGrid(5, 5, [{ x: 1, y: 0 }])
    expect(canStep(grid, 0, 0, 1, 1)).toBe(false)
    const result = findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 })
    expect(result.reachedGoal).toBe(true)
    expect(result.steps).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ])
  })

  it('routes a blocked click to the nearest tile in the 21x21 window, west on a tie', () => {
    const grid = openGrid(21, 21, [{ x: 10, y: 10 }])
    const result = findPath(grid, { x: 0, y: 0 }, { x: 10, y: 10 })
    expect(result.reachedGoal).toBe(false)
    expect(result.end).toEqual({ x: 9, y: 10 })
    expect(result.steps.at(-1)).toEqual({ x: 9, y: 10 })
    expect(result.steps.some((tile) => tile.x === 10 && tile.y === 10)).toBe(false)
  })

  it('gives up when the 21x21 window contains no reachable tile', () => {
    const blocked: Tile[] = []
    for (let y = 0; y < 30; y++) blocked.push({ x: 2, y })
    const grid = openGrid(30, 30, blocked)
    const result = findPath(grid, { x: 0, y: 0 }, { x: 20, y: 10 })
    expect(result.reachedGoal).toBe(false)
    expect(result.end).toBeNull()
    expect(result.steps).toEqual([])
  })

  it('paths onto the nearest melee tile and not onto the boss', () => {
    const grid = openGrid(20, 20, [{ x: 10, y: 10 }])
    const result = findPathToRange(grid, { x: 0, y: 0 }, { x: 10, y: 10 }, 1)
    expect(result.reachedGoal).toBe(true)
    expect(result.end).toEqual({ x: 9, y: 9 })
    expect(result.steps.at(-1)).toEqual({ x: 9, y: 9 })
    for (const step of result.steps) {
      expect(step).not.toEqual({ x: 10, y: 10 })
    }
  })

  it('stays put when already in attack range', () => {
    const grid = openGrid(12, 12, [{ x: 5, y: 5 }])
    const result = findPathToRange(grid, { x: 4, y: 5 }, { x: 5, y: 5 }, 1)
    expect(result).toEqual({
      steps: [],
      end: { x: 4, y: 5 },
      reachedGoal: true,
    })
  })

  it('keeps every arena step legal, including around pillars', () => {
    const result = findPath(arenaGrid, PLAYER_SPAWN, { x: 1, y: 18 })
    expect(result.end).toEqual({ x: 1, y: 18 })
    let prev = PLAYER_SPAWN
    for (const step of result.steps) {
      expect(canStep(arenaGrid, prev.x, prev.y, step.x - prev.x, step.y - prev.y)).toBe(true)
      prev = step
    }
    for (const pillar of PILLARS) {
      expect(result.steps.some((step) => step.x === pillar.x && step.y === pillar.y)).toBe(false)
    }
  })
})
