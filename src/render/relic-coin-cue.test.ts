// The Relic Coin cue above Pip and the spent-Echo sign on a lift: what the painter draws, read off
// the canvas calls it hands out.
import { beforeAll, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { textWidth } from './art/font.ts'
import { COIN_CUE_F, ECHO_REFUSED_F, Juice, LIFT_SPENT_F, NO_CHARGE_TEXT, type StepFacts } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
const rects: Rect[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number): void => {
      rects.push({ x, y, w, h, style: String(target.fillStyle) })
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

function stateOf(juice: Juice, relicFound: number | undefined, player?: { x: number; y: number }): WorldState {
  const sim = createSim(MAP)
  // Drive the real step to the first coin, so the count comes from the simulation itself.
  if (relicFound !== undefined) {
    for (let i = 0; i < 300 && sim.relicCoins.collected === 0; i++) stepSim(sim, { ...NO_INPUT, right: true } as SimInput)
    if (sim.relicCoins.collected === 0) throw new Error('the first coin was not reached')
  }
  if (player !== undefined) {
    sim.player.x = player.x
    sim.player.y = player.y
    sim.player.grounded = true
  }
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: [],
    enemies: [],
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    relicCoins: sim.relicCoins,
    relicFound,
    frames: 0,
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
    juice,
  }
}

function draw(state: WorldState, viewW = 398, camX = 0): WorldPainter {
  painter ??= new WorldPainter(INK)
  rects.length = 0
  painter.draw(context(), viewW, camX, 0, state)
  return painter
}

beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
  }
})

describe('the Relic Coin cue at Pip', () => {
  it('shows the coin taken and the level count after the real step that took it', () => {
    const juice = new Juice()
    juice.observe(facts({ relicTaken: true }))
    const p = draw(stateOf(juice, 0))
    expect(p.coinCue()?.text).toBe('1/3')
  })

  it('counts a coin already found in an earlier run: the save and this run, the larger wins', () => {
    const juice = new Juice()
    juice.observe(facts({ relicTaken: true }))
    const p = draw(stateOf(juice, 2))
    expect(p.coinCue()?.text).toBe('2/3')
  })

  it('draws nothing once its moment has run out', () => {
    const juice = new Juice()
    juice.observe(facts({ relicTaken: true }))
    for (let i = 0; i < COIN_CUE_F; i++) {
      juice.tick()
    }
    const p = draw(stateOf(juice, 0))
    expect(p.coinCue()).toBeNull()
  })

  it('stays inside the view at the right edge and at 4:3', () => {
    const juice = new Juice()
    juice.observe(facts({ relicTaken: true }))
    // A 4:3 view (299 px wide) with Pip at its right edge.
    const state = stateOf(juice, 0, { x: 280, y: 40 })
    const p = draw(state, 299, 0)
    const box = p.coinCue()!
    expect(box.x).toBeGreaterThanOrEqual(2)
    expect(box.x + box.w).toBeLessThanOrEqual(299 - 2)
  })
})

describe('the spent-Echo sign on a lift', () => {
  // Pip on the piston head at rest (the head's top is y 32; small Pip is 14 tall).
  const ON_LIFT = { x: 11 * 16, y: 18 }

  it('shows the picture alone on a landing: empty ghost outline with its eyes, arrow, ground line, no red', () => {
    const juice = new Juice()
    juice.observe(facts({ liftSpent: true }))
    draw(stateOf(juice, undefined, ON_LIFT))
    // The calm steel rim, not the refusal red.
    const rim = rects.find((r) => r.style === INK.steelLight && r.w === 26 && r.h === 29)
    expect(rim, 'the 26x29 picture bubble with a steel rim').toBeDefined()
    expect(rects.some((r) => r.style === INK.refuse), 'no red in the sign').toBe(false)
    // The two eyes of the spent ghost, in its deep cyan outline.
    const eyes = rects.filter((r) => r.style === INK.echoDeep)
    expect(eyes.length).toBeGreaterThan(20)
    // The ground line: a 16 px cream line under the arrow.
    const ground = rects.find((r) => r.style === INK.cream && r.w === 16 && r.h === 1)
    expect(ground).toBeDefined()
    // The arrow: a 5 px head, well apart from the ground line.
    const head = rects.find((r) => r.style === INK.cream && r.w === 5 && r.h === 1)
    expect(head).toBeDefined()
    expect(ground!.y - (head!.y + 2)).toBeGreaterThanOrEqual(2)
  })

  it('shows with the refusal words under the picture on the press, and the words are the same as off a lift', () => {
    const juice = new Juice()
    juice.observe(facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true }))
    draw(stateOf(juice, undefined, ON_LIFT))
    const w = textWidth(NO_CHARGE_TEXT) + 8
    expect(rects.some((r) => r.style === INK.steelLight && r.w === w && r.h === 38), 'one bubble, picture over words').toBe(true)
    expect(juice.refusedText).toBe(NO_CHARGE_TEXT)
    expect(juice.refusedCue).toBe(ECHO_REFUSED_F)
  })

  it('keeps the bubble inside the view at both edges and at 4:3', () => {
    const juice = new Juice()
    juice.observe(facts({ echoPressed: true, echoRefused: true, echoRefusal: 'charge', liftSpent: true }))
    const w = textWidth(NO_CHARGE_TEXT) + 8
    for (const [viewW, camX, x] of [[299, 0, 280], [299, 0, 4], [398, 0, 380], [398, 0, 2]] as const) {
      draw(stateOf(juice, undefined, { x, y: 18 }), viewW, camX)
      const rim = rects.find((r) => r.style === INK.steelLight && r.w === w && r.h === 38)
      expect(rim, `bubble at x=${x} in ${viewW}`).toBeDefined()
      expect(rim!.x).toBeGreaterThanOrEqual(camX + 2)
      expect(rim!.x + rim!.w).toBeLessThanOrEqual(camX + viewW - 2)
    }
  })

  it('is gone after its moment: it does not stay for as long as he stands on the lift', () => {
    const juice = new Juice()
    juice.observe(facts({ liftSpent: true }))
    for (let i = 0; i < LIFT_SPENT_F; i++) juice.tick()
    draw(stateOf(juice, undefined, ON_LIFT))
    expect(rects.some((r) => r.style === INK.steelLight && r.w === 26 && r.h === 29)).toBe(false)
  })
})
