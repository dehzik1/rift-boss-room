import { TICK_MS } from './game/balance'
import { MAP_SIZE } from './game/map'
import {
  castLocked,
  castQ,
  clickBoss,
  clickTile,
  createGame,
  tick,
  toggleRun,
} from './game/sim'
import type { GameState, Tile } from './game/types'
import { computeLayout, screenToTile, tileToScreen, type ViewLayout } from './render/iso'
import { render } from './render/renderer'
import { createHud } from './ui/hud'
import './style.css'

export interface RiftRoomHandle {
  dispose: () => void
  getState: () => GameState
  tick: () => void
  restart: () => void
  toggleRun: () => void
  castQ: () => void
  clickTile: (tile: Tile, runOnce?: boolean) => void
  clickBoss: (runOnce?: boolean) => void
  /** Canvas-local CSS pixels for a tile center. Useful for the demo page. */
  projectTile: (tile: Tile) => { x: number; y: number } | null
}

export function mountRiftBossRoom(container: HTMLElement): RiftRoomHandle {
  const shell = createHud(container, {
    onRun: () => {
      toggleRun(state)
      shell.update(state)
    },
    onAbility: (key) => {
      if (key === 'Q') castQ(state)
      else castLocked(state)
      shell.update(state)
    },
    onRestart: () => {
      restart()
    },
  })

  const canvas = shell.canvas
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('2D canvas is unavailable')
  const ctx: CanvasRenderingContext2D = context

  let state = createGame()
  let layout: ViewLayout = computeLayout(1, 1, MAP_SIZE)
  let viewW = 1
  let viewH = 1
  let hover: Tile | null = null
  let raf = 0

  function resize(): void {
    const rect = shell.stage.getBoundingClientRect()
    viewW = Math.max(1, rect.width)
    viewH = Math.max(1, rect.height)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(viewW * dpr))
    canvas.height = Math.max(1, Math.floor(viewH * dpr))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    layout = computeLayout(viewW, viewH, MAP_SIZE)
  }

  function paint(now: number, alpha: number): void {
    render(ctx, { state, layout, alpha, time: now, hover, viewW, viewH })
    shell.update(state)
  }

  function localPoint(ev: MouseEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect()
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
  }

  function onClick(ev: MouseEvent): void {
    const point = localPoint(ev)
    const runOnce = ev.ctrlKey || ev.metaKey
    const bossAt = tileToScreen(layout, state.boss.x, state.boss.y)
    const dx = point.x - bossAt.x
    const dy = point.y - (bossAt.y - layout.hy * 1.5)
    const reach = layout.hy * 1.55
    if (dx * dx + dy * dy <= reach * reach) {
      clickBoss(state, runOnce)
      shell.update(state)
      return
    }
    const tile = screenToTile(layout, point.x, point.y)
    if (!tile) return
    if (tile.x === state.boss.x && tile.y === state.boss.y) clickBoss(state, runOnce)
    else clickTile(state, tile, runOnce)
    shell.update(state)
  }

  function onMove(ev: MouseEvent): void {
    const point = localPoint(ev)
    hover = screenToTile(layout, point.x, point.y)
  }

  function onLeave(): void {
    hover = null
  }

  function onMenu(ev: Event): void {
    ev.preventDefault()
  }

  function onKey(ev: KeyboardEvent): void {
    if (ev.key !== 'q' && ev.key !== 'Q') return
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return
    ev.preventDefault()
    castQ(state)
    shell.update(state)
  }

  const observer = new ResizeObserver(() => resize())
  observer.observe(shell.stage)
  canvas.addEventListener('click', onClick)
  canvas.addEventListener('mousemove', onMove)
  canvas.addEventListener('mouseleave', onLeave)
  canvas.addEventListener('contextmenu', onMenu)
  window.addEventListener('keydown', onKey)

  resize()
  shell.update(state)

  let last = performance.now()
  let acc = 0
  const loop = (now: number): void => {
    const dt = Math.min(100, now - last)
    last = now
    acc += dt
    let steps = 0
    while (acc >= TICK_MS && steps < 4) {
      tick(state)
      acc -= TICK_MS
      steps += 1
    }
    if (acc > TICK_MS) acc = 0
    paint(now, Math.min(1, acc / TICK_MS))
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)

  function restart(): void {
    state = createGame()
    hover = null
    shell.update(state)
  }

  return {
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('keydown', onKey)
      shell.destroy()
    },
    getState: () => state,
    tick() {
      tick(state)
      shell.update(state)
    },
    restart,
    toggleRun() {
      toggleRun(state)
      shell.update(state)
    },
    castQ() {
      castQ(state)
      shell.update(state)
    },
    clickTile(tile, runOnce = false) {
      clickTile(state, tile, runOnce)
      shell.update(state)
    },
    clickBoss(runOnce = false) {
      clickBoss(state, runOnce)
      shell.update(state)
    },
    projectTile(tile) {
      if (viewW < 2 || viewH < 2) return null
      return tileToScreen(layout, tile.x, tile.y)
    },
  }
}
