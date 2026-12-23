// Two searches for a way past the moving wall of `test-closing-time` without the warp.
//
// `searchToTheEnd` follows every place Pip could be, at every phase of the wall, until nothing new turns
// up. Only his left edge matters: the wall stands from floor to ceiling, so no height takes him past it. It
// grants him far more than the game does: any speed up to 7 px/f either way from one frame to the next (the
// sprint's 3 and a ceiling corner's 4), standing still in mid-air, and arriving from the near side at any
// phase. A ghost changes none of this: it is a step under his feet and never moves him sideways. The wall
// pushes him as the sim does, and if rock stops the push he is inside it and it stops being solid.
//
// `searchWithGhost` plays the real sim, frame by frame, over inputs, and is capped.
//
// Both stand on three facts about the room, each held by its own test: room past the wall's left end, a
// tunnel no taller than the wall, a flat floor.
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { createWalls, movingWallX, MOVING_WALL_PERIOD_F, type MovingWall } from '../../game/walls.ts'
import { EPS, PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'

/** The most Pip moves himself in a frame: the sprint speed and the ceiling corner nudge. */
const MOST_PX_F = 7
/** The frames each choice of the ghost search is held. */
const CHOICE_F = 6
/** Below this an overlap or a difference is rounding. */
const HAIR = 1e-6

export interface WallSite {
  readonly wall: MovingWall
  /** The track's row, and the rows of air from the ceiling down to it. */
  readonly row: number
  readonly airRows: number
  /** The nearest rock left and right of the track, as the x Pip's box cannot cross. */
  readonly leftRock: number
  readonly rightRock: number
}

/** What the room's own tiles say about its wall. */
export function wallSite(rows: readonly string[]): WallSite {
  const [wall] = createWalls(parseLevel(rows))
  const row = (wall.y + wall.h) / TILE - 1
  const first = wall.minX / TILE
  const last = wall.maxX / TILE
  let ceiling = row
  while (ceiling > 0 && rows[ceiling - 1][first] !== '#') ceiling--
  const blocked = (col: number): boolean => rows.slice(ceiling, row + 1).some((r) => r[col] === '#')
  let left = first - 1
  while (left >= 0 && !blocked(left)) left--
  let right = last + 1
  while (right < rows[0].length && !blocked(right)) right++
  return { wall, row, airRows: row - ceiling + 1, leftRock: (left + 1) * TILE, rightRock: right * TILE }
}

type Span = readonly [number, number]

function merge(spans: Span[]): Span[] {
  const out: [number, number][] = []
  for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) {
    const prev = out.at(-1)
    if (prev !== undefined && a <= prev[1] + HAIR) prev[1] = Math.max(prev[1], b)
    else out.push([a, b])
  }
  return out
}

export interface EndSearch {
  /** Pip got inside the wall, or wholly past it. */
  readonly inside: boolean
  readonly past: boolean
  /** The places reachable at each phase had stopped growing: the search is finished. */
  readonly finished: boolean
}

export function searchToTheEnd(rows: readonly string[]): EndSearch {
  const site = wallSite(rows)
  const { wall } = site
  const least = site.leftRock
  const most = site.rightRock - PLAYER_W
  const clamp = (x: number): number => Math.max(least, Math.min(most, x))
  let spans: Span[] = [[least, movingWallX(wall, 0) - PLAYER_W]]
  const seen: string[] = []
  let inside = false
  let past = false
  for (let t = 1; t <= 4 * MOVING_WALL_PERIOD_F; t++) {
    const x = movingWallX(wall, t)
    const dx = x - movingWallX(wall, t - 1)
    // Pip's left edge overlaps the wall strictly between these two.
    const lo = x - PLAYER_W
    const hi = x + wall.w
    const pushed: Span[] = []
    for (const [a, b] of spans) {
      if (a <= lo) pushed.push([a, Math.min(b, lo)])
      if (b >= hi) pushed.push([Math.max(a, hi), b])
      if (b > lo + EPS && a < hi - EPS) pushed.push([clamp(Math.max(a, lo) + dx), clamp(Math.min(b, hi) + dx)])
    }
    const moved: Span[] = []
    for (const [a, b] of pushed) {
      if (a <= lo + HAIR) moved.push([clamp(a - MOST_PX_F), Math.min(lo, b + MOST_PX_F)])
      if (b >= hi - HAIR) moved.push([Math.max(hi, a - MOST_PX_F), clamp(b + MOST_PX_F)])
      if (b > lo + HAIR && a < hi - HAIR) {
        inside = true
        moved.push([clamp(a - MOST_PX_F), clamp(b + MOST_PX_F)])
      }
    }
    moved.push([least, lo])
    spans = merge(moved.filter(([a, b]) => b >= a))
    if (spans.some(([, b]) => b >= hi - HAIR)) past = true
    seen[t] = spans.map(([a, b]) => `${a.toFixed(4)}:${b.toFixed(4)}`).join(' ')
  }
  let finished = true
  for (let t = 3 * MOVING_WALL_PERIOD_F + 1; t <= 4 * MOVING_WALL_PERIOD_F; t++) finished &&= seen[t] === seen[t - MOVING_WALL_PERIOD_F]
  return { inside, past, finished }
}

export interface GhostSearch {
  readonly inside: boolean
  readonly past: boolean
  /** States expanded. The search is capped by its width and its length, and proves nothing beyond them. */
  readonly states: number
}

/**
 * The real sim from `start` (Pip's left edge and feet), forward in time for `choices` choices
 * of six frames (a cycle of the wall is 50): left, right or neither, jump and a ghost, sprinting, with the warp off. Each
 * step keeps every distinct place and speed without a ghost (8 px across, 16 px up and 1 px/f apart) and `width` states with one,
 * spread over them.
 */
export function searchWithGhost(
  rows: readonly string[],
  start: { x: number; feet: number },
  height: number,
  width: number,
  choices: number,
): GhostSearch {
  const sim = createSim(parseLevel(rows), NO_ASSISTS, { warp: false, oneEcho: true })
  const wall = sim.walls[0]
  Object.assign(sim.player, { x: start.x, y: start.feet - height, h: height, grounded: true, meter: 112 })
  const save = (jumpDown: boolean) => ({ p: { ...sim.player }, e: sim.field.echoes.map((e) => ({ ...e })), air: sim.field.airCharges, f: sim.frames, w: wall.x, jumpDown })
  type Node = ReturnType<typeof save>
  const load = (n: Node): void => {
    Object.assign(sim.player, n.p)
    sim.field.echoes.length = 0
    for (const e of n.e) sim.field.echoes.push({ ...e })
    sim.field.airCharges = n.air
    sim.frames = n.f
    wall.x = n.w
    wall.prevX = n.w
    wall.box.x = n.w
  }
  let layer: Node[] = [save(false)]
  let states = 0
  let inside = false
  for (let step = 0; step < choices; step++) {
    const free = new Map<string, Node>()
    const ghosted = new Map<string, Node>()
    for (const node of layer) {
      states++
      for (const dir of [-1, 0, 1]) {
        for (const jump of [false, true]) {
          for (const echo of [false, true]) {
              if (echo && (node.e.length > 0 || node.air <= 0 || node.p.grounded)) continue
              load(node)
              let jumpDown = node.jumpDown
              for (let f = 0; f < CHOICE_F; f++) {
                stepSim(sim, { left: dir < 0, right: dir > 0, jump, jumpPressed: jump && !jumpDown, sprint: true, echoPressed: echo && f === 0 })
                jumpDown = jump
                const p = sim.player
                // Only the track has floor right of the pocket, so any height counts.
                if (p.x + PLAYER_W > wall.x + HAIR && p.x < wall.x + wall.w - HAIR && p.y < wall.y + wall.h) inside = true
                if (p.x >= wall.x + wall.w - HAIR) return { inside, past: true, states }
              }
              const p = sim.player
              const e = sim.field.echoes[0]
              // Off the ledge, left of the pocket or below it: left of the wall, and no new way to it.
              if (p.x < start.x - 2 * TILE || p.y > start.feet + TILE) continue
              // Speed belongs to the place: without it a Pip who has only just set off is dropped as already there.
              const place = `${p.x >> 3},${p.y >> 4},${Math.round(p.vx)},${p.grounded ? 1 : 0}`
              if (e === undefined) {
                if (!free.has(place)) free.set(place, save(jump))
              } else {
                const key = `${place},${e.x >> 4},${e.y >> 4}`
                if (!ghosted.has(key)) ghosted.set(key, save(jump))
              }
          }
        }
      }
    }
    const all = [...ghosted.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
    const every = Math.max(1, all.length / width)
    layer = [...free.values()]
    // Start the spread somewhere else each step, so that no ghost is passed over every time.
    for (let i = (step % 7) * (every / 7); Math.floor(i) < all.length; i += every) layer.push(all[Math.floor(i)][1])
  }
  return { inside, past: false, states }
}
