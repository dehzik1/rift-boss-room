import {
  AUTO_MAX,
  AUTO_MIN,
  ATTACK_INTERVAL,
  BOSS_AUTO_INTERVAL,
  BOSS_AUTO_MAX,
  BOSS_AUTO_MIN,
  BOSS_AUTO_WINDUP,
  BOSS_MAX_HP,
  HASTE_TICKS,
  MELEE_RANGE,
  PLAYER_MAX_HP,
  Q_BONUS,
  Q_COOLDOWN,
  Q_WINDOW,
  RUN_STEPS,
  SPLAT_LIFETIME,
  TAUNT_INTERVAL,
  TELEGRAPH_DAMAGE,
  TELEGRAPH_FUSE,
  TELEGRAPH_INTERVAL,
  TELEGRAPH_RADIUS,
  TELEGRAPH_WINDUP,
  WALK_STEPS,
} from './balance'
import { arenaGrid, BOSS_SPAWN, PLAYER_SPAWN } from './map'
import { findPath, findPathToRange, inBounds } from './pathing'
import type { GameState, Hazard, LogKind, Tile } from './types'

const TAUNTS = [
  'Morvane: These claws remember the shape of a throat.',
  'Morvane: The circle is not a ward. It is a mouth.',
  'Morvane: I smell the living on you. It will not last.',
  'Morvane: Kneel, little sword. The floor is already waking.',
  'Morvane: I was buried under this stone. You can keep me company.',
  'Morvane: Run, then. The rift runs further than you do.',
]

const MARKS = [
  'Morvane: The stone opens. Stay, if you are tired of moving.',
  'Morvane: I mark the ground beneath your feet.',
  'Morvane: Corruption likes a still target.',
]

export function createGame(): GameState {
  const state: GameState = {
    tick: 0,
    phase: 'playing',
    seed: 0x5eed01,
    seq: 0,
    player: {
      x: PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      fromX: PLAYER_SPAWN.x,
      fromY: PLAYER_SPAWN.y,
      via: [],
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      attackCd: 0,
      qCd: 0,
      qArmed: false,
      qWindow: 0,
      haste: 0,
      swingTick: -1,
    },
    boss: {
      x: BOSS_SPAWN.x,
      y: BOSS_SPAWN.y,
      hp: BOSS_MAX_HP,
      maxHp: BOSS_MAX_HP,
      autoCd: BOSS_AUTO_WINDUP,
      mechCd: TELEGRAPH_WINDUP,
    },
    path: [],
    marker: null,
    engaging: false,
    runToggled: false,
    runOnce: false,
    hazards: [],
    hitsplats: [],
    projectiles: [],
    impacts: [],
    log: [],
    hurtTick: -1,
    tauntCursor: 0,
  }
  addLog(state, 'boss', 'Morvane: I have waited in the dark between the rings.')
  addLog(state, 'boss', 'Morvane: Come. Leave your name on the stone.')
  return state
}

export function movementStride(state: GameState): number {
  if (state.runToggled || state.runOnce || state.player.haste > 0) return RUN_STEPS
  return WALK_STEPS
}

export function toggleRun(state: GameState): void {
  if (state.phase !== 'playing') return
  state.runToggled = !state.runToggled
}

export function castQ(state: GameState): void {
  if (state.phase !== 'playing') return
  if (state.player.qCd > 0) {
    addLog(state, 'info', 'Decisive Strike is still knitting itself back together.')
    return
  }
  state.player.qArmed = true
  state.player.qWindow = Q_WINDOW
  state.player.haste = HASTE_TICKS
  state.player.qCd = Q_COOLDOWN
  addLog(state, 'info', 'You surge forward. Your next strike is decisive.')
}

export function castLocked(state: GameState): void {
  if (state.phase !== 'playing') return
  addLog(state, 'info', 'That art is sealed. The rift will not teach it.')
}

export function clickTile(state: GameState, tile: Tile, runOnce = false): void {
  if (state.phase !== 'playing') return
  if (!inBounds(arenaGrid, tile.x, tile.y)) return
  state.marker = { x: tile.x, y: tile.y }
  state.engaging = false
  state.runOnce = runOnce
  const result = findPath(arenaGrid, { x: state.player.x, y: state.player.y }, tile)
  state.path = result.steps
}

export function clickBoss(state: GameState, runOnce = false): void {
  if (state.phase !== 'playing') return
  state.marker = { x: state.boss.x, y: state.boss.y }
  state.engaging = true
  state.runOnce = runOnce
  if (inMelee(state)) {
    state.path = []
    return
  }
  const result = findPathToRange(
    arenaGrid,
    { x: state.player.x, y: state.player.y },
    { x: state.boss.x, y: state.boss.y },
    MELEE_RANGE,
  )
  state.path = result.steps
}

export function tick(state: GameState): void {
  if (state.phase !== 'playing') return
  state.tick += 1
  pruneFx(state)

  const player = state.player
  const boss = state.boss
  if (player.attackCd > 0) player.attackCd -= 1
  if (player.qCd > 0) player.qCd -= 1
  if (boss.autoCd > 0) boss.autoCd -= 1
  if (boss.mechCd > 0) boss.mechCd -= 1

  stepPlayer(state)
  if (state.phase !== 'playing') return

  if (state.engaging && inMelee(state) && player.attackCd === 0 && boss.hp > 0) {
    const empowered = player.qArmed
    if (empowered) player.qArmed = false
    const damage = roll(state, AUTO_MIN, AUTO_MAX) + (empowered ? Q_BONUS : 0)
    boss.hp = Math.max(0, boss.hp - damage)
    addSplat(state, boss.x, boss.y, damage, 'boss', empowered)
    player.attackCd = ATTACK_INTERVAL
    player.swingTick = state.tick
    if (empowered) addLog(state, 'info', 'Your blade lands with a decisive crack.')
    if (boss.hp <= 0) {
      win(state)
      return
    }
  }

  if (boss.autoCd === 0) {
    const damage = roll(state, BOSS_AUTO_MIN, BOSS_AUTO_MAX)
    state.projectiles.push({
      from: { x: boss.x, y: boss.y },
      to: { x: player.x, y: player.y },
      tick: state.tick,
    })
    damagePlayer(state, damage)
    boss.autoCd = BOSS_AUTO_INTERVAL
    if (state.phase !== 'playing') return
  }

  resolveHazards(state)
  if (state.phase !== 'playing') return

  if (boss.mechCd === 0) {
    spawnTelegraph(state)
    boss.mechCd = TELEGRAPH_INTERVAL
  }

  if (player.haste > 0) player.haste -= 1
  if (player.qArmed) {
    player.qWindow -= 1
    if (player.qWindow <= 0) {
      player.qArmed = false
      addLog(state, 'info', 'The decisive moment passes. Your edge goes dull.')
    }
  }

  if (state.tick % TAUNT_INTERVAL === 0) {
    addLog(state, 'boss', TAUNTS[state.tauntCursor % TAUNTS.length])
    state.tauntCursor += 1
  }
}

function stepPlayer(state: GameState): void {
  const player = state.player
  const fromX = player.x
  const fromY = player.y
  const steps = state.path.splice(0, movementStride(state))
  if (steps.length === 0) {
    player.fromX = player.x
    player.fromY = player.y
    player.via = []
  } else {
    player.fromX = fromX
    player.fromY = fromY
    player.via = steps.slice(0, -1)
    const last = steps[steps.length - 1]
    player.x = last.x
    player.y = last.y
  }
  if (state.path.length === 0) state.runOnce = false
}

function resolveHazards(state: GameState): void {
  const keep: Hazard[] = []
  for (const hazard of state.hazards) {
    hazard.fuse -= 1
    if (hazard.fuse > 0) {
      keep.push(hazard)
      continue
    }
    const hit = hazard.tiles.some((tile) => tile.x === state.player.x && tile.y === state.player.y)
    state.impacts.push({ tiles: hazard.tiles, tick: state.tick })
    if (hit) {
      addLog(state, 'system', 'You have been corrupted!')
      damagePlayer(state, TELEGRAPH_DAMAGE)
    } else {
      damagePlayer(state, 0)
    }
    if (state.phase !== 'playing') break
  }
  state.hazards = keep
}

function spawnTelegraph(state: GameState): void {
  const tiles: Tile[] = []
  const cx = state.player.x
  const cy = state.player.y
  for (let dy = -TELEGRAPH_RADIUS; dy <= TELEGRAPH_RADIUS; dy++) {
    for (let dx = -TELEGRAPH_RADIUS; dx <= TELEGRAPH_RADIUS; dx++) {
      const x = cx + dx
      const y = cy + dy
      if (!inBounds(arenaGrid, x, y)) continue
      if (arenaGrid.blocked.has(`${x},${y}`)) continue
      tiles.push({ x, y })
    }
  }
  if (tiles.length === 0) return
  state.hazards.push({ tiles, fuse: TELEGRAPH_FUSE })
  addLog(state, 'boss', MARKS[state.tick % MARKS.length])
}

function damagePlayer(state: GameState, amount: number): void {
  if (state.phase !== 'playing') return
  addSplat(state, state.player.x, state.player.y, amount, 'player', false)
  if (amount <= 0) return
  state.player.hp = Math.max(0, state.player.hp - amount)
  state.hurtTick = state.tick
  if (state.player.hp <= 0) lose(state)
}

function inMelee(state: GameState): boolean {
  const dx = Math.abs(state.player.x - state.boss.x)
  const dy = Math.abs(state.player.y - state.boss.y)
  const dist = Math.max(dx, dy)
  return dist >= 1 && dist <= MELEE_RANGE
}

function win(state: GameState): void {
  state.phase = 'won'
  state.path = []
  state.engaging = false
  state.runOnce = false
  addLog(state, 'boss', 'Morvane: Seal it, then. The dark still knows my name.')
  addLog(state, 'system', 'Morvane comes apart. The circle goes dark.')
}

function lose(state: GameState): void {
  state.phase = 'lost'
  state.path = []
  state.engaging = false
  state.runOnce = false
  addLog(state, 'boss', 'Morvane: Down into the quiet. I will keep the echo.')
  addLog(state, 'system', 'The rift takes you.')
}

function addLog(state: GameState, kind: LogKind, text: string): void {
  state.seq += 1
  state.log.push({ id: state.seq, kind, text })
  if (state.log.length > 12) state.log.splice(0, state.log.length - 12)
}

function addSplat(
  state: GameState,
  x: number,
  y: number,
  amount: number,
  target: 'player' | 'boss',
  empowered: boolean,
): void {
  state.seq += 1
  state.hitsplats.push({
    id: state.seq,
    x,
    y,
    amount,
    tick: state.tick,
    target,
    empowered,
  })
}

function roll(state: GameState, min: number, max: number): number {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  if (state.seed === 0) state.seed = 1
  const unit = state.seed / 4294967296
  return min + Math.floor(unit * (max - min + 1))
}

function pruneFx(state: GameState): void {
  state.hitsplats = state.hitsplats.filter((splat) => state.tick - splat.tick <= SPLAT_LIFETIME)
  state.projectiles = state.projectiles.filter((shot) => state.tick - shot.tick <= 0)
  state.impacts = state.impacts.filter((impact) => state.tick - impact.tick <= 0)
}
