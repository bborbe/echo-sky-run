// The room of 3-4, played and measured through the real fixed step. The long searches are in `cathedral.slow.test.ts`.
import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { GLOW_BAT_RANGE, MIRROR_SLIME_RANGE, RESPAWN_CLEAR_PX, STOMP_TOLERANCE, WINDUP_F, WINDUP_RANGE_PX, type Enemy } from '../../game/enemies.ts'
import { createSim, stepSim, warpReady, type SimState } from '../../game/sim.ts'
import { SWITCH_TIMED_DOOR_OPEN_F } from '../../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F, movingWallX } from '../../game/walls.ts'
import { ECHO_W } from '../../echo/echo.ts'
import { ACCEL, CORNER_CORRECTION_PX, METER_MAX, PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel, RELIC_COIN } from '../../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { CathedralPlayer, type CathedralOptions } from './cathedral-player.ts'
import { DOOR_FROM, DOOR_WAY, doorTries, randomDoorTries } from './cathedral-door.ts'
import { footBound } from './closing-time-bound.ts'
import { searchToTheEnd, wallSite } from './closing-time-wall.ts'
import { CATHEDRAL, LEVEL_META, LEVEL_ROWS } from './test-cathedral.level.ts'

const ID = 'test-cathedral'
const C = CATHEDRAL
const MAP = parseLevel(LEVEL_ROWS)
const STILL = { ...NO_INPUT, echoPressed: false }
const room = (): SimState => createSim(MAP, NO_ASSISTS, simRulesFor(ID))
const kind = (sim: SimState, k: Enemy['kind']): Enemy[] => sim.enemies.enemies.filter((e) => e.kind === k)

function play(options: CathedralOptions = {}, sim = room(), limitF = 60 * 60) {
  const player = new CathedralPlayer(options)
  for (let f = 0; f < limitF && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, player.input(sim))
  return { sim, player }
}

/** Pip standing at `x` on the floor of `row`, the flags left of him passed. */
function stand(x: number, row: number, h: number = SMALL_H, sim = room()): SimState {
  Object.assign(sim.player, { x, y: row * TILE - h, h, grounded: true })
  sim.power = h > SMALL_H ? 'super' : 'small'
  sim.nextCheckpointIndex = sim.checkpoints.filter((c) => c.x <= x).length % sim.checkpoints.length
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex]
  return sim
}

function clock(sim: SimState, frame: number): void {
  sim.frames = frame
  sim.walls[0].x = movingWallX(sim.walls[0], frame)
}

/** Hop on the spot and leave the ghost `tap` frames in; true when it hangs. */
function leave(sim: SimState, tap: number): boolean {
  for (let f = 0; f <= tap; f++) stepSim(sim, { ...STILL, jump: true, jumpPressed: f === 0, echoPressed: f === tap, echoHeldF: f === tap ? 1 : 0 })
  return sim.field.echoes.length === 1
}

describe('the room of 3-4 Shattered Cathedral', () => {
  it('loads from its link, unlisted, with the warp, one ghost at a time, the dark cave and its music', () => {
    expect(resolveLevel(ID)).toMatchObject({ kind: 'test', id: ID, rows: LEVEL_ROWS })
    expect(LEVEL_CATALOGUE.some((level) => level.id === ID)).toBe(false)
    expect(simRulesFor(ID)).toMatchObject({ warp: true, oneEcho: true })
    expect(LEVEL_META).toMatchObject({ name: 'SHATTERED CATHEDRAL', artKit: { name: 'prism-hollow' }, music: 'world-3' })
  })

  it('holds what its four steps need and nothing else', () => {
    const sim = room()
    expect(sim.relicCoins.coins).toHaveLength(3)
    expect(sim.checkpoints).toHaveLength(3)
    expect(kind(sim, 'glow-bat')).toHaveLength(3)
    expect(kind(sim, 'mirror-slime')).toHaveLength(1)
    expect(sim.walls).toHaveLength(1)
    expect(sim.timedDoors.map((d) => d.switched)).toEqual([true])
    expect(sim.props.props.map((p) => p.kind)).toEqual(['piston', 'piston'])
    expect(LEVEL_ROWS.join('')).not.toMatch(/[^.#=SFCcGMKsjpq]/)
  })

  it('names the three Relic Coins where the rows place them', () => {
    const fromRows = LEVEL_ROWS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === RELIC_COIN ? [`${c},${r}`] : [])))
    expect(C.coins.map((coin) => `${coin.col},${coin.row}`).sort()).toEqual(fromRows.sort())
  })

  it.each([18, 36, 60])('is cleared without a sprint or a death with %i frames to react', (reactF) => {
    const { sim, player } = play({ reactF })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(player.warps).toBe(2)
    expect(sim.power).toBe('super')
  })

  it('is cleared as Small Pip too, without the growth at the last flag', () => {
    const sim = room()
    Object.assign(sim, { superCheckpoint: null })
    play({}, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.power).toBe('small')
  })

  // `?level=test-cathedral&x=…&y=…`, the pixels a spawn address takes: at each step's flag.
  it.each([
    ['step 2', C.checkpoint2, C.corridorFloor, 256, 242],
    ['step 3', C.checkpoint3, C.floor2, 512, 386],
    ['step 4', C.checkpoint4, C.ledge, 992, 338],
  ])('can be finished from the start address of %s', (_, col, row, x, y) => {
    const sim = stand(col * TILE, row)
    expect({ x: sim.player.x, y: sim.player.y }).toEqual({ x, y })
    expect(play({}, sim).sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('makes Pip Super only at the last flag: at the two bats he could pay a hit and walk through', () => {
    expect(room().superCheckpoint?.x).toBe(C.checkpoint4 * TILE)
  })

  it('has no flag near a place where the slime has to stay', () => {
    for (const col of [C.checkpoint2, C.checkpoint3]) expect(Math.abs(col - C.pocket)).toBeGreaterThanOrEqual(5)
    // A respawn sends home what is close to it. The slime lies in the pocket, far under the first flag.
    const flag = { x: C.checkpoint2 * TILE + 6, y: C.corridorFloor * TILE - 7 }
    expect(Math.hypot(C.pocket * TILE + 8 - flag.x, C.floor2 * TILE - 8 - flag.y)).toBeGreaterThan(RESPAWN_CLEAR_PX)
  })
})

describe('step 1, the pistons', () => {
  it('cannot be climbed without them and without the warp: two sprint jumps and a ghost end below the way out', () => {
    // A sprint jump rises 85.2 px, one ghost hangs at a time, and the air charge comes back on rock alone.
    const base = (C.floor1 - C.piston1.row - 1) * TILE
    expect(base + 2 * 85.2).toBeLessThan((C.floor1 - C.corridorFloor) * TILE - 32)
  })

  // Known and left as it is: a warp keeps the coyote frames of the floor Pip left, so he can jump once more where he
  // arrives. With a full meter that is a third sprint jump, and enough. This records the way, it does not ask for it.
  it('can be climbed without them with the warp and a full meter: a jump on arrival, and a second ghost on top of it', () => {
    const sim = stand(196, C.floor1)
    sim.player.meter = METER_MAX
    let jumped = false
    let echoF = 0
    let rode = false
    const plan: readonly (readonly [string, number])[] = [
      ['j', 30], ['jc', 1], ['', 4], ['r', 30], ['', 40], ['c', 14], ['j', 18], ['jc', 1], ['', 10], ['jr', 34], ['r', 12],
    ]
    for (const [keys, frames] of plan) for (let f = 0; f < frames; f++) {
      const jump = keys.includes('j')
      echoF = keys.includes('c') ? echoF + 1 : 0
      stepSim(sim, { left: false, right: keys.includes('r'), jump, jumpPressed: jump && !jumped, sprint: true, echoPressed: echoF === 1, echoHeldF: echoF })
      jumped = jump
      const feet = sim.player.y + sim.player.h
      rode ||= sim.player.grounded && sim.player.onPlatform && !sim.field.echoes.some((e) => Math.abs(e.y - feet) < 0.01)
    }
    expect(sim.deaths).toBe(0)
    expect(rode).toBe(false)
    expect(sim.player.y + sim.player.h).toBe(C.corridorFloor * TILE)
    expect(sim.player.x).toBeGreaterThan(C.towerLast * TILE)
  })
})

/**
 * The arithmetic behind "nobody gets past a creature that fills the way". Pip's box is tried at every whole pixel. Past
 * `gate` he is through, and over the last of his own width before it he touches one of them wherever he is. That hurts
 * once he has been within its range for `WINDUP_F` frames, and nothing moves him faster than the sprint, but for one
 * nudge at a ceiling's corner.
 */
function fills(creatures: readonly { x: number; y: number }[], gate: number, from: number, h: number) {
  const rock = (x: number, y: number): boolean => LEVEL_ROWS[Math.floor(y / TILE)][Math.floor(x / TILE)] === '#'
  const free = (x: number, y: number): boolean => {
    for (const px of [x, x + PLAYER_W - 1]) for (let py = y; py < y + h; py += 1) if (rock(px, py)) return false
    return true
  }
  const near = (x: number, y: number, e: { x: number; y: number }, r: number): boolean =>
    x + PLAYER_W > e.x - r && x < e.x + TILE + r && y + h > e.y - r && y < e.y + TILE + r
  let untouched = 0
  let stompable = 0
  let outside = 0
  for (let x = from; x < gate; x++) {
    for (let y = (C.floor2 - 9) * TILE; y <= C.floor2 * TILE - h; y++) {
      if (!free(x, y)) continue
      const touched = creatures.filter((e) => near(x, y, e, 0))
      if (x > gate - PLAYER_W && touched.length === 0) untouched++
      const under = creatures.filter((e) => x + PLAYER_W > e.x && x < e.x + TILE && y + h >= e.y && y + h <= e.y + STOMP_TOLERANCE)
      // On top of one of them, and not in another at the same time.
      if (under.length > 0 && touched.every((e) => under.includes(e))) stompable++
      if (creatures.some((e) => !near(x, y, e, WINDUP_RANGE_PX))) outside = Math.max(outside, x)
    }
  }
  return { untouched, stompable, framesInRange: (gate - outside - 1 - CORNER_CORRECTION_PX) / SPRINT_MAX }
}

/** Frames from a standstill, as after a warp, until Pip has moved `px`. */
function framesFromRest(px: number): number {
  let f = 0
  for (let v = 0, x = 0; x < px; f++) {
    v = Math.min(v + ACCEL, SPRINT_MAX)
    x += v
  }
  return f
}

describe('step 2, the wall and the slime', () => {
  const site = wallSite(LEVEL_ROWS)
  const slimeX = C.slime * TILE + TILE / 2

  it('has a wall nobody passes without the warp: every place, at every phase, searched to the end', () => {
    expect(site.wall.minX - site.leftRock).toBeGreaterThanOrEqual(TILE)
    expect(site.airRows * TILE).toBeLessThanOrEqual(site.wall.h)
    expect(searchToTheEnd(LEVEL_ROWS)).toEqual({ inside: false, past: false, finished: true })
  })

  it('would let him through if the pocket were lower than the lane, which that search sees', () => {
    const rows = LEVEL_ROWS.map((row, r) => (r >= C.floor2 - 4 && r < C.floor2 - 1 ? `${row.slice(0, C.pocket)}#${row.slice(C.pocket + 1)}` : row))
    expect(searchToTheEnd(rows)).toMatchObject({ past: true })
  })

  it('lets the slime hear a warp from anywhere in the pocket and the lane', () => {
    expect(slimeX - (C.pocket * TILE + PLAYER_W / 2)).toBeLessThan(MIRROR_SLIME_RANGE - 8)
  })

  it('lets nobody through the gap while the slime is at home, not even after a warp it did not hear', () => {
    const { untouched, stompable, framesInRange } = fills([{ x: C.slime * TILE, y: (C.floor2 - 1) * TILE }], (C.slime + 1) * TILE, C.pocket * TILE, SMALL_H)
    expect(untouched).toBe(0)
    expect(stompable).toBe(0)
    expect(framesInRange).toBeGreaterThan(WINDUP_F)
    // A ghost right before it, and the warning not yet begun.
    expect(framesFromRest(PLAYER_W + TILE)).toBeGreaterThan(WINDUP_F)
  })

  it('has no way back up the hole, from where the slime would not hear', () => {
    // The highest ghost hangs where a Small Pip's head touches the lane's roof.
    expect(C.laneRows * TILE - SMALL_H + 85.2).toBeLessThan((C.floor2 - C.corridorFloor) * TILE - 8)
  })

  /** Leave the ghost at `x` as the wall is `lag` frames past him on its way out, go back, warp `reactF` after it is clear. */
  function tryAt(x: number, tap: number, lag: number, reactF: number): 'through' | 'hit' | 'refused' | 'none' {
    let phase = MOVING_WALL_PERIOD_F / 2
    while (phase < MOVING_WALL_PERIOD_F && movingWallX(site.wall, phase) < x + PLAYER_W + 1) phase++
    if (movingWallX(site.wall, phase + lag) < x + PLAYER_W + 1) return 'none'
    const sim = stand(x, C.floor2)
    clock(sim, phase + lag)
    const wall = sim.walls[0]
    const [slime] = kind(sim, 'mirror-slime')
    if (!leave(sim, tap)) return 'refused'
    const ghostX = sim.field.echoes[0].x
    const toward = (to: number) => {
      const rest = sim.player.x + (sim.player.vx * Math.abs(sim.player.vx)) / 0.1875
      return { left: rest > to + 2, right: rest < to - 2 }
    }
    let ready = 0
    while (ready < reactF) {
      stepSim(sim, { ...STILL, ...toward(site.wall.minX - 14) })
      if (sim.deaths > 0) return 'hit'
      if (sim.field.echoes.length === 0) return 'refused'
      ready = warpReady(sim) && wall.x + wall.w <= ghostX ? ready + 1 : 0
    }
    for (let f = 1; f <= 13; f++) stepSim(sim, { ...STILL, echoPressed: f === 1, echoHeldF: f })
    if (sim.field.echoes.length > 0 || sim.player.x < wall.x) return 'refused'
    for (let f = 0; f < 200; f++) {
      const free = slime.slimeState === 'rest' && slime.x < sim.player.x && f > 66 + reactF
      stepSim(sim, { ...STILL, ...(free ? { right: true } : toward(Math.min(x, site.wall.minX + 58))) })
      if (sim.deaths > 0) return 'hit'
      if (sim.player.x >= C.roomFirst * TILE) return 'through'
    }
    return 'refused'
  }

  function sweep(from: number, to: number, reactF: number): Record<string, number> {
    const count: Record<string, number> = { through: 0, hit: 0, refused: 0 }
    for (let x = from; x <= to; x += 6) for (const tap of [6, 14, 22]) for (const lag of [0, 30, 60]) {
      const end = tryAt(site.wall.minX + x, tap, lag, reactF)
      if (end !== 'none') count[end]++
    }
    return count
  }

  it('is passed at the first try from under the lamp, the right half of the lane, and never costs a life there', () => {
    for (const reactF of [18, 36]) {
      const { through, hit, refused } = sweep(42, 66, reactF)
      expect(hit).toBe(0)
      expect(through / (through + refused), `react ${reactF}`).toBeGreaterThan(0.9)
    }
  })

  it('refuses the warp for most ghosts in the left half, and costs no life there either', () => {
    const { through, hit, refused } = sweep(18, 36, 36)
    expect(hit).toBe(0)
    expect(refused).toBeGreaterThan(through)
  })
})

describe('step 3, the two bats', () => {
  const bats = (sim: SimState): Enemy[] => kind(sim, 'glow-bat').filter((b) => b.baseX === C.roomLast * TILE)

  it('draws both bats with one ghost, anywhere in the right half of the room', () => {
    for (let x = 37 * TILE + 8; x <= 41 * TILE; x += 8) {
      const sim = stand(x, C.floor2)
      expect(leave(sim, 14)).toBe(true)
      for (let f = 0; f < 3; f++) stepSim(sim, STILL)
      expect(bats(sim).map((b) => b.batState), `x ${x}`).toEqual(['announce', 'announce'])
    }
  })

  it.each([
    ['Small', SMALL_H],
    ['Super', SUPER_H],
  ])('lets no %s Pip through unhurt while both bats hang there', (_, h) => {
    const at = [1, 2].map((up) => ({ x: C.roomLast * TILE, y: (C.ledge - up) * TILE }))
    const gate = (C.roomLast + 1) * TILE
    const { untouched, stompable, framesInRange } = fills(at, gate, C.roomFirst * TILE, h)
    expect(untouched).toBe(0)
    expect(stompable).toBe(0)
    expect(framesInRange).toBeGreaterThan(WINDUP_F)
    // One bat alone would leave room: the count sees it.
    if (h === SMALL_H) expect(fills(at.slice(1), gate, C.roomFirst * TILE, h).untouched).toBeGreaterThan(0)
    // A ghost that wakes neither hangs further off than their reach. At most 72 px of that is height.
    const arrival = at[0].x + TILE / 2 - Math.sqrt(GLOW_BAT_RANGE ** 2 - 72 ** 2) - PLAYER_W / 2
    expect(framesFromRest(gate - arrival)).toBeGreaterThan(WINDUP_F)
  })

  /** Ghost at `col`, back under the ledge, and up into the door `go` frames after the ghost. */
  function through(col: number, go: number): boolean {
    const sim = stand(col * TILE, C.floor2)
    leave(sim, 14)
    const under = (C.roomLast - 1) * TILE
    let jumped = false
    for (let f = 0; f < go + 90 && sim.deaths === 0 && sim.player.x < (C.roomLast + 2) * TILE; f++) {
      const rest = sim.player.x + (sim.player.vx * Math.abs(sim.player.vx)) / 0.1875
      const up = sim.player.y + sim.player.h <= C.ledge * TILE
      const jump = f >= go && f < go + 40
      stepSim(sim, { ...STILL, left: f < go && rest > under + 2, right: f < go ? rest < under - 2 : up || sim.player.x < under, jump, jumpPressed: jump && !jumped })
      jumped = jump
    }
    return sim.deaths === 0 && sim.player.x >= (C.roomLast + 2) * TILE
  }

  it('leaves the door free from when the bats have gone until at least 0.5 s after somebody with 0.6 s has set off', () => {
    // The bats set off 45 frames after the ghost.
    for (const col of [38, 39, 40]) for (let go = 60; go <= 81 + 30; go += 3) expect(through(col, go), `col ${col} go ${go}`).toBe(true)
  })

  it('hurts who goes before they have gone, and who comes when they are back', () => {
    for (const go of [40, 170]) expect(through(39, go)).toBe(false)
  })
})

describe('step 4, the doorway', () => {
  const query = { door: { col: C.door, row: C.hallFloor - 1 }, switch: { col: C.hole, row: C.switchRow }, midAir: true }

  it('is too far on foot from the foot of the hole, but not for one who can still jump at the switch', () => {
    // At least a third of a second more than the shutters stand open, on a bound that gives Pip far more than he has:
    // every way up and down is free. But for one thing: it knows no bounce off the bat. It starts him a row under the
    // switch, out of reach of his coyote frames.
    expect(footBound({ ...query, switch: { ...query.switch, row: C.switchRow + 1 } }, LEVEL_ROWS, []).frames).toBeGreaterThanOrEqual(SWITCH_TIMED_DOOR_OPEN_F + 20)
    // At the switch itself he may have just left the hall's floor, and then the bound proves nothing.
    expect(footBound(query, LEVEL_ROWS, []).frames).toBeLessThan(60)
  })

  // The step is not proven: this is a way through without a ghost and without a warp, in the real simulation.
  it.each([
    ['Small', SMALL_H],
    ['Super', SUPER_H],
  ])('can be passed by a %s Pip without the warp, by a jump of one frame off the edge and one back out of the hole', (_, h) => {
    const attempt = doorTries(h)
    expect(attempt(DOOR_FROM, DOOR_WAY)).toEqual({ through: true, touched: DOOR_WAY.again - 1, left: 125 })
    // Of the 27 ways with each of the three lengths off by at most a frame only one other works, and no place a pixel off.
    let near = 0
    for (const tap of [-1, 0, 1]) for (const left of [-1, 0, 1]) for (const again of [-1, 0, 1]) {
      if (attempt(DOOR_FROM, { tap: DOOR_WAY.tap + tap, left: DOOR_WAY.left + left, again: DOOR_WAY.again + again }).through) near += 1
    }
    expect(near).toBe(2)
    for (const px of [-1, 1]) expect(attempt(DOOR_FROM + px, DOOR_WAY).through).toBe(false)
  })

  it('and is not by a thousand random hops and runs into the hole with a second jump', () => {
    for (const h of [SMALL_H, SUPER_H]) expect(randomDoorTries(h, 5, 1000)).toBe(0)
  })

  it('has a bat over every ghost left before the shutters', () => {
    const bat = { x: C.bat * TILE + 8, y: (C.batRow - 1) * TILE + 8 }
    // From 24 px over the floor up, over the hall's two columns before the shutters.
    for (const col of [71, 72, 73]) expect(Math.hypot(col * TILE + 8 - bat.x, C.hallFloor * TILE - 24 - bat.y)).toBeLessThan(GLOW_BAT_RANGE)
  })

  /** Ghost at `col`, left down the hole, and C held from `after` frames after the switch. What becomes of him. */
  function door(col: number, after: number, h: number): 'through' | 'hit' | 'shut' | 'no ghost' {
    const sim = stand(col * TILE, C.hallFloor, h)
    if (!leave(sim, 14)) return 'no ghost'
    const doors = sim.timedDoors[0]
    for (let f = 0; f < 200 && doors.openUntil < 0; f++) stepSim(sim, { ...STILL, left: true })
    for (let f = 0; f < after; f++) stepSim(sim, STILL)
    for (let f = 1; f <= 13; f++) stepSim(sim, { ...STILL, echoPressed: f === 1, echoHeldF: f })
    for (let f = 0; f < 120 && sim.player.x < (C.door + 1) * TILE; f++) {
      stepSim(sim, { ...STILL, right: true })
      if (sim.deaths > 0 || (h > SMALL_H && sim.power === 'small')) return 'hit'
    }
    return sim.player.x >= (C.door + 1) * TILE ? 'through' : 'shut'
  }

  it.each([
    ['Small', SMALL_H],
    ['Super', SUPER_H],
  ])('lets a %s Pip through who waits, strikes one who warps at once, and shuts before one who is late', (_, h) => {
    for (const col of [71.2, 72, 73]) {
      expect(door(col, 4, h), `col ${col}`).toBe('hit')
      for (let after = 28; after <= 128; after += 10) expect(door(col, after, h), `col ${col} after ${after}`).toBe('through')
      expect(door(col, 172, h), `col ${col}`).toBe('shut')
    }
  })

  it('takes a ghost anywhere in a hop right before the shutters', () => {
    for (const h of [SMALL_H, SUPER_H]) for (let tap = 4; tap <= 24; tap++) expect(leave(stand(C.door * TILE - PLAYER_W, C.hallFloor, h), tap), `tap ${tap}`).toBe(true)
    expect(ECHO_W).toBeGreaterThan(TILE)
  })
})

describe('the Relic Coins', () => {
  const take = (sim: SimState, frames: number, keys: (f: number) => Partial<typeof STILL>): number => {
    let jumped = false
    for (let f = 0; f < frames && sim.relicCoins.collected === 0; f++) {
      const act = keys(f)
      stepSim(sim, { ...STILL, ...act, jumpPressed: act.jump === true && !jumped })
      jumped = act.jump === true
    }
    return sim.relicCoins.collected
  }

  it.each([
    ['over the tower, with a run and a jump back off the corridor', () => stand(19 * TILE, C.corridorFloor), (f: number) => ({ left: true, jump: f >= 42 && f < 72 })],
    ['under the roof of the lane, with a hop', () => stand(26 * TILE, C.floor2), (f: number) => ({ jump: f < 30 })],
    ['in the bottom room, on foot', () => stand(70 * TILE, C.lowerFloor), () => ({ right: true })],
  ])('%s: can be taken, and the goal is still reached', (_, start, keys) => {
    const sim = start()
    if (sim.player.y > C.corridorFloor * TILE && sim.player.x < C.roomFirst * TILE) clock(sim, MOVING_WALL_PERIOD_F - 1)
    expect(take(sim, 110, keys)).toBe(1)
    play({}, sim)
    expect(sim.goalReached).toBe(true)
    expect(sim.relicCoins.collected).toBeGreaterThanOrEqual(1)
  })
})
