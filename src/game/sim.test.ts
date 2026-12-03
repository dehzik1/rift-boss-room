import { describe, expect, it } from 'vitest'
import { AUTO_MAX, AUTO_MIN, BOSS_MAX_HP, PLAYER_MAX_HP, Q_BONUS } from './balance'
import { PILLARS } from './map'
import {
  castQ,
  clickBoss,
  clickTile,
  createGame,
  tick,
  toggleRun,
} from './sim'

describe('tick movement and combat', () => {
  it('walks one tile per tick and runs two after the orb is toggled', () => {
    const state = createGame()
    clickTile(state, { x: 14, y: 3 }, false)
    tick(state)
    expect(state.player.x).toBe(11)
    expect(state.player.y).toBe(3)
    toggleRun(state)
    tick(state)
    expect(state.player.x).toBe(13)
    expect(state.runToggled).toBe(true)
  })

  it('ctrl-click runs for that path only', () => {
    const state = createGame()
    clickTile(state, { x: 15, y: 3 }, true)
    expect(state.runOnce).toBe(true)
    expect(state.runToggled).toBe(false)
    tick(state)
    expect(state.player.x).toBe(12)
    let guard = 0
    while (state.path.length > 0 && guard++ < 20) tick(state)
    expect(state.player.x).toBe(15)
    expect(state.runOnce).toBe(false)
    const x = state.player.x
    clickTile(state, { x: x + 3, y: 3 }, false)
    tick(state)
    expect(state.player.x).toBe(x + 1)
  })

  it('keeps the destination marker on a blocked click and walks to a neighbor', () => {
    const state = createGame()
    const pillar = PILLARS[0]
    clickTile(state, pillar, false)
    expect(state.marker).toEqual(pillar)
    expect(state.path.some((step) => step.x === pillar.x && step.y === pillar.y)).toBe(false)
    const end = state.path.at(-1)
    expect(end).toBeTruthy()
    if (!end) return
    expect(Math.abs(end.x - pillar.x) + Math.abs(end.y - pillar.y)).toBe(1)
  })

  it('Decisive Strike grants a short run and empowers the next hit', () => {
    const state = createGame()
    castQ(state)
    clickTile(state, { x: 14, y: 3 }, false)
    tick(state)
    expect(state.player.x).toBe(12)
    expect(state.player.qArmed).toBe(true)
    expect(state.runToggled).toBe(false)

    const fight = createGame()
    clickTile(fight, { x: 10, y: 11 }, false)
    let guard = 0
    while ((fight.player.x !== 10 || fight.player.y !== 11) && guard++ < 20) tick(fight)
    expect(fight.player).toMatchObject({ x: 10, y: 11 })
    castQ(fight)
    clickBoss(fight, false)
    const before = fight.boss.hp
    tick(fight)
    const dealt = before - fight.boss.hp
    expect(dealt).toBeGreaterThanOrEqual(AUTO_MIN + Q_BONUS)
    expect(dealt).toBeLessThanOrEqual(AUTO_MAX + Q_BONUS)
    expect(fight.player.qArmed).toBe(false)
  })

  it('damages Morvane when Garen is sent in', () => {
    const state = createGame()
    clickBoss(state, true)
    let guard = 0
    while (state.boss.hp === BOSS_MAX_HP && state.phase === 'playing' && guard++ < 25) tick(state)
    expect(state.boss.hp).toBeLessThan(BOSS_MAX_HP)
  })

  it('corrupts you for standing in the telegraph', () => {
    const state = createGame()
    let sawRed = false
    let guard = 0
    while (!state.log.some((line) => line.text === 'You have been corrupted!') && guard++ < 30) {
      tick(state)
      if (state.hitsplats.some((splat) => splat.target === 'player' && splat.amount > 0)) sawRed = true
    }
    expect(state.log.some((line) => line.text === 'You have been corrupted!')).toBe(true)
    expect(state.player.hp).toBeLessThan(PLAYER_MAX_HP)
    expect(sawRed).toBe(true)
  })

  it('splashes a blue zero when you step off the telegraph', () => {
    const state = createGame()
    let guard = 0
    while (state.hazards.length === 0 && guard++ < 20) tick(state)
    expect(state.hazards.length).toBe(1)
    const hazard = state.hazards[0]
    clickTile(state, { x: 16, y: 3 }, true)
    let sawBlue = false
    guard = 0
    while (state.hazards.includes(hazard) && guard++ < 10) {
      tick(state)
      if (state.hitsplats.some((splat) => splat.target === 'player' && splat.amount === 0)) sawBlue = true
    }
    expect(state.hazards.includes(hazard)).toBe(false)
    expect(state.player.x).toBeGreaterThanOrEqual(12)
    expect(state.log.some((line) => line.text === 'You have been corrupted!')).toBe(false)
    expect(sawBlue).toBe(true)
  })
})
