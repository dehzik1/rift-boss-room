import type { GameState, Tile } from '../game/types'
import { PILLARS } from '../game/map'
import { mapCorners, tileDepth, tileToScreen, type ViewLayout } from './iso'

export interface RenderFrame {
  state: GameState
  layout: ViewLayout
  alpha: number
  time: number
  hover: Tile | null
  viewW: number
  viewH: number
}

export function render(ctx: CanvasRenderingContext2D, frame: RenderFrame): void {
  const { state, layout, alpha, time, hover, viewW, viewH } = frame
  ctx.clearRect(0, 0, viewW, viewH)
  ctx.fillStyle = '#070907'
  ctx.fillRect(0, 0, viewW, viewH)

  ctx.save()
  clipMap(ctx, layout)
  drawFloor(ctx, layout)
  drawRings(ctx, layout, state)
  drawBossCircle(ctx, layout, state)
  drawHazards(ctx, layout, state, time)
  drawMotes(ctx, layout, state, time)
  ctx.restore()

  strokeFrame(ctx, layout)
  drawActors(ctx, layout, state, alpha)
  drawImpacts(ctx, layout, state, alpha)
  if (hover && (!state.marker || hover.x !== state.marker.x || hover.y !== state.marker.y)) {
    strokeTile(ctx, layout, hover.x, hover.y, 'rgba(232, 220, 190, 0.28)', 1)
  }
  if (state.marker) {
    strokeTile(ctx, layout, state.marker.x, state.marker.y, '#3ee0d2', 2)
    drawMarker(ctx, layout, state.marker.x, state.marker.y)
  }
  for (const shot of state.projectiles) {
    if (shot.tick === state.tick) drawShot(ctx, layout, shot.from, shot.to, alpha)
  }
  if (state.hurtTick === state.tick) {
    ctx.fillStyle = `rgba(110, 8, 8, ${0.2 * (1 - alpha)})`
    ctx.fillRect(0, 0, viewW, viewH)
  }
  drawBarsAndSplats(ctx, layout, state, alpha)
}

function clipMap(ctx: CanvasRenderingContext2D, layout: ViewLayout): void {
  const [top, right, bottom, left] = mapCorners(layout)
  ctx.beginPath()
  ctx.moveTo(top.x, top.y)
  ctx.lineTo(right.x, right.y)
  ctx.lineTo(bottom.x, bottom.y)
  ctx.lineTo(left.x, left.y)
  ctx.closePath()
  ctx.clip()
}

function strokeFrame(ctx: CanvasRenderingContext2D, layout: ViewLayout): void {
  const [top, right, bottom, left] = mapCorners(layout)
  ctx.beginPath()
  ctx.moveTo(top.x, top.y)
  ctx.lineTo(right.x, right.y)
  ctx.lineTo(bottom.x, bottom.y)
  ctx.lineTo(left.x, left.y)
  ctx.closePath()
  ctx.lineWidth = Math.max(6, 10 * layout.scale)
  ctx.strokeStyle = '#241f1a'
  ctx.stroke()
  ctx.lineWidth = Math.max(2, 3 * layout.scale)
  ctx.strokeStyle = '#5c5142'
  ctx.stroke()
}

function drawFloor(ctx: CanvasRenderingContext2D, layout: ViewLayout): void {
  for (let y = 0; y < layout.mapSize; y++) {
    for (let x = 0; x < layout.mapSize; x++) {
      traceTile(ctx, layout, x, y)
      ctx.fillStyle = tileFill(x, y, layout.mapSize)
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'
      ctx.stroke()
      const n = hash(x, y)
      if (n % 11 === 0) drawCrack(ctx, layout, x, y, n)
      else if (n % 17 === 0) drawPebbles(ctx, layout, x, y, n)
    }
  }
}

function tileFill(x: number, y: number, mapSize: number): string {
  const n = hash(x, y)
  const checker = ((x + y) & 1) === 0
  let r = (checker ? 27 : 20) + (n % 5) - 2
  let g = (checker ? 36 : 29) + (n % 5) - 2
  let b = (checker ? 31 : 26) + ((n >> 4) % 4) - 1
  if (x === 0 || y === 0 || x === mapSize - 1 || y === mapSize - 1) {
    r -= 7
    g -= 7
    b -= 5
  }
  return `rgb(${clamp8(r)}, ${clamp8(g)}, ${clamp8(b)})`
}

function drawCrack(ctx: CanvasRenderingContext2D, layout: ViewLayout, x: number, y: number, n: number): void {
  const c = tileToScreen(layout, x, y)
  const wobble = (n % 7) - 3
  ctx.save()
  traceTile(ctx, layout, x, y)
  ctx.clip()
  ctx.beginPath()
  ctx.moveTo(c.x - layout.hx * 0.35, c.y - layout.hy * 0.2)
  ctx.lineTo(c.x + wobble, c.y)
  ctx.lineTo(c.x + layout.hx * 0.3, c.y + layout.hy * 0.25)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawPebbles(ctx: CanvasRenderingContext2D, layout: ViewLayout, x: number, y: number, n: number): void {
  const c = tileToScreen(layout, x, y)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)'
  const ox = ((n >> 3) % 5) - 2
  ctx.fillRect(c.x - 4 + ox, c.y - 1, 2, 2)
  ctx.fillRect(c.x + 2, c.y + 2, 3, 2)
}

function drawRings(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState): void {
  const cx = state.boss.x
  const cy = state.boss.y
  const radii = [3, 5.15, 7.3, 9.45]
  for (const radius of radii) {
    strokeWorldCircle(ctx, layout, cx, cy, radius, 'rgba(48, 196, 186, 0.16)', Math.max(4, 6 * layout.scale))
    strokeWorldCircle(ctx, layout, cx, cy, radius, 'rgba(126, 245, 232, 0.72)', Math.max(1.25, 1.7 * layout.scale))
  }
}

function drawBossCircle(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState): void {
  const dim = state.phase === 'won' ? 0.25 : 1
  ctx.save()
  ctx.globalAlpha = dim
  fillWorldCircle(ctx, layout, state.boss.x, state.boss.y, 1.55, 'rgba(64, 230, 216, 0.13)')
  strokeWorldCircle(ctx, layout, state.boss.x, state.boss.y, 1.15, 'rgba(190, 255, 248, 0.85)', Math.max(2, 2.4 * layout.scale))
  strokeWorldCircle(ctx, layout, state.boss.x, state.boss.y, 0.62, 'rgba(230, 255, 252, 0.55)', Math.max(1, 1.4 * layout.scale))
  ctx.restore()
}

function drawHazards(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState, time: number): void {
  for (const hazard of state.hazards) {
    const pulse = 0.2 + 0.1 * Math.sin(time / 80)
    const urgency = (3 - hazard.fuse) * 0.08
    for (const tile of hazard.tiles) {
      traceTile(ctx, layout, tile.x, tile.y)
      ctx.fillStyle = `rgba(176, 255, 78, ${pulse + urgency})`
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = 'rgba(236, 255, 170, 0.9)'
      ctx.stroke()
    }
  }
}

function drawMotes(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState, time: number): void {
  for (let i = 0; i < 16; i++) {
    const ang = time / 1300 + i * 0.67
    const rad = 1.3 + (i % 5) * 0.72
    const x = state.boss.x + Math.cos(ang) * rad
    const y = state.boss.y + Math.sin(ang * 0.8 + i) * rad
    const p = tileToScreen(layout, x, y)
    ctx.fillStyle = `rgba(186, 255, 246, ${0.2 + (i % 3) * 0.12})`
    ctx.fillRect(p.x, p.y, 2, 2)
  }
}

function drawActors(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState, alpha: number): void {
  const pos = playerTile(state, alpha)
  const swinging = state.player.swingTick === state.tick
  let px = pos.x
  let py = pos.y
  if (swinging) {
    const lunge = Math.sin(Math.min(1, alpha) * Math.PI) * 0.16
    px += Math.sign(state.boss.x - pos.x || 0) * lunge
    py += Math.sign(state.boss.y - pos.y || 0) * lunge
  }
  if (state.hurtTick === state.tick) px += Math.sin(alpha * 36) * 0.06

  const u = layout.hy / 13
  const dx = state.player.x - state.player.fromX
  const face = dx === 0 ? (state.boss.x >= px ? 1 : -1) : dx > 0 ? 1 : -1
  const feet = tileToScreen(layout, px, py)
  const bossFeet = tileToScreen(layout, state.boss.x, state.boss.y)

  const sprites: { depth: number; paint: () => void }[] = []
  for (const pillar of PILLARS) {
    sprites.push({
      depth: tileDepth(pillar.x, pillar.y, layout.mapSize),
      paint: () => drawPillar(ctx, layout, pillar.x, pillar.y),
    })
  }
  sprites.push({
    depth: tileDepth(px, py, layout.mapSize) + 0.05,
    paint: () => drawGaren(ctx, feet.x, feet.y, u, face, swinging ? alpha : 0, state.phase === 'lost'),
  })
  sprites.push({
    depth: tileDepth(state.boss.x, state.boss.y, layout.mapSize),
    paint: () => drawBoss(ctx, bossFeet.x, bossFeet.y, u, state.phase === 'won'),
  })
  sprites.sort((a, b) => a.depth - b.depth)
  for (const sprite of sprites) sprite.paint()
}

function drawImpacts(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState, alpha: number): void {
  for (const impact of state.impacts) {
    if (impact.tick !== state.tick) continue
    ctx.fillStyle = `rgba(226, 255, 210, ${0.42 * (1 - alpha)})`
    for (const tile of impact.tiles) {
      traceTile(ctx, layout, tile.x, tile.y)
      ctx.fill()
    }
  }
}

function drawBarsAndSplats(ctx: CanvasRenderingContext2D, layout: ViewLayout, state: GameState, alpha: number): void {
  const pos = playerTile(state, alpha)
  const playerScreen = tileToScreen(layout, pos.x, pos.y)
  const bossScreen = tileToScreen(layout, state.boss.x, state.boss.y)
  const barW = Math.max(28, layout.hx * 1.15)
  const barH = Math.max(4, 5 * layout.scale)
  drawBar(
    ctx,
    playerScreen.x - barW / 2,
    playerScreen.y - layout.hy * 3.1,
    barW,
    barH,
    state.player.hp / state.player.maxHp,
  )
  drawBar(
    ctx,
    bossScreen.x - barW / 2,
    bossScreen.y - layout.hy * 4.35,
    barW,
    barH,
    state.boss.hp / state.boss.maxHp,
  )

  state.hitsplats.forEach((splat, index) => {
    const age = state.tick - splat.tick + alpha
    const anchor = splat.target === 'boss' ? bossScreen : playerScreen
    const rise = age * (10 + 6 * layout.scale)
    const ox = ((splat.id % 5) - 2) * 8 + index
    const y = anchor.y - layout.hy * (splat.target === 'boss' ? 4.7 : 3.5) - rise
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.35) / 1.4)
    drawHitsplat(ctx, anchor.x + ox, y, splat.amount, splat.empowered, layout.scale)
    ctx.restore()
  })
}

function drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number): void {
  ctx.fillStyle = '#6e1212'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = '#1e9a34'
  ctx.fillRect(x, y, Math.max(0, Math.min(w, w * frac)), h)
  ctx.strokeStyle = '#0b0b0b'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

function drawHitsplat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  amount: number,
  empowered: boolean,
  scale: number,
): void {
  const radius = (amount === 0 ? 8.5 : 10.5) * Math.max(0.8, scale)
  ctx.beginPath()
  const spikes = 8
  for (let i = 0; i < spikes; i++) {
    const ang = (i / spikes) * Math.PI * 2 - Math.PI / 2
    const rad = radius * (i % 2 === 0 ? 1 : 0.66)
    const px = x + Math.cos(ang) * rad
    const py = y + Math.sin(ang) * rad * 0.8
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = amount === 0 ? '#1e40c8' : '#c42525'
  ctx.fill()
  ctx.lineWidth = empowered ? 2 : 1
  ctx.strokeStyle = empowered ? '#f0d56a' : '#160a08'
  ctx.stroke()
  ctx.font = `bold ${Math.max(11, Math.round(13 * Math.max(0.85, scale)))}px Georgia, "Palatino Linotype", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#140806'
  const label = String(amount)
  ctx.strokeText(label, x, y + 0.5)
  ctx.fillStyle = '#fff6e8'
  ctx.fillText(label, x, y + 0.5)
}

function drawMarker(ctx: CanvasRenderingContext2D, layout: ViewLayout, x: number, y: number): void {
  const c = tileToScreen(layout, x, y)
  const s = Math.min(layout.hx, layout.hy * 1.4) * 0.42
  const draw = (): void => {
    ctx.beginPath()
    ctx.moveTo(c.x - s, c.y - s * 0.72)
    ctx.lineTo(c.x + s, c.y + s * 0.72)
    ctx.moveTo(c.x + s, c.y - s * 0.72)
    ctx.lineTo(c.x - s, c.y + s * 0.72)
  }
  ctx.lineCap = 'square'
  draw()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#1a1408'
  ctx.stroke()
  draw()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#f2d21a'
  ctx.stroke()
}

function drawShot(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  from: Tile,
  to: Tile,
  alpha: number,
): void {
  const a = tileToScreen(layout, from.x, from.y)
  const b = tileToScreen(layout, to.x, to.y)
  const x = a.x + (b.x - a.x) * alpha
  const y = a.y + (b.y - a.y) * alpha - layout.hy * 1.5
  ctx.fillStyle = 'rgba(170, 255, 244, 0.35)'
  ctx.beginPath()
  ctx.arc(x, y, 6 * layout.scale + 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f4fffd'
  ctx.beginPath()
  ctx.arc(x, y, 2.4 * layout.scale + 1.2, 0, Math.PI * 2)
  ctx.fill()
}

function drawPillar(ctx: CanvasRenderingContext2D, layout: ViewLayout, x: number, y: number): void {
  const c = tileToScreen(layout, x, y)
  const { hx, hy } = layout
  const top = c.y - hy * 2.55
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)'
  ctx.beginPath()
  ctx.ellipse(c.x, c.y + 2, hx * 0.3, hy * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(c.x - hx * 0.24, c.y)
  ctx.lineTo(c.x - hx * 0.24, top)
  ctx.lineTo(c.x + hx * 0.24, top)
  ctx.lineTo(c.x + hx * 0.24, c.y)
  ctx.closePath()
  ctx.fillStyle = '#6e675c'
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(c.x, c.y + hy * 0.1)
  ctx.lineTo(c.x + hx * 0.24, c.y)
  ctx.lineTo(c.x + hx * 0.24, top)
  ctx.lineTo(c.x, top + hy * 0.1)
  ctx.closePath()
  ctx.fillStyle = '#3c3832'
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(c.x, top - hy * 0.4)
  ctx.lineTo(c.x + hx * 0.32, top)
  ctx.lineTo(c.x, top + hy * 0.3)
  ctx.lineTo(c.x - hx * 0.32, top)
  ctx.closePath()
  ctx.fillStyle = '#8b8478'
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = '#211c18'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(c.x - hx * 0.06, top + hy * 0.45)
  ctx.lineTo(c.x + hx * 0.04, c.y - hy * 0.15)
  ctx.strokeStyle = '#2a261f'
  ctx.stroke()
}

function drawGaren(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  face: number,
  swing: number,
  downed: boolean,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
  ctx.beginPath()
  ctx.ellipse(0, 2, 8 * u, 3.4 * u, 0, 0, Math.PI * 2)
  ctx.fill()
  if (downed) {
    ctx.globalAlpha = 0.8
    ctx.rotate(-0.7)
    ctx.translate(0, 4 * u)
  }
  ctx.scale(face, 1)

  ctx.fillStyle = '#1e3f78'
  ctx.beginPath()
  ctx.moveTo(-3 * u, -8 * u)
  ctx.lineTo(-10 * u, -16 * u)
  ctx.lineTo(-7 * u, -25 * u)
  ctx.lineTo(0, -20 * u)
  ctx.lineTo(6 * u, -25 * u)
  ctx.lineTo(3 * u, -8 * u)
  ctx.fill()

  ctx.fillStyle = '#8e959e'
  ctx.fillRect(-5 * u, -10 * u, 4 * u, 10 * u)
  ctx.fillRect(1 * u, -10 * u, 4 * u, 10 * u)
  ctx.fillStyle = '#6a5428'
  ctx.fillRect(-5.5 * u, -3 * u, 5 * u, 3 * u)
  ctx.fillRect(0.5 * u, -3 * u, 5 * u, 3 * u)

  ctx.fillStyle = '#d0d7df'
  ctx.fillRect(-6 * u, -22 * u, 12 * u, 13 * u)
  ctx.fillStyle = '#9aa3ad'
  ctx.fillRect(-6 * u, -22 * u, 3 * u, 13 * u)
  ctx.fillStyle = '#c6a15a'
  ctx.fillRect(-6 * u, -12.2 * u, 12 * u, 2.4 * u)
  ctx.fillRect(-8 * u, -22 * u, 4 * u, 3.5 * u)
  ctx.fillRect(4 * u, -22 * u, 4 * u, 3.5 * u)

  ctx.fillStyle = '#e2e8ee'
  ctx.beginPath()
  ctx.arc(0, -26.5 * u, 4.8 * u, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#243140'
  ctx.fillRect(-3.4 * u, -27.6 * u, 6.8 * u, 2 * u)
  ctx.fillStyle = '#e7c98a'
  ctx.fillRect(-1 * u, -31 * u, 2 * u, 3 * u)

  ctx.save()
  ctx.translate(5 * u, -16 * u)
  ctx.rotate(swing > 0 ? -1.15 + swing * 1.9 : -0.5)
  ctx.fillStyle = '#f5f8fb'
  ctx.fillRect(-1.15 * u, -16 * u, 2.3 * u, 16 * u)
  ctx.fillStyle = '#c6a15a'
  ctx.fillRect(-3.3 * u, -2 * u, 6.6 * u, 2.3 * u)
  ctx.fillStyle = '#6d5830'
  ctx.fillRect(-1 * u, 0, 2 * u, 4 * u)
  ctx.restore()

  ctx.restore()
}

function drawBoss(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, faded: boolean): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = faded ? 0.3 : 0.94
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
  ctx.beginPath()
  ctx.ellipse(0, 3, 12 * u, 4.2 * u, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = 'rgba(90, 230, 222, 0.28)'
  ctx.beginPath()
  ctx.moveTo(0, -42 * u)
  ctx.lineTo(14 * u, -18 * u)
  ctx.lineTo(9 * u, 1 * u)
  ctx.lineTo(0, 5 * u)
  ctx.lineTo(-9 * u, 1 * u)
  ctx.lineTo(-14 * u, -18 * u)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = 'rgba(198, 255, 250, 0.86)'
  ctx.beginPath()
  ctx.moveTo(0, -38 * u)
  ctx.lineTo(8 * u, -24 * u)
  ctx.lineTo(5 * u, -6 * u)
  ctx.lineTo(2 * u, 1 * u)
  ctx.lineTo(-2 * u, 1 * u)
  ctx.lineTo(-5 * u, -6 * u)
  ctx.lineTo(-8 * u, -24 * u)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = '#f3fffe'
  ctx.lineWidth = Math.max(1.25, 1.7 * u)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-7 * u, -16 * u)
  ctx.lineTo(-18 * u, -11 * u)
  ctx.moveTo(-7 * u, -14 * u)
  ctx.lineTo(-19 * u, -16 * u)
  ctx.moveTo(-6 * u, -12 * u)
  ctx.lineTo(-16 * u, -7 * u)
  ctx.moveTo(7 * u, -16 * u)
  ctx.lineTo(18 * u, -11 * u)
  ctx.moveTo(7 * u, -14 * u)
  ctx.lineTo(19 * u, -16 * u)
  ctx.moveTo(6 * u, -12 * u)
  ctx.lineTo(16 * u, -7 * u)
  ctx.stroke()

  ctx.fillStyle = '#fbffff'
  ctx.fillRect(-4.2 * u, -29 * u, 2.3 * u, 3 * u)
  ctx.fillRect(1.9 * u, -29 * u, 2.3 * u, 3 * u)
  ctx.restore()
}

function strokeWorldCircle(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  width: number,
): void {
  traceWorldCircle(ctx, layout, cx, cy, radius)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function fillWorldCircle(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  traceWorldCircle(ctx, layout, cx, cy, radius)
  ctx.fillStyle = color
  ctx.fill()
}

function traceWorldCircle(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  cx: number,
  cy: number,
  radius: number,
): void {
  const steps = 64
  ctx.beginPath()
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const p = tileToScreen(layout, cx + Math.cos(t) * radius, cy + Math.sin(t) * radius)
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
}

function traceTile(ctx: CanvasRenderingContext2D, layout: ViewLayout, x: number, y: number): void {
  const c = tileToScreen(layout, x, y)
  const { hx, hy } = layout
  ctx.beginPath()
  ctx.moveTo(c.x, c.y - hy)
  ctx.lineTo(c.x + hx, c.y)
  ctx.lineTo(c.x, c.y + hy)
  ctx.lineTo(c.x - hx, c.y)
  ctx.closePath()
}

function strokeTile(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  x: number,
  y: number,
  color: string,
  width: number,
): void {
  traceTile(ctx, layout, x, y)
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

function playerTile(state: GameState, alpha: number): { x: number; y: number } {
  const player = state.player
  const pts = [{ x: player.fromX, y: player.fromY }, ...player.via, { x: player.x, y: player.y }]
  if (player.via.length === 0 && player.fromX === player.x && player.fromY === player.y) {
    return { x: player.x, y: player.y }
  }
  const segments = Math.max(1, pts.length - 1)
  const scaled = Math.min(0.9999, Math.max(0, alpha)) * segments
  const index = Math.min(segments - 1, Math.floor(scaled))
  const t = scaled - index
  const a = pts[index]
  const b = pts[index + 1]
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

function hash(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) | 0
  n = (n ^ (n >>> 13)) | 0
  return n >>> 0
}

function clamp8(value: number): number {
  return Math.max(0, Math.min(255, value))
}
