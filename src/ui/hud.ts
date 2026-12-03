import { BOSS_NAME, Q_COOLDOWN, TICK_MS } from '../game/balance'
import type { GameState } from '../game/types'

export interface HudHandlers {
  onRun: () => void
  onAbility: (key: 'Q' | 'W' | 'E' | 'R') => void
  onRestart: () => void
}

export interface HudShell {
  root: HTMLElement
  stage: HTMLElement
  canvas: HTMLCanvasElement
  update: (state: GameState) => void
  destroy: () => void
}

export function createHud(container: HTMLElement, handlers: HudHandlers): HudShell {
  const root = document.createElement('div')
  root.className = 'rift'
  root.innerHTML = `
    <div class="stage">
      <canvas aria-label="Boss room arena"></canvas>
      <div class="bossbar" role="meter" aria-valuemin="0" aria-valuemax="450">
        <div class="bossbar-fill"></div>
        <div class="bossbar-text"></div>
      </div>
      <div class="orbs">
        <div class="orb-wrap">
          <button type="button" class="orb run" aria-pressed="false">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path fill="currentColor" d="M12 3h7v12h8v8H8v-7h4V3z"/>
            </svg>
          </button>
          <span class="orb-caption">Walk</span>
        </div>
        <div class="orb-wrap">
          <div class="orb hp" role="img" aria-label="Hitpoints 99"><span class="hp-num">99</span></div>
          <span class="orb-caption">Life</span>
        </div>
      </div>
      <div class="endcard" hidden>
        <div class="endcard-panel">
          <h2></h2>
          <p></p>
          <button type="button" class="again">Fight again</button>
        </div>
      </div>
    </div>
    <aside class="panel">
      <div class="kicker">Rift Boss</div>
      <div class="portrait-frame">
        <img alt="Garen" width="74" height="74" />
      </div>
      <div class="champ">Garen</div>
      <div class="abilities"></div>
      <p class="hint">Click a tile to walk. Click Morvane to attack. Ctrl-click runs for that path, and the boot toggles run. Q is Decisive Strike.</p>
    </aside>
    <section class="chat" aria-label="Chat log">
      <div class="chat-lines" aria-live="polite"></div>
    </section>
    <footer class="legal">
      Rift Boss Room is a free fan project. It is not endorsed by Riot Games or Jagex.
      League of Legends and Garen are trademarks of Riot Games, Inc. Old School RuneScape is a trademark of Jagex Ltd.
      Room, boss, and interface are original. Garen's portrait is from Riot Data Dragon.
    </footer>
  `

  const stage = root.querySelector('.stage')
  const canvas = root.querySelector('canvas')
  const lines = root.querySelector('.chat-lines')
  const bossBar = root.querySelector('.bossbar')
  const bossFill = root.querySelector('.bossbar-fill')
  const bossText = root.querySelector('.bossbar-text')
  const runBtn = root.querySelector('.orb.run')
  const runCaption = root.querySelector('.orb-wrap .orb-caption')
  const hpOrb = root.querySelector('.orb.hp')
  const hpNum = root.querySelector('.hp-num')
  const end = root.querySelector('.endcard')
  const endTitle = root.querySelector('.endcard h2')
  const endBody = root.querySelector('.endcard p')
  const again = root.querySelector('.again')
  const abilities = root.querySelector('.abilities')
  const portrait = root.querySelector('.portrait-frame img')

  if (
    !(stage instanceof HTMLElement) ||
    !(canvas instanceof HTMLCanvasElement) ||
    !(lines instanceof HTMLElement) ||
    !(bossBar instanceof HTMLElement) ||
    !(bossFill instanceof HTMLElement) ||
    !(bossText instanceof HTMLElement) ||
    !(runBtn instanceof HTMLButtonElement) ||
    !(runCaption instanceof HTMLElement) ||
    !(hpOrb instanceof HTMLElement) ||
    !(hpNum instanceof HTMLElement) ||
    !(end instanceof HTMLElement) ||
    !(endTitle instanceof HTMLElement) ||
    !(endBody instanceof HTMLElement) ||
    !(again instanceof HTMLButtonElement) ||
    !(abilities instanceof HTMLElement) ||
    !(portrait instanceof HTMLImageElement)
  ) {
    throw new Error('Failed to build the boss room shell')
  }

  portrait.src = `${import.meta.env.BASE_URL}garen.png`

  const specs: { key: 'Q' | 'W' | 'E' | 'R'; name: string; locked: boolean; glyph: string }[] = [
    { key: 'Q', name: 'Decisive Strike', locked: false, glyph: swordIcon() },
    { key: 'W', name: 'Courage', locked: true, glyph: shieldIcon() },
    { key: 'E', name: 'Judgment', locked: true, glyph: spinIcon() },
    { key: 'R', name: 'Demacian Justice', locked: true, glyph: ultIcon() },
  ]

  const buttons = new Map<string, HTMLButtonElement>()
  for (const spec of specs) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = spec.locked ? 'ability locked' : 'ability'
    button.dataset.key = spec.key
    button.title = spec.locked ? `${spec.name} (sealed)` : spec.name
    button.innerHTML = `<span class="key">${spec.key}</span><span class="glyph">${spec.glyph}</span><span class="veil"></span><span class="cd-num"></span>`
    button.addEventListener('click', () => handlers.onAbility(spec.key))
    abilities.append(button)
    buttons.set(spec.key, button)
  }

  const qButton = buttons.get('Q')
  if (!qButton) throw new Error('Missing Decisive Strike')
  const qVeil = qButton.querySelector('.veil')
  const qCd = qButton.querySelector('.cd-num')
  if (!(qVeil instanceof HTMLElement) || !(qCd instanceof HTMLElement)) {
    throw new Error('Missing cooldown marks')
  }

  runBtn.addEventListener('click', () => handlers.onRun())
  again.addEventListener('click', () => handlers.onRestart())

  let logSig = ''

  container.replaceChildren(root)

  return {
    root,
    stage,
    canvas,
    destroy() {
      root.remove()
    },
    update(state: GameState) {
      const bossLabel = formatBoss(state.boss.hp, state.boss.maxHp)
      bossText.textContent = bossLabel
      bossBar.setAttribute('aria-label', bossLabel)
      bossBar.setAttribute('aria-valuenow', String(state.boss.hp))
      bossBar.setAttribute('aria-valuemax', String(state.boss.maxHp))
      const bossPct = state.boss.maxHp === 0 ? 0 : (state.boss.hp / state.boss.maxHp) * 100
      bossFill.style.width = `${bossPct}%`

      hpNum.textContent = String(state.player.hp)
      hpOrb.setAttribute('aria-label', `Hitpoints ${state.player.hp}`)
      hpOrb.classList.toggle('low', state.player.hp > 0 && state.player.hp <= 30)

      runBtn.classList.toggle('on', state.runToggled)
      runBtn.classList.toggle('once', state.runOnce && !state.runToggled)
      runBtn.setAttribute('aria-pressed', state.runToggled ? 'true' : 'false')
      runBtn.setAttribute('aria-label', state.runToggled ? 'Run is on' : 'Run is off. Click to toggle.')
      runCaption.textContent = state.runToggled || state.runOnce ? 'Run' : 'Walk'

      qButton.classList.toggle('armed', state.player.qArmed)
      qButton.classList.toggle('cooling', state.player.qCd > 0)
      const veilPct = (state.player.qCd / Q_COOLDOWN) * 100
      qVeil.style.height = `${state.player.qCd > 0 ? veilPct : 0}%`
      qCd.textContent = state.player.qCd > 0 ? ((state.player.qCd * TICK_MS) / 1000).toFixed(1) : ''

      if (state.phase === 'playing') {
        end.hidden = true
      } else {
        end.hidden = false
        end.classList.toggle('won', state.phase === 'won')
        end.classList.toggle('lost', state.phase === 'lost')
        endTitle.textContent = state.phase === 'won' ? 'Morvane is unmade' : 'The rift takes you'
        endBody.textContent =
          state.phase === 'won'
            ? 'The rings go dark. The rift holds its breath.'
            : 'Your echo stays in the circle.'
      }

      const sig = state.log.map((line) => line.id).join('.')
      if (sig !== logSig) {
        logSig = sig
        lines.replaceChildren(
          ...state.log.map((line) => {
            const row = document.createElement('div')
            row.className = `line line-${line.kind}`
            row.textContent = line.text
            return row
          }),
        )
        lines.scrollTop = lines.scrollHeight
      }

      root.dataset.tick = String(state.tick)
      root.dataset.px = String(state.player.x)
      root.dataset.py = String(state.player.y)
      root.dataset.bossHp = String(state.boss.hp)
      root.dataset.playerHp = String(state.player.hp)
      root.dataset.phase = state.phase
      root.dataset.running = state.runToggled ? '1' : '0'
      root.dataset.markerX = state.marker ? String(state.marker.x) : ''
      root.dataset.markerY = state.marker ? String(state.marker.y) : ''
    },
  }
}

function formatBoss(hp: number, max: number): string {
  const pct = max === 0 ? 0 : (hp / max) * 100
  return `${BOSS_NAME} ${hp}/${max} (${pct.toFixed(1)}%)`
}

function swordIcon(): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M20 2l4 4-8 12 3 3-6 7-4-2 5-6-3-3z"/></svg>`
}

function shieldIcon(): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3l10 4v8c0 7-4.5 11-10 14C10.5 26 6 22 6 15V7z"/></svg>`
}

function spinIcon(): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 4a12 12 0 1 0 10 6h-4a8 8 0 1 1-2-3l-4 3 8 2z"/></svg>`
}

function ultIcon(): string {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M14 2h4v8h6l-8 20-8-20h6z"/></svg>`
}
