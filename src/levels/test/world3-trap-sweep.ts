// What the World 3 trap sweeps share (3-1, 3-2, 3-3): the places Pip can stand, which of them he can
// reach, and the three ways out of a place that make it not a trap — the scripted player finishes, random
// keys finish, or he can die and comes back at a flag from which the scripted player finishes.
//
// A search that finds nothing proves nothing: the random keys are a sample, the probes are five fixed
// hands. A place for which none of them finds a way out is reported, and looked at by hand.
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'

/** A place Pip stands: his left edge and his feet, in pixels, and the tile column and row he stands in. */
export interface Spot {
  readonly x: number
  readonly feet: number
  readonly col: number
  readonly row: number
}

/**
 * Every place a Pip `h` px tall can stand on: feet on rock or a one-way slab, `px` apart, his box clear
 * of rock above. The 16 px grid is the one 3-4's sweep uses (`cathedral.slow.test.ts`).
 */
export function standingSpots(rows: readonly string[], h: number, px = TILE): Spot[] {
  const out: Spot[] = []
  const at = (r: number, c: number): string => rows[r]?.[c] ?? '#'
  const cols = rows[0].length
  for (let x = 0; x <= cols * TILE - PLAYER_W; x += px) {
    const boxCols = [Math.floor(x / TILE), Math.floor((x + PLAYER_W - 0.01) / TILE)]
    for (let r = 1; r < rows.length; r++) {
      if (!boxCols.some((c) => at(r, c) === '#' || at(r, c) === '=')) continue
      const top = Math.floor((r * TILE - h) / TILE)
      let free = true
      for (let row = top; row < r; row++) free &&= !boxCols.some((c) => at(row, c) === '#')
      if (free) out.push({ x, feet: r * TILE, col: boxCols[0], row: r })
    }
  }
  return out
}

/**
 * The open cells reachable on foot from the spawn, as `"col,row"` keys: a rock pocket nobody can enter
 * is not a place a player can stand. Every character but rock is open (one-way slabs, doors, the moving
 * wall's track, enemy cells, signs, coins), and the walk is four-neighbour. A pocket sealed by rock is a
 * separate component, which is how the sealed bat cave of 3-2 is left out.
 */
export function reachableCells(rows: readonly string[]): Set<string> {
  const seen = new Set<string>()
  const open = (c: number, r: number): boolean => r >= 0 && r < rows.length && c >= 0 && c < rows[0].length && rows[r][c] !== '#'
  let start: [number, number] | null = null
  for (let r = 0; r < rows.length && start === null; r++) {
    const c = rows[r].indexOf('S')
    if (c >= 0) start = [c, r]
  }
  if (start === null) throw new Error('level has no spawn')
  const queue: [number, number][] = [start]
  seen.add(`${start[0]},${start[1]}`)
  for (const [c, r] of queue) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = c + dc
      const nr = r + dr
      if (!open(nc, nr) || seen.has(`${nc},${nr}`)) continue
      seen.add(`${nc},${nr}`)
      queue.push([nc, nr])
    }
  }
  return seen
}

/** The standing places whose whole body is in the spawn's reachable component. */
export function reachableSpots(rows: readonly string[], h: number, reach = reachableCells(rows)): Spot[] {
  return standingSpots(rows, h).filter((s) => {
    for (let c = Math.floor(s.x / TILE); c <= Math.floor((s.x + PLAYER_W - 0.01) / TILE); c++) {
      for (let r = Math.floor((s.feet - h) / TILE); r <= Math.floor((s.feet - 0.01) / TILE); r++) {
        if (!reach.has(`${c},${r}`)) return false
      }
    }
    return true
  })
}

/** Where a death can put him back, in tiles: every flag, and the spawn before the first flag. */
export function respawnPoints(rows: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === 'C' || rows[r][c] === 'f' || rows[r][c] === 'S') out.add(`${c},${r}`)
    }
  }
  return out
}

/** A scripted player that takes over from wherever Pip is. */
export interface ScriptedPlayer {
  input(sim: SimState): SimInput
}

export interface EscapeOptions {
  /** A fresh start for the place and its state, or null when the game never leaves him alive there. */
  readonly start: () => SimState | null
  /** A fresh scripted player: it starts where Pip is and reads only the sim. */
  readonly makePlayer: (sim: SimState) => ScriptedPlayer
  /** Frames one scripted run may take to reach the goal. */
  readonly scriptedLimitF?: number
  /** Random-key tries before the death probes. */
  readonly tries?: number
  /** Seed of the random keys. */
  readonly seed?: number
}

export interface Escape {
  /** True when the start is not a state the game leaves him alive in (inside a wall, enemy, door or light). */
  readonly skipped: boolean
  /**
   * How a way out was found, or null for a place where none was: 'scripted' (the scripted player
   * finishes without dying), 'died then scripted' (a death and the scripted player from the respawn),
   * 'random' (random keys, then the scripted player if they did not reach the goal themselves) and
   * 'probe' (a fixed hand — still, left, right, and each with jumps — that finishes or dies and is
   * followed by the scripted player).
   */
  readonly via: 'scripted' | 'died then scripted' | 'random' | 'probe' | null
  /** Every respawn point a death in this attempt came back to, in tiles, as "col,row". */
  readonly respawns: readonly string[]
}

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/**
 * Run the scripted player from the current state until the goal or the frame limit. A death is a way
 * out too: it waits for the respawned Pip to land, notes where he came back, and starts a fresh
 * scripted player from there.
 */
export function runScripted(
  sim: SimState,
  makePlayer: (sim: SimState) => ScriptedPlayer,
  limitF: number,
  respawns: string[],
): { finished: boolean; died: boolean } {
  let player = makePlayer(sim)
  let deaths = sim.deaths
  let died = false
  for (let f = 0; f < limitF && !sim.goalReached; f++) {
    stepSim(sim, player.input(sim))
    if (sim.deaths !== deaths) {
      deaths = sim.deaths
      died = true
      respawns.push(`${sim.respawn.x / TILE},${sim.respawn.y / TILE}`)
      for (let w = 0; w < 12 && !sim.player.grounded && !sim.goalReached; w++) stepSim(sim, STILL)
      player = makePlayer(sim)
    }
  }
  return { finished: sim.goalReached, died }
}

/** One random key held for a while: the alphabet 3-4's sweep uses. */
const RANDOM_KEYS = ['l', 'r', 'lj', 'rj', 'c', 'j', '', 'rc', 'lc'] as const

/** A small deterministic generator, the one 3-4's sweep uses (seed 3). */
function lcg(seed: number): () => number {
  let s = seed
  return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
}

/** One try of random keys: 12 segments of 5 to 44 frames, each one key of the alphabet. */
function randomTrial(sim: SimState, random: () => number): void {
  let jumped = false
  let echoF = 0
  for (let i = 0; i < 12; i++) {
    const keys = RANDOM_KEYS[Math.floor(random() * RANDOM_KEYS.length)]
    const jump = keys.includes('j')
    for (let f = 5 + Math.floor(random() * 40); f > 0; f--) {
      echoF = keys.includes('c') ? echoF + 1 : 0
      stepSim(sim, {
        left: keys.includes('l'),
        right: keys.includes('r'),
        jump,
        jumpPressed: jump && !jumped,
        sprint: false,
        echoPressed: echoF === 1,
        echoHeldF: echoF,
      })
      jumped = jump
    }
  }
}

/** The fixed hands tried when random keys find nothing: still, left, right, and each with jumps. */
const PROBES: readonly { readonly name: string; readonly input: (f: number, jumped: boolean) => SimInput }[] = [
  { name: 'still', input: () => STILL },
  { name: 'left', input: () => ({ ...STILL, left: true }) },
  { name: 'right', input: () => ({ ...STILL, right: true }) },
  { name: 'left and jump', input: (f, jumped) => ({ ...STILL, left: true, jump: f % 60 < 30, jumpPressed: f % 60 === 0 && !jumped }) },
  { name: 'right and jump', input: (f, jumped) => ({ ...STILL, right: true, jump: f % 60 < 30, jumpPressed: f % 60 === 0 && !jumped }) },
]

/** The frame limit of a probe: ten seconds is far longer than any of these takes to land or die. */
const PROBE_F = 600

/**
 * From one place and state, find a way out: the scripted player, then random keys, then the fixed
 * hands. A death anywhere is followed by the scripted player from the respawn, which is the third way
 * out: he can die and comes back at a flag from which the scripted player finishes.
 */
export function findEscape(opts: EscapeOptions): Escape {
  const limitF = opts.scriptedLimitF ?? 4000
  const tries = opts.tries ?? 40
  const respawns: string[] = []

  // 1. The scripted player.
  const first = opts.start()
  if (first === null) return { skipped: true, via: null, respawns }
  const run = runScripted(first, opts.makePlayer, limitF, respawns)
  if (run.finished) return { skipped: false, via: run.died ? 'died then scripted' : 'scripted', respawns }

  // 2. Random keys, then the scripted player from wherever they leave him (a death included).
  const random = lcg(opts.seed ?? 3)
  for (let t = 0; t < tries; t++) {
    const sim = opts.start()
    if (sim === null) break
    const deathsBefore = sim.deaths
    randomTrial(sim, random)
    if (sim.goalReached) return { skipped: false, via: 'random', respawns }
    if (sim.deaths !== deathsBefore) {
      respawns.push(`${sim.respawn.x / TILE},${sim.respawn.y / TILE}`)
      for (let w = 0; w < 12 && !sim.player.grounded && !sim.goalReached; w++) stepSim(sim, STILL)
    }
    if (runScripted(sim, opts.makePlayer, limitF, respawns).finished) return { skipped: false, via: 'random', respawns }
  }

  // 3. The fixed hands.
  for (const probe of PROBES) {
    const sim = opts.start()
    if (sim === null) break
    let jumped = false
    let death: string | null = null
    for (let f = 0; f < PROBE_F && !sim.goalReached && death === null; f++) {
      const before = sim.deaths
      const input = probe.input(f, jumped)
      stepSim(sim, input)
      jumped = input.jump === true
      if (sim.deaths !== before) death = `${sim.respawn.x / TILE},${sim.respawn.y / TILE}`
    }
    if (sim.goalReached) return { skipped: false, via: 'probe', respawns }
    if (death !== null) {
      respawns.push(death)
      for (let w = 0; w < 12 && !sim.player.grounded && !sim.goalReached; w++) stepSim(sim, STILL)
      if (runScripted(sim, opts.makePlayer, limitF, respawns).finished) return { skipped: false, via: 'probe', respawns }
    }
  }
  return { skipped: false, via: null, respawns }
}

