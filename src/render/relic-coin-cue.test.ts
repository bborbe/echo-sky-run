// The Relic Coin cue and the spent-Echo lift sign, from the game's own fixed step through the shared
// cue facts (cue-facts.ts, the same function main.ts calls) and the juice to the bubble the painter
// draws — read off the canvas calls it hands out.
import { beforeAll, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { textWidth } from './art/font.ts'
import { COIN_CUE_F, ECHO_REFUSED_F, FLAG_GREW_F, Juice, LIFT_SPENT_F, NO_CHARGE_TEXT, NO_ROOM_TEXT, type StepFacts } from './juice.ts'
import { cueFacts } from './cue-facts.ts'
import { WorldPainter, type WorldState } from './world.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string; readonly alpha: number }
const rects: Rect[] = []
/** The glyph images drawn (text goes through drawImage, not fillRect), at their top-left pixel. */
const images: { readonly x: number; readonly y: number }[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      // A draw at zero alpha is invisible: never counted as a drawn pixel.
      if (Number(target.globalAlpha) <= 0) return
      rects.push({ x, y, w, h, style: String(target.fillStyle), alpha: Number(target.globalAlpha) })
    },
    drawImage: (_img: unknown, x: number, y: number): void => {
      if (Number(target.globalAlpha) <= 0) return
      images.push({ x, y })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

/** Three Relic Coins on the floor before a lift (the piston at cols 11-12, rows 2-3). */
const MAP = parseLevel([
  '................',
  '................',
  '................',
  '.S.c.c.c...p...F',
  '################',
])

/** Pip spawns resting on a piston head (col 10): the piston tile at row 3, the spawn at row 1. */
const LIFT_MAP = parseLevel([
  'F...............',
  '..........S.....',
  '................',
  '..........p.....',
  '################',
])

function facts(over: Partial<StepFacts> = {}): StepFacts {
  return {
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: { x: 0, y: 0, w: 12, h: 14 },
    stomps: [],
    died: false,
    deathBox: { x: 0, y: 0, w: 12, h: 14 },
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
    ...over,
  }
}

let painter: WorldPainter | null = null
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** One fixed step the way main.ts runs it: step, the shared cue facts, the juice. */
class Run {
  readonly sim: SimState
  readonly juice = new Juice()
  onLiftBefore = false
  constructor(map: ReturnType<typeof parseLevel>) {
    this.sim = createSim(map)
  }
  step(input: SimInput = IDLE): void {
    const relicsBefore = this.sim.relicCoins.collected
    const deathsBefore = this.sim.deaths
    const wasGrounded = this.sim.player.grounded
    const prevVy = this.sim.player.vy
    stepSim(this.sim, input)
    const died = this.sim.deaths > deathsBefore
    const cues = cueFacts(this.sim, { relicsBefore, died, onLiftBefore: this.onLiftBefore })
    this.onLiftBefore = cues.onLift
    this.juice.tick()
    this.juice.observe(
      facts({
        grounded: this.sim.player.grounded,
        wasGrounded,
        prevVy,
        died,
        relicTaken: cues.relicTaken,
        liftSpent: cues.liftSpent,
        onSpentLift: cues.onSpentLift,
        echoRefused: this.sim.echoRefusal !== null,
        echoRefusal: this.sim.echoRefusal?.reason ?? null,
        echoPressed: input.echoPressed === true,
      }),
    )
  }
}

function stateOf(run: Run, relicFound?: number): WorldState {
  const sim = run.sim
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    relicCoins: sim.relicCoins,
    relicFound,
    frames: sim.frames,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: run.juice,
  }
}

function draw(state: WorldState, viewW = 398, camX = 0): WorldPainter {
  if (painter === null) painter = new WorldPainter(INK)
  rects.length = 0
  images.length = 0
  painter.draw(context(), viewW, camX, 0, state)
  return painter
}

/** The same world state carrying another juice: the real `observe` path drives the bubbles. */
function stateWith(run: Run, juice: Juice, relicFound?: number): WorldState {
  return { ...stateOf(run, relicFound), juice }
}

/** One fixed step the way main.ts runs it for the juice: tick, then observe the step's facts. */
function juiceStep(j: Juice, over: Partial<StepFacts> = {}): void {
  j.tick()
  j.observe(facts(over))
}

/** The glyph images drawn on one row (text is drawn as glyph images, never as fillRect). */
function glyphsAt(y: number, box: { x: number; w: number }): number {
  return images.filter((img) => img.y === y && img.x >= box.x && img.x < box.x + box.w).length
}

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
  }
})

describe('the Relic Coin cue at Pip', () => {
  it('shows the coin taken and the level count after the real step that took it', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.relicCoins.collected).toBe(1)
    const p = draw(stateOf(run, 0))
    expect(p.coinCue()?.text).toBe('1/3')
  })

  it('draws the coin itself (its gold diamond) in the bubble', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    for (let i = 0; i < 3; i++) run.step() // fade in: the bubble is fully opaque from frame 3
    const p = draw(stateOf(run, 0))
    const box = p.coinCue()!
    const pal = INK
    const inside = rects.filter((r) => r.x >= box.x && r.x + r.w <= box.x + box.w && r.y >= box.y && r.y + r.h <= box.y + box.h)
    expect(inside.some((r) => r.style === pal.brassLight), 'the gem light').toBe(true)
    expect(inside.some((r) => r.style === pal.brass), 'the gem gold').toBe(true)
    expect(inside.some((r) => r.style === pal.brassDark), 'the gem shade').toBe(true)
    // The gem is the 9x9 diamond: its top row is a single pixel, its middle row nine.
    const rows = new Map<number, number>()
    for (const r of inside) if (r.w === 1 && r.h === 1 && r.style === pal.brass) rows.set(r.y, (rows.get(r.y) ?? 0) + 1)
    expect(rows.size).toBeGreaterThan(0)
    // The count is actually drawn beside the gem: one glyph image per character of `1/3`.
    expect(glyphsAt(box.y + 4, box), 'the count glyphs').toBe('1/3'.length)
  })

  it('counts a coin already found in an earlier run: the save and this run, the larger wins', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    expect(draw(stateOf(run, 2)).coinCue()?.text).toBe('2/3')
  })

  it('uses the shared normalised count: a fractional or oversized saved value reads as on the tile', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    expect(draw(stateOf(run, 2.9)).coinCue()?.text).toBe('2/3')
    expect(draw(stateOf(run, 99)).coinCue()?.text).toBe('3/3')
  })

  it('is fully opaque from frame 3 to frame 50 and gone after 60 frames', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    // The step that took the coin set the cue; its first frames fade in, its last fade out.
    const j = run.juice
    expect(j.coinCue).toBe(COIN_CUE_F)
    // Draw at a chosen remaining count by stepping the juice's clock directly.
    const opaque = (cue: number): boolean => {
      j.coinCue = cue
      draw(stateOf(run, 0))
      const box = (painter as WorldPainter).coinCue()!
      const rim = rects.find((r) => r.style === INK.brass && r.w === box.w && r.h === box.h)
      return rim !== undefined && rim.alpha === 1
    }
    expect(opaque(COIN_CUE_F)).toBe(false) // frame 0: not yet faded in
    expect(opaque(COIN_CUE_F - 3)).toBe(true) // frame 3: fully opaque
    expect(opaque(10)).toBe(true) // frame 50: the last fully opaque frame
    expect(opaque(9)).toBe(false) // frame 51: fading out
    j.coinCue = 0
    expect(draw(stateOf(run, 0)).coinCue()).toBeNull()
  })

  it('stays inside the view at both edges, at the top edge and at 4:3', () => {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    for (const [viewW, camX, x, y] of [[299, 0, 280, 40], [299, 0, 4, 40], [398, 0, 380, 40], [398, 0, 2, 0]] as const) {
      const state = stateOf(run, 0)
      state.player.x = x
      state.player.y = y
      const p = draw(state, viewW, camX)
      const box = p.coinCue()!
      expect(box.x, `bubble left at x=${x}`).toBeGreaterThanOrEqual(camX + 2)
      expect(box.x + box.w, `bubble right at x=${x}`).toBeLessThanOrEqual(camX + viewW - 2)
      expect(box.y, `bubble top at y=${y}`).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('the spent-Echo sign on a lift', () => {
  /** Spend the Echo charge in the air over the lift, let the Echo expire, and land on the piston head. */
  function spendAndLand(): Run {
    const run = new Run(LIFT_MAP)
    run.step() // rests on the head, charge full
    expect(run.sim.field.airCharges).toBe(1)
    expect(run.juice.liftSpentCue, 'a fresh-charge landing is quiet').toBe(0)
    run.step({ ...IDLE, jump: true, jumpPressed: true })
    run.step({ ...IDLE, jump: true, echoPressed: true })
    expect(run.sim.field.airCharges).toBe(0)
    for (let i = 0; i < 400 && !(run.sim.field.echoes.length === 0 && run.sim.player.grounded); i++) run.step()
    return run
  }

  it('shows the picture alone on a landing: empty ghost outline with its eyes, arrow, ground line, no red', () => {
    const run = spendAndLand()
    expect(run.juice.liftSpentCue).toBe(LIFT_SPENT_F)
    for (let i = 0; i < 3; i++) run.step() // fade in
    draw(stateOf(run))
    const rim = rects.find((r) => r.style === p_palette('4-3').steelLight && r.w === 26 && r.h === 29)
    expect(rim, 'the 26x29 picture bubble with a calm steel rim').toBeDefined()
    expect(rects.some((r) => r.style === p_palette('4-3').refuse), 'no red in the sign').toBe(false)
    // The two eyes of the spent ghost, in its deep cyan outline.
    expect(rects.filter((r) => r.style === p_palette('4-3').echoDeep).length).toBeGreaterThan(20)
    // The ground line: a 16 px cream line under the arrow, the arrow's 5 px head well above it.
    const ground = rects.find((r) => r.style === p_palette('4-3').cream && r.w === 16 && r.h === 1)
    const head = rects.find((r) => r.style === p_palette('4-3').cream && r.w === 5 && r.h === 1)
    expect(ground).toBeDefined()
    expect(head).toBeDefined()
    expect(ground!.y - (head!.y + 2)).toBeGreaterThanOrEqual(2)
  })

  it('on the press it shows with the refusal words in one bubble — never two boxes', () => {
    const run = spendAndLand()
    run.step({ ...IDLE, echoPressed: true })
    expect(run.juice.refusedText).toBe(NO_CHARGE_TEXT)
    expect(run.juice.refusedCharge).toBe(true)
    expect(run.juice.liftSpentCue).toBe(LIFT_SPENT_F)
    for (let i = 0; i < 3; i++) run.step() // fade in
    const p = draw(stateOf(run))
    const w = textWidth(NO_CHARGE_TEXT) + 8
    const box = p.refusalCue()!
    expect([box.text, box.w, box.h]).toEqual([NO_CHARGE_TEXT, w, 38])
    expect(rects.some((r) => r.style === p_palette('4-3').steelLight && r.w === w && r.h === 38), 'one steel-rimmed bubble, picture over words').toBe(true)
    // The plain red refusal bubble is NOT drawn underneath it.
    expect(rects.some((r) => r.style === p_palette('4-3').refuse && r.w === textWidth(NO_CHARGE_TEXT) + 8 && r.h === 13)).toBe(false)
    // The words themselves are drawn on the bubble's word row, one glyph per character.
    expect(glyphsAt(box.y + 28, box), 'the refusal words under the picture').toBe(NO_CHARGE_TEXT.length)
  })

  it('joins only its own refusal: a NO ROOM refusal keeps its red bubble and the sign is not drawn', () => {
    const run = spendAndLand()
    // A different refusal while the sign is up: the refusal owns the bubble, the sign does not join.
    const j = run.juice
    juiceStep(j, { onSpentLift: true }) // the sign is up; NO ROOM comes on the next step
    j.liftSpentCue = LIFT_SPENT_F - 3 // faded in
    juiceStep(j, { echoPressed: true, echoRefused: true, echoRefusal: 'wall', onSpentLift: true })
    for (let i = 0; i < 3; i++) juiceStep(j, { onSpentLift: true }) // the red bubble fades in
    expect(j.refusedCharge).toBe(false)
    expect(j.liftSpentCue).toBeGreaterThan(0)
    const p = draw(stateOf(run))
    expect(p.refusalCue()?.text).toBe(NO_ROOM_TEXT)
    expect(rects.some((r) => r.style === p_palette('4-3').refuse && r.w === textWidth(NO_ROOM_TEXT) + 8 && r.h === 13)).toBe(true)
    expect(rects.some((r) => r.style === p_palette('4-3').steelLight && r.h === 38)).toBe(false)
  })

  it('ends when Pip leaves the lift, before its moment could run out', () => {
    const run = spendAndLand()
    expect(run.juice.liftSpentCue).toBe(LIFT_SPENT_F)
    // Walk off the lift: the moment he is not on a piston head the sign ends, long before 60 frames.
    let steps = 0
    for (; steps < 200 && run.juice.liftSpentCue > 0; steps++) run.step({ ...IDLE, right: true })
    expect(run.juice.liftSpentCue).toBe(0)
    expect(steps, 'ended by leaving the lift, not by the timer').toBeGreaterThan(0)
    expect(steps).toBeLessThan(LIFT_SPENT_F)
    // The charge comes back once he touches solid ground, not while he is still falling.
    for (let i = 0; i < 200 && !run.sim.player.grounded; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.player.grounded).toBe(true)
    expect(run.sim.field.airCharges).toBe(1)
  })

  it('ends the joined refusal when Pip leaves the lift: no red bubble afterwards', () => {
    const run = spendAndLand()
    run.step({ ...IDLE, echoPressed: true })
    expect(run.juice.refusedJoinedLift).toBe(true)
    expect(run.juice.refusedCue).toBeGreaterThan(0)
    // Walk off the lift: the joined refusal ends with the sign, before its own 72 frames could run out.
    let steps = 0
    for (; steps < 200 && run.juice.liftSpentCue > 0; steps++) run.step({ ...IDLE, right: true })
    expect(run.juice.liftSpentCue).toBe(0)
    expect(steps).toBeLessThan(LIFT_SPENT_F)
    expect(run.juice.refusedCue, 'the joined refusal ended with the picture').toBe(0)
    draw(stateOf(run))
    expect(painter!.refusalCue()).toBeNull()
    expect(rects.some((r) => r.style === INK.refuse)).toBe(false)
  })

  it('after leaving the lift a new press in the air shows its own red bubble for its full time', () => {
    const run = spendAndLand()
    run.step({ ...IDLE, echoPressed: true }) // press on the lift: joined bubble
    for (let i = 0; i < 200 && run.juice.liftSpentCue > 0; i++) run.step({ ...IDLE, right: true })
    expect(run.juice.liftSpentCue).toBe(0)
    run.step({ ...IDLE, echoPressed: true }) // pressed again in the air after leaving
    expect(run.juice.refusedText).toBe(NO_CHARGE_TEXT)
    expect(run.juice.refusedCharge).toBe(true)
    expect(run.juice.refusedJoinedLift).toBe(false)
    expect(run.juice.refusedCue).toBe(ECHO_REFUSED_F)
    for (let i = 0; i < 3; i++) run.step() // fade in
    expect(run.juice.refusedCue).toBe(ECHO_REFUSED_F - 3)
    draw(stateOf(run))
    const p = painter!
    expect(p.refusalCue()?.text).toBe(NO_CHARGE_TEXT)
    expect(rects.some((r) => r.style === INK.refuse && r.w === textWidth(NO_CHARGE_TEXT) + 8 && r.h === 13)).toBe(true)
    expect(rects.some((r) => r.style === INK.steelLight && r.h === 38)).toBe(false)
  })

  it('keeps the bubble inside the view at both edges, at the top edge and at 4:3', () => {
    const run = spendAndLand()
    run.step({ ...IDLE, echoPressed: true })
    for (let i = 0; i < 3; i++) run.step()
    const w = textWidth(NO_CHARGE_TEXT) + 8
    for (const [viewW, camX, x, y] of [[299, 0, 280, 40], [299, 0, 4, 40], [398, 0, 380, 40], [398, 0, 2, 0]] as const) {
      const state = stateOf(run)
      state.player.x = x
      state.player.y = y
      draw(state, viewW, camX)
      const rim = rects.find((r) => r.style === p_palette('4-3').steelLight && r.w === w && r.h === 38)
      expect(rim, `bubble at x=${x}, y=${y} in ${viewW}`).toBeDefined()
      expect(rim!.x).toBeGreaterThanOrEqual(camX + 2)
      expect(rim!.x + rim!.w).toBeLessThanOrEqual(camX + viewW - 2)
      expect(rim!.y, 'bubble top').toBeGreaterThanOrEqual(2)
    }
  })
})

/** The palette the painter holds (INK). */
function p_palette(_level: string): typeof INK {
  return INK
}

describe('one bubble above Pip at a time', () => {
  function coinRun(): Run {
    const run = new Run(MAP)
    for (let i = 0; i < 300 && run.sim.relicCoins.collected === 0; i++) run.step({ ...IDLE, right: true })
    expect(run.sim.relicCoins.collected).toBe(1)
    return run
  }

  it('plays the four bubbles in order through the real steps: refusal, lift sign, flag growth, then the coin cue with its full time', () => {
    const run = coinRun()
    const j = new Juice()
    // The coin is taken: its cue is up first.
    juiceStep(j, { relicTaken: true })
    expect(j.coinCue).toBe(COIN_CUE_F)
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()?.text).toBe('1/3')
    // A refusal (a press in the air): it owns the bubble; the coin cue waits with its time standing still.
    juiceStep(j, { echoPressed: true, echoRefused: true, echoRefusal: 'wall' })
    for (let i = 0; i < 3; i++) juiceStep(j)
    const waiting = j.coinCue
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()).toBeNull()
    expect(painter!.refusalCue()?.text).toBe(NO_ROOM_TEXT)
    for (let i = 0; i < ECHO_REFUSED_F - 3; i++) juiceStep(j)
    expect(j.refusedCue).toBe(0)
    expect(j.coinCue, 'after the refusal the coin cue still has its whole time').toBe(waiting)
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()?.text).toBe('1/3')
    // The flag-growth reason: it owns the bubble next, the coin cue waits again.
    juiceStep(j, { flagGrew: true })
    const waitingGrowth = j.coinCue
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()).toBeNull()
    expect(painter!.grewCue()).not.toBeNull()
    for (let i = 0; i < FLAG_GREW_F; i++) juiceStep(j)
    expect(j.grewCue).toBe(0)
    expect(j.coinCue, 'after the growth reason the coin cue still has its whole time').toBe(waitingGrowth)
    // The lift sign: it owns the bubble next, the coin cue waits again.
    juiceStep(j, { liftSpent: true, onSpentLift: true })
    for (let i = 0; i < 3; i++) juiceStep(j, { onSpentLift: true })
    const waitingLift = j.coinCue
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()).toBeNull()
    expect(rects.some((r) => r.style === INK.steelLight && r.w === 26 && r.h === 29)).toBe(true)
    for (let i = 0; i < LIFT_SPENT_F - 3; i++) juiceStep(j, { onSpentLift: true })
    expect(j.liftSpentCue).toBe(0)
    expect(j.coinCue, 'after the lift sign the coin cue still has its whole time').toBe(waitingLift)
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()?.text).toBe('1/3')
    // Its own full time runs out.
    for (let i = 0; i < COIN_CUE_F; i++) juiceStep(j)
    expect(j.coinCue).toBe(0)
    draw(stateWith(run, j, 0))
    expect(painter!.coinCue()).toBeNull()
  })

  it('ends a joined charge refusal with the lift picture, so it never returns as a red bubble', () => {
    const run = coinRun()
    const j = new Juice()
    juiceStep(j, { echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true, onSpentLift: true })
    expect(j.refusedJoinedLift).toBe(true)
    for (let i = 0; i < LIFT_SPENT_F; i++) juiceStep(j, { onSpentLift: true })
    expect([j.liftSpentCue, j.refusedCue]).toEqual([0, 0])
    draw(stateWith(run, j, 0))
    expect(painter!.refusalCue()).toBeNull()
    expect(rects.some((r) => r.style === INK.refuse)).toBe(false)
  })

  it('the lift picture joins only a charge refusal raised on the lift, not one from the air', () => {
    const run = coinRun()
    const j = new Juice()
    // A charge refusal pressed in the air, faded in, still up when Pip lands on a lift with a spent Echo.
    juiceStep(j, { echoPressed: true, echoRefused: true, echoRefusal: 'charge' })
    for (let i = 0; i < 3; i++) juiceStep(j)
    juiceStep(j, { liftSpent: true, onSpentLift: true })
    expect(j.liftSpentCue).toBe(LIFT_SPENT_F)
    expect(j.refusedJoinedLift).toBe(false)
    draw(stateWith(run, j, 0))
    expect(painter!.refusalCue()?.text).toBe(NO_CHARGE_TEXT)
    expect(rects.some((r) => r.style === INK.refuse && r.w === textWidth(NO_CHARGE_TEXT) + 8 && r.h === 13)).toBe(true)
    expect(rects.some((r) => r.style === INK.steelLight && r.h === 38)).toBe(false)
  })
})
