# Rift Boss Room

A single-room boss fight in the mood of an Old School tile arena. You play Garen. The boss is **Morvane, the Riftshade**, an original spectral fight with one telegraphed floor attack. There is no backend.

This is a free fan project. It is not endorsed by Riot Games or Jagex. League of Legends and Garen are trademarks of Riot Games, Inc. Old School RuneScape is a trademark of Jagex Ltd. The room, tiles, boss, and interface are original canvas art. Garen's portrait is the official Data Dragon champion square (`16.23.1`).

## Run

```bash
npm install
npm test
npm run dev
```

The dev server uses the `/rift-boss-room/` base path, so open the URL Vite prints (it includes that prefix).

```bash
npm run build
npm run preview
```

`npm run build` typechecks and writes a static site to `dist/`. GitHub Pages can serve that folder at `https://dehzik1.github.io/rift-boss-room/`.

## Play

- Click a floor tile to walk there. Movement is 1 tile per tick.
- Click Morvane to path into melee and keep swinging.
- **Ctrl-click** (Cmd-click on a Mac) runs for that path only: 2 tiles per tick.
- The boot orb next to the hitpoints orb toggles run on or off. Run energy is not simulated.
- **Q** or the Q button casts Decisive Strike: your next basic attack hits harder, and you move at run speed for a few ticks. W, E, and R are sealed.
- Acid-green tiles are Morvane's mark. They glow for 3 ticks, then burst. Step off them. Standing in the burst corrupts you.
- The game ticks every **0.6s**. Attacks, steps, and the burst all land on that clock. The picture between ticks is only interpolation.
- After a win or a death, Fight again resets the room.

The container you mount needs a height. The demo page fills the window.

## Architecture

Game rules do not touch the DOM. Rendering and the stone UI sit on top.

| Module | Role |
| --- | --- |
| `src/mountRiftBossRoom.ts` | `mountRiftBossRoom(container)` wires the loop and returns a handle (`dispose`, `getState`, `tick`, `restart`, `clickTile`, `clickBoss`, `castQ`, `toggleRun`). |
| `src/game/sim.ts` | Tick resolution: movement, Garen's swing and Q, Morvane's bolt and telegraph, hitsplats, chat, win and lose. |
| `src/game/pathing.ts` | Framework-free OSRS BFS. |
| `src/game/map.ts` | 20×20 room, pillar tiles, spawns. |
| `src/render/` | Isometric projection and canvas drawing. |
| `src/ui/hud.ts` | Boss bar, orbs, ability bar, chat, end card. |

`src/index.ts` re-exports the mount function for a later drop-in to another Vite site.

### Pathing

Neighbor order matches the OSRS client and the [OSRS Wiki](https://oldschool.runescape.wiki/w/Pathfinding): west, east, south, north, then southwest, southeast, northwest, northeast. Equal-length routes therefore take a straight step before a diagonal. A diagonal is still used when it is the shorter route. A diagonal is illegal when either shoulder tile is blocked or off the map.

A click on a blocked or unreachable tile keeps the yellow marker on the **clicked** tile and walks to the closest reachable tile inside the 21×21 window centered on that click (goal ± 10). Closeness is squared Euclidean distance to the tile. Ties prefer the shorter BFS path, then the western-then-southern tile in scan order. Tiles 100 or more steps away are ignored. If that window contains nothing reachable, you do not move.

Clicking Morvane paths to the nearest walkable tile in melee range (Chebyshev 1), not onto the boss tile. The marker stays on the boss.

The arena is 20×20, inside the client's 128×128 search, and paths are short enough that the client's 25-checkpoint compression would not change the steps. The sim stores every tile and spends one or two of them per tick.

### Tick order

Each tick, if the fight is still going: cooldowns count down, Garen steps, Garen swings if he is in melee and on cadence, Morvane fires a magic bolt on cadence, marked tiles count down and burst, then a new mark can be laid. Rendering lerps Garen along the tiles he crossed during that tick.

## Tests

`npm test` covers the BFS order, corner cutting, the 21×21 fallback, melee targeting, walk versus run, Decisive Strike, boss damage, and the telegraph both when you stand in it and when you leave it.

## Not in this milestone

W, E, and R do nothing but say they are sealed. Morvane does not walk. There is no run energy, food, prayer, inventory, or sound. One champion, one room, one mechanic.
