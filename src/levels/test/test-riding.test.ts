import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, RUN_MAX, SPRINT_MAX, TILE, WALK_MAX } from '../../physics/constants.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim, stateKey } from '../../toolkit/reachability.ts'
import { profileRules } from '../level-rules.ts'
import { CARGO, LEVEL_META, LEVEL_ROWS, RIDING_ROOM } from './test-riding.level.ts'

// The riding room, played through the real fixed step with nothing but key presses. A ride starts from
// a spot on its dock, as the `?x=&y=` spawn URL gives, and every press is a frame number, so a ride is
// the same ride each time it is played.
//
// A crossing is measured between two frames: the frame the launch's jump is pressed on the dock, and
// the first frame Pip stands on the far side — a dock, or the ship's deck.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MAP = parseLevel(LEVEL_ROWS)
const RULES = profileRules(LEVEL_META)
const [CONTAINER, SHIP] = [0, 1]
/** The longest a crossing that needs one Echo may take. */
const LIMIT_F = 180
/** How far each press may be off, in frames, with the ride still working. */
const SPREAD = [-3, 0, 3]

/** One ride's presses. `echoAt` and `hopAt` count frames from the launch's jump. */
interface Ride {
  readonly fromCol: number
  /** Take off when Pip's left edge has reached this column; absent takes off from a stand. */
  readonly takeOffCol?: number
  /** Presses the take-off this many frames late. */
  readonly late?: number
  readonly sprint: boolean
  /** The Echo; null leaves none. */
  readonly echoAt: number | null
  /** The jump off the Echo. */
  readonly hopAt: number
  /** The run key for the last hop, when it differs from the run-up's. */
  readonly hopSprint?: boolean
  /** Leaves the Echo by walking off its front instead of hopping at `hopAt`. */
  readonly walkOff?: boolean
  /** Frames to wait before the run-up. */
  readonly wait?: number
  /** Keep right held after the Echo's press until he stands on it. */
  readonly held?: boolean
  /** Let go of jump on the frame before the Echo's press instead of holding it through. */
  readonly jumpOff?: boolean
  /** Walk along the container he lands on and jump from its end. */
  readonly change?: boolean
}

interface Outcome {
  readonly landed: 'dock' | 'container' | 'ship' | null
  /** Frames from the launch's jump to the last landing. */
  readonly frames: number
  readonly echoVx: number
  /** Three numbers for every frame: Pip's x and y, and the ship's x. */
  readonly trace: readonly number[]
  readonly sim: SimState
}

function start(col: number): SimState {
  const sim = createSim(MAP, undefined, RULES)
  sim.player.x = col * TILE
  sim.player.y = 11 * TILE - sim.player.h
  sim.respawn = { x: sim.player.x, y: sim.player.y }
  return sim
}

function play(ride: Ride, sim: SimState = start(ride.fromCol)): Outcome {
  const p = sim.player
  const deaths = sim.deaths
  const trace: number[] = []
  const wait = (ride.wait ?? 0) + (ride.takeOffCol === undefined ? 10 : 0)
  let markAt = -1
  let launch = -1
  let onContainer = false
  let lastHop = -1
  let echoVx = 0
  const end = (landed: Outcome['landed'], f: number): Outcome => ({ landed, frames: f - launch, echoVx, trace, sim })

  for (let f = 0; f < 1200; f++) {
    let input: SimInput = IDLE
    const t = f - launch
    if (f >= wait && launch < 0) {
      input = { ...IDLE, right: true, sprint: ride.sprint }
      if (markAt < 0 && (ride.takeOffCol === undefined || p.x >= ride.takeOffCol * TILE)) markAt = f
      if (markAt >= 0 && f >= markAt + (ride.late ?? 0)) {
        input = { ...input, jump: true, jumpPressed: true }
        launch = f
      }
    } else if (launch >= 0 && ride.echoAt === null) {
      input = { ...IDLE, right: true, sprint: ride.sprint, jump: true }
    } else if (launch >= 0 && t <= (ride.echoAt ?? 0)) {
      input = { ...IDLE, right: true, sprint: ride.sprint, jump: ride.jumpOff !== true || t < (ride.echoAt ?? 0), echoPressed: t === ride.echoAt }
    } else if (launch >= 0 && onContainer) {
      // Along the deck, and a jump when his toes are at its end.
      const c = sim.cargo.cargo[CONTAINER]
      const hop = lastHop < 0 && p.x + 12 > c.x + c.w - 14
      if (hop) lastHop = f
      input = { ...IDLE, right: true, sprint: ride.sprint, jump: lastHop >= 0 && f - lastHop < 16, jumpPressed: hop }
    } else if (launch >= 0 && t >= ride.hopAt) {
      input = { ...IDLE, right: true, sprint: ride.hopSprint ?? ride.sprint, jump: ride.walkOff !== true && t < ride.hopAt + 28, jumpPressed: ride.walkOff !== true && t === ride.hopAt }
    } else if (launch >= 0 && ride.held === true && !p.grounded) {
      input = { ...IDLE, right: true, sprint: ride.sprint }
    }
    stepSim(sim, input)
    trace.push(sim.player.x, sim.player.y, sim.cargo.cargo[SHIP].x)
    if (t === ride.echoAt) echoVx = sim.field.echoes[0]?.vx ?? 0
    if (sim.deaths > deaths) return end(null, f)
    if (launch < 0 || f <= launch + 3 || !sim.player.grounded) continue
    if (sim.cargoRiding === SHIP) return end('ship', f)
    if (sim.cargoRiding === CONTAINER) {
      if (ride.change !== true) return end('container', f)
      onContainer = true
    } else if (!sim.player.onPlatform) return end('dock', f)
  }
  return end(null, 1200)
}

const WALK: Ride = { fromCol: RIDING_ROOM.launchMark, sprint: false, echoAt: 16, hopAt: 105 }
const SPRINT: Ride = { fromCol: 2, takeOffCol: RIDING_ROOM.launchMark, sprint: true, echoAt: 20, hopAt: 45 }
const CHANGE: Ride = { fromCol: 31, takeOffCol: RIDING_ROOM.changeMark, sprint: true, echoAt: 20, hopAt: 32, change: true, wait: 55 }
const CHASE: Ride = { fromCol: 72, takeOffCol: 89, sprint: true, echoAt: 18, hopAt: 78 }

const RIDES: readonly (readonly [string, Ride, Outcome['landed']])[] = [
  ['the walking launch', WALK, 'dock'],
  ['the sprinting launch', SPRINT, 'dock'],
  ['the change to the container', CHANGE, 'dock'],
  ['the ship', CHASE, 'ship'],
]

describe('the needed crossings', () => {
  for (const [name, ride, lands] of RIDES) {
    it(`${name}: the same keys give the same ride, frame by frame`, () => {
      const first = play(ride)
      expect(first.landed).toBe(lands)
      expect(play(ride).trace).toEqual(first.trace)
    })

    it(`${name}: lands within ${LIMIT_F} frames with every press up to 3 frames early or late`, () => {
      for (const launch of ride.takeOffCol === undefined ? [0] : [0, 3]) {
        for (const echo of SPREAD) {
          for (const hop of SPREAD) {
            const outcome = play({ ...ride, late: launch, echoAt: ride.echoAt! + echo, hopAt: ride.hopAt + hop })
            const label = `launch +${launch}, echo ${echo}, hop ${hop}`
            expect(outcome.landed, label).toBe(lands)
            expect(outcome.frames, label).toBeLessThanOrEqual(LIMIT_F)
          }
        }
      }
    })
  }

  it('the two launches take off from one mark onto Echoes of clearly different speed', () => {
    expect(WALK.fromCol).toBe(SPRINT.takeOffCol)
    expect(play(WALK).echoVx).toBe(WALK_MAX)
    expect(play(SPRINT).echoVx).toBe(3)
  })

  /** How many values in a row around the ride's own press land it in time. */
  function windowOf(ride: Ride, lands: Outcome['landed'], key: 'echoAt' | 'hopAt'): number {
    const works = (value: number): boolean => {
      if (value < 1 || value > 240) return false
      const outcome = play({ ...ride, [key]: value })
      return outcome.landed === lands && outcome.frames <= LIMIT_F
    }
    let low = ride[key]!
    let high = low
    while (works(low - 1)) low -= 1
    while (works(high + 1)) high += 1
    return high - low + 1
  }

  it.each([
    ['the walking launch', WALK, 'dock', 10, 35],
    ['the sprinting launch', SPRINT, 'dock', 20, 40],
    ['the change to the container', CHANGE, 'dock', 20, 40],
    ['the ship', CHASE, 'ship', 20, 25],
  ] as const)('%s leaves room to be early or late', (_name, ride, lands, echoWindow, hopWindow) => {
    expect(windowOf(ride, lands, 'echoAt')).toBeGreaterThanOrEqual(echoWindow)
    expect(windowOf(ride, lands, 'hopAt')).toBeGreaterThanOrEqual(hopWindow)
  })

  /** How many Echo presses in frames 1-60 after the jump cross in time, whichever hop suits them best. */
  function pressesThatCross(ride: Ride, echoes: (vx: number) => boolean): number {
    let count = 0
    for (let echoAt = 1; echoAt <= 60; echoAt++) {
      for (let hopAt = echoAt + 2; hopAt < 170; hopAt += 4) {
        const outcome = play({ ...ride, echoAt, hopAt })
        if (outcome.landed !== 'dock' || outcome.frames > LIMIT_F) continue
        if (echoes(outcome.echoVx)) count += 1
        break
      }
    }
    return count
  }

  const STAND = { fromCol: RIDING_ROOM.launchMark } as const
  const RUN_UP = { fromCol: 2, takeOffCol: RIDING_ROOM.launchMark } as const
  const slow = (vx: number): boolean => vx > 0 && vx <= WALK_MAX
  const moving = (vx: number): boolean => vx > 0
  it.each([
    ['slow, from a stand, right held', { ...STAND, sprint: false, held: true }, slow, 45],
    ['slow, with a run-up, right held', { ...RUN_UP, sprint: false, held: true }, slow, 45],
    ['slow, with a run-up, right let go', { ...RUN_UP, sprint: false }, slow, 20],
    ['fast, from a stand, right held', { ...STAND, sprint: true, held: true }, moving, 45],
    ['fast, with a run-up, right held', { ...RUN_UP, sprint: true, held: true }, moving, 45],
    ['fast, with a run-up, right let go', { ...RUN_UP, sprint: true }, moving, 45],
    // Jump still held as he lands on the Echo hops him off again at once, straight up when right is let
    // go. From a stand that costs every press after the top of the jump; letting jump go gives them back.
    ['slow, from a stand, right let go', { ...STAND, sprint: false }, slow, 14],
    ['slow, from a stand, both let go', { ...STAND, sprint: false, jumpOff: true }, slow, 40],
    ['fast, from a stand, right let go', { ...STAND, sprint: true }, moving, 30],
    ['fast, from a stand, both let go', { ...STAND, sprint: true, jumpOff: true }, moving, 40],
  ] as const)('the Echo press has room: %s', (name, keys, echoes, atLeast) => {
    const count = pressesThatCross({ ...keys, echoAt: 0, hopAt: 0 }, echoes)
    expect(count, name).toBeGreaterThanOrEqual(atLeast)
  })

  describe.each([
    ['jumping off', false],
    ['walking off', true],
  ] as const)('a slow Echo from a stand leaves 20 frames for %s', (_name, walkOff) => {
    it.each(Array.from({ length: 13 }, (_, i) => 12 + i))('pressed at %i', (echoAt) => {
      let longest = 0
      let run = 0
      for (let hopAt = echoAt + 2; hopAt < LIMIT_F; hopAt++) {
        const outcome = play({ ...STAND, sprint: false, held: true, walkOff, echoAt, hopAt })
        run = outcome.landed === 'dock' && outcome.frames <= LIMIT_F ? run + 1 : 0
        longest = Math.max(longest, run)
      }
      expect(longest).toBeGreaterThanOrEqual(20)
    })
  })

  it('the container refills the Echo: he lands on it from one and launches the next', () => {
    const { sim, landed } = play({ ...CHANGE, change: false })
    expect(landed).toBe('container')
    expect(sim.field.airCharges).toBe(1)
    const before = sim.field.echoes.length
    // The Echo he came on is still alive, and does not stop the next.
    expect(before).toBe(1)
    for (let f = 0; f < 20; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
    for (let t = 0; t <= 12; t++) {
      stepSim(sim, { ...IDLE, right: true, sprint: true, jump: true, jumpPressed: t === 0, echoPressed: t === 12 })
    }
    expect(sim.cargoRiding).toBe(-1)
    expect(sim.field.echoes.length).toBe(before + 1)
    // Only one: the charge is spent until he stands on something again.
    stepSim(sim, { ...IDLE, echoPressed: true })
    expect(sim.field.echoes.length).toBe(before + 1)
  })

  it('the change works whenever it is started: no wait for the container is needed', () => {
    for (let wait = 0; wait < 188; wait += 4) {
      let best = Infinity
      for (let hopAt = 24; hopAt < 60; hopAt += 2) {
        const outcome = play({ ...CHANGE, wait, hopAt })
        if (outcome.landed === 'dock') best = Math.min(best, outcome.frames)
      }
      expect(best, `started ${wait} frames in`).toBeLessThanOrEqual(LIMIT_F)
    }
  })

  it('a landing on a moving Echo leaves that Echo its speed, and he settles to exactly that speed', () => {
    for (const ride of [WALK, SPRINT]) {
      const sim = start(ride.fromCol)
      const at = { ...ride, hopAt: 9999 }
      // The same ride, stopped once he stands: no key is held after the Echo is placed.
      const outcome = play(at, sim)
      expect(outcome.echoVx).toBeGreaterThan(1)
      const xs = outcome.trace.filter((_, i) => i % 3 === 0)
      const speeds = xs.slice(1).map((x, i) => x - xs[i])
      const riding = speeds.filter((speed) => speed === outcome.echoVx).length
      expect(riding).toBeGreaterThan(100)
    }
  })

  it('no jump off a dock crosses a gap without an Echo; the grace after the edge just makes the first', () => {
    for (const [fromCol, edgeCol] of [[2, 16], [31, 44], [72, 90]] as const) {
      for (let back = -12; back < 30; back++) {
        for (const wait of fromCol === 31 ? [0, 40, 80, 120, 160] : [0]) {
          const outcome = play({ fromCol, takeOffCol: edgeCol - back / TILE, wait, sprint: true, echoAt: null, hopAt: 9999 })
          // Pressed 7 px or more past the first dock's edge, on the last frames that still count as ground.
          const grace = fromCol === 2 && back <= -7
          expect(outcome.landed, `from ${fromCol}, ${back} px before the edge`).toBe(grace ? 'dock' : null)
        }
      }
    }
  })
})

describe('the ship', () => {
  const ship = (sim: SimState): SimState['cargo']['cargo'][number] => sim.cargo.cargo[SHIP]
  const berth = CARGO[SHIP].col * TILE

  it('is slower than a sprinting Echo and faster than a running Pip', () => {
    const { sim } = play(CHASE)
    const speed = ship(sim).x - ship(sim).prevX
    expect(speed).toBeGreaterThan(RUN_MAX)
    expect(speed).toBeLessThan(play(CHASE).echoVx - 0.5)
  })

  it('is never caught from a walking or a running Echo, however long he rides it', () => {
    const slow: readonly Ride[] = [
      { fromCol: 88.5, sprint: false, echoAt: 14, hopAt: 0 },
      // The run key keeps Pip's speed, but from a stand or a short run-up that is no sprint.
      { fromCol: 88.5, sprint: true, echoAt: 18, hopAt: 0 },
      { fromCol: 82, takeOffCol: 89, sprint: true, echoAt: 14, hopAt: 0 },
      // With a full run-up the last hop may even be a sprinting one; the Echo without the key still walks.
      { fromCol: 72, takeOffCol: 89, sprint: false, hopSprint: true, echoAt: 14, hopAt: 0 },
      { fromCol: 72, takeOffCol: 89, sprint: false, hopSprint: true, echoAt: 24, hopAt: 0 },
    ]
    for (const ride of slow) {
      for (let hopAt = ride.echoAt! + 4; hopAt < 270; hopAt += 2) {
        const outcome = play({ ...ride, hopAt })
        expect(outcome.echoVx).toBeLessThanOrEqual(RUN_MAX)
        expect(outcome.landed, `Echo at ${outcome.echoVx}, hop at ${hopAt}`).toBeNull()
      }
    }
  })

  it('meets a second try exactly like the first, straight after a miss', () => {
    const sim = start(CHASE.fromCol)
    expect(play({ ...CHASE, hopAt: 30 }, sim).landed).toBeNull()
    expect(sim.deaths).toBe(1)
    expect(ship(sim).x).toBe(berth)
    const again = play(CHASE, sim)
    expect(again.landed).toBe('ship')
    expect(again.trace).toEqual(play(CHASE).trace)
    // From the respawn to the deck: the whole price of a miss.
    expect(again.trace.length / 3).toBeLessThan(300)
  })

  it('sails on the frame Pip’s front passes the mark, not his back', () => {
    const sim = start(84)
    const mark = RIDING_ROOM.shipMark * TILE
    for (let f = 0; f < 120 && ship(sim).x === berth; f++) {
      const front = sim.player.x + PLAYER_W
      stepSim(sim, { ...IDLE, right: true })
      expect(ship(sim).x > berth, `front at ${front}`).toBe(front > mark)
    }
    expect(ship(sim).x).toBeGreaterThan(berth)
  })

  it('an Echo placed from her deck takes her speed, up to a sprint', () => {
    const { sim } = play(CHASE)
    for (let f = 0; f < 10; f++) stepSim(sim, IDLE)
    // Standing on her: her own speed, once the run key lets the Echo keep it.
    const standing = cloneSim(sim)
    stepSim(standing, { ...IDLE, sprint: true, echoPressed: true })
    expect(standing.field.echoes.at(-1)?.vx).toBe(2.375)
    // Without the key it walks, whatever he stands on.
    const walking = cloneSim(sim)
    stepSim(walking, { ...IDLE, echoPressed: true })
    expect(walking.field.echoes.at(-1)?.vx).toBe(WALK_MAX)
    // Running along her: together that is far past a sprint.
    for (let f = 0; f < 20; f++) stepSim(sim, { ...IDLE, right: true, sprint: true })
    expect(sim.player.vx + 2.375).toBeGreaterThan(SPRINT_MAX + 1)
    stepSim(sim, { ...IDLE, right: true, sprint: true, echoPressed: true })
    expect(sim.field.echoes.at(-1)?.vx).toBe(SPRINT_MAX)
  })

  it('comes back to her berth when Pip walks back behind the mark', () => {
    const sim = start(84)
    for (let f = 0; f < 60; f++) stepSim(sim, { ...IDLE, right: sim.player.x < 87.5 * TILE })
    expect(ship(sim).x).toBeGreaterThan(berth)
    for (let f = 0; f < 300; f++) stepSim(sim, { ...IDLE, left: sim.player.x > 80 * TILE })
    expect(sim.deaths).toBe(0)
    expect(ship(sim).x).toBe(berth)
  })

  it('carries him to the quay, where he walks off to the goal', () => {
    const { sim } = play(CHASE)
    let settled = false
    for (let f = 0; f < 600 && ship(sim).x !== ship(sim).prevX; f++) {
      const x = sim.player.x - ship(sim).x
      stepSim(sim, IDLE)
      if (settled) expect(sim.player.x - ship(sim).x).toBe(x)
      settled ||= sim.player.vx === 0
    }
    expect(ship(sim).x + ship(sim).w).toBe(RIDING_ROOM.quay[0] * TILE)
    for (let f = 0; f < 200 && !sim.goalReached; f++) stepSim(sim, { ...IDLE, right: true })
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('is in the solver’s copy and key', () => {
    const { sim } = play(CHASE)
    const key = stateKey(sim)
    const copy = cloneSim(sim)
    const x = ship(sim).x
    stepSim(copy, IDLE)
    expect(ship(sim).x).toBe(x)
    const elsewhere = cloneSim(sim)
    ship(elsewhere).sailed -= 1
    expect(stateKey(elsewhere)).not.toBe(key)
    for (let f = 0; f < 300; f++) {
      stepSim(sim, IDLE)
      expect(() => stateKey(sim)).not.toThrow()
    }
  })
})
