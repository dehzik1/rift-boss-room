export interface Tile {
  x: number
  y: number
}

export type Phase = 'playing' | 'won' | 'lost'

export type LogKind = 'boss' | 'system' | 'info'

export interface LogLine {
  id: number
  kind: LogKind
  text: string
}

export interface Hitsplat {
  id: number
  x: number
  y: number
  amount: number
  tick: number
  target: 'player' | 'boss'
  empowered: boolean
}

export interface Hazard {
  tiles: Tile[]
  fuse: number
}

export interface Projectile {
  from: Tile
  to: Tile
  tick: number
}

export interface Impact {
  tiles: Tile[]
  tick: number
}

export interface PlayerState {
  x: number
  y: number
  fromX: number
  fromY: number
  via: Tile[]
  hp: number
  maxHp: number
  attackCd: number
  qCd: number
  qArmed: boolean
  qWindow: number
  haste: number
  swingTick: number
}

export interface BossState {
  x: number
  y: number
  hp: number
  maxHp: number
  autoCd: number
  mechCd: number
}

export interface GameState {
  tick: number
  phase: Phase
  seed: number
  seq: number
  player: PlayerState
  boss: BossState
  path: Tile[]
  marker: Tile | null
  engaging: boolean
  runToggled: boolean
  runOnce: boolean
  hazards: Hazard[]
  hitsplats: Hitsplat[]
  projectiles: Projectile[]
  impacts: Impact[]
  log: LogLine[]
  hurtTick: number
  tauntCursor: number
}
