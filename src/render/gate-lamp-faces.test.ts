// B-1's gate faces (steps 4 and 5): one ghost face per lamp at the gate the room's plate opens,
// filled while that lamp's ghost is out as an Echo and the empty outline while it is in its lamp or
// carried, blinking in its ghost's last second. The states are driven through the real simulation.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { roomEchoLimit } from '../game/echo-rooms.ts'
import { INK } from './art/palette.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'
import { GATE_FACE_GAP, GATE_FACE_H, GATE_FACE_PAD, GATE_FACE_W, gateFaceLooks, gateFacesBox, type GateFaceLook } from './gate-lamp-faces.ts'
import { go, hop, key, playTestB1Moves, playTestB1Steps, playTestB1ToStep5, settle, testB1Step5Moves, TEST_B_1_PROFILE, wait, waitFor, type Move } from '../levels/test/test-b-1.route.ts'
import { LEVEL_ROWS } from '../levels/test/test-b-1.level.ts'

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: string }
const rects: Rect[] = []

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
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

const map = parseLevel(LEVEL_ROWS)
let painter: WorldPainter | null = null

/** The WorldState main.ts hands the painter for this sim. */
function stateOf(sim: SimState): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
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
    juice: new Juice(),
    echoesLeft: sim.echoesLeft,
    echoLimit: roomEchoLimit(sim.rules.echoRooms, sim.echoRoom),
    echoRooms: sim.rules.echoRooms,
    echoFlashF: sim.echoLampFlashF,
    echoRelightF: sim.echoRelightF,
    echoRoom: sim.echoRoom,
    checkpoints: sim.checkpoints,
    lampGhost: sim.lampGhost,
    lampGhosts: sim.lampGhosts,
    lampEchoes: sim.lampEchoes,
  }
}

/** Paint the sim and read each gate face's look off the pixels the painter laid in its box. */
function facesAt(sim: SimState, gateCol: number): GateFaceLook[] {
  painter ??= new WorldPainter(INK)
  rects.length = 0
  const door = sim.switches.doors.find((d) => d.x === gateCol * TILE)
  if (door === undefined) throw new Error(`no door at col ${gateCol}`)
  const count = sim.lampGhosts.length
  const box = gateFacesBox(door, count)
  // A 960x540 view (398 logical px wide) with the gate on screen, 100 px from the left edge.
  painter.draw(context(), 398, door.x - 100, 0, stateOf(sim))
  const looks: GateFaceLook[] = []
  for (let i = 0; i < count; i++) {
    const fx = box.left + GATE_FACE_PAD + i * (GATE_FACE_W + GATE_FACE_GAP)
    const fy = box.top + GATE_FACE_PAD
    const inside = rects.filter((r) => r.x >= fx && r.x < fx + GATE_FACE_W && r.y >= fy && r.y < fy + GATE_FACE_H)
    expect(inside.length, `face ${i} drew pixels`).toBeGreaterThan(0)
    looks.push(inside.some((r) => r.style === INK.echo) ? 'full' : 'spent')
  }
  return looks
}

/**
 * Step 5's moves with the last run to the flag dropped: Pip stays in room 5 past the gate, so the
 * lamps' return (the first ghost expiring while the second is still out) can be watched.
 */
function step5Stay(runTo = 138.9, standAtFarLamp = 0, firstPressF = 6): readonly Move[] {
  return [...testB1Step5Moves(runTo, standAtFarLamp, firstPressF).slice(0, -1), wait(400)]
}

/** Play step 4's first half (the designer's moves up to the shelf's lamp) and return to lamp 106. */
function step4ToCarriedBoth(): readonly Move[] {
  const T = TILE
  return [
    wait(0),
    go(1, 106.4, false),
    settle(108.8),
    wait(0),
    hop(0, { c: 28, sprint: false }),
    (_s, f) => (f < 4 ? key(0) : null),
    hop((s) => (s.player.y + s.player.h < 8 * T + 2 || s.player.x < 109.9 * T ? 1 : 0), { sprint: false }),
    go(1, 113.2, false),
    settle(113.6),
    // Back down to lamp 106: the dark lamp takes the ghost back, so both lamps carry their ghost.
    go(-1, 106.4, false),
    waitFor((s) => s.player.grounded, 120),
  ]
}

describe('B-1 gate faces (steps 4 and 5): one face per lamp, lit while its ghost is out', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('carried/carried at gate 123 shows both faces as empty outlines', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1Steps(sim, 4)
    playTestB1Moves(sim, step4ToCarriedBoth())
    expect(sim.lampGhosts.join(','), 'both ghosts carried').toBe('carried,carried')
    expect(sim.field.echoes.length, 'no Echo left out').toBe(0)
    expect(facesAt(sim, 123)).toEqual(['spent', 'spent'])
  })

  it('step 5 at the operator\'s pace: out/carried and out/out at gate 157; home/out when the first ghost has expired', () => {
    // The operator's pace: the far lamp reached 216 frames after the first ghost was left, the second
    // ghost left 90 frames later — the first is still out when the second goes out.
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    const seen = new Map<string, GateFaceLook[]>()
    playTestB1Moves(sim, step5Stay(135.1, 69, 7), (s) => {
      const lamps = s.lampGhosts.join(',')
      if (!seen.has(lamps)) seen.set(lamps, facesAt(s, 157))
    })
    expect(seen.get('out,carried'), 'out/carried: face 1 lit, face 2 empty').toEqual(['full', 'spent'])
    expect(seen.get('out,out'), 'out/out: both faces lit').toEqual(['full', 'full'])
    // The state the operator met 6 times: the first ghost has expired (lamp 0 home) and the far
    // lamp's ghost is left alone — face 1 empty, face 2 lit, the gate shut.
    const late = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(late)
    const lateSeen = new Map<string, GateFaceLook[]>()
    playTestB1Moves(late, step5Stay(135.1, 130, 7), (s) => {
      const lamps = s.lampGhosts.join(',')
      if (!lateSeen.has(lamps)) lateSeen.set(lamps, facesAt(s, 157))
    })
    expect(lateSeen.get('home,out'), 'home/out: face 1 empty, face 2 lit').toEqual(['spent', 'full'])
    expect(lateSeen.get('home,home'), 'home/home: both faces empty').toEqual(['spent', 'spent'])
    expect(late.switches.doors.find((d) => d.x === 157 * TILE)?.open, 'the gate stays shut').toBe(false)
  })

  it('a face blinks in its ghost\'s last second and is steady before it', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    const looksByFrame: { life: number; looks: GateFaceLook[] }[] = []
    playTestB1Moves(sim, step5Stay(), (s) => {
      const echo = s.lampEchoes[0] ?? null
      if (s.lampGhosts[0] !== 'out' || echo === null) return
      looksByFrame.push({ life: echo.life, looks: gateFaceLooks(s.lampGhosts, s.lampEchoes, s.lampGhosts.length) })
    })
    const steady = looksByFrame.filter((r) => r.life > 60)
    expect(steady.length, 'frames before the last second were read').toBeGreaterThan(10)
    expect(steady.every((r) => r.looks[0] === 'full'), 'steady full before the last second').toBe(true)
    const last = looksByFrame.filter((r) => r.life <= 60)
    expect(last.length, 'the last second was read').toBeGreaterThan(30)
    expect(last.some((r) => r.looks[0] === 'spent'), 'blinks to the outline in the last second').toBe(true)
    expect(last.some((r) => r.looks[0] === 'full'), 'and back to the filled face').toBe(true)
    // The face follows the Echo's own blink: the outline on the frames the Echo is hidden.
    for (const r of last) expect(r.looks[0], `life ${r.life}`).toBe(Math.floor(r.life / 4) % 2 === 0 ? 'spent' : 'full')
  })

  it('the plate stands over the gate, clear of the door and the room sign at col 126', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    const door = sim.switches.doors.find((d) => d.x === 123 * TILE)!
    const box = gateFacesBox(door, 2)
    expect(box.top + box.h, 'above the top of the door').toBeLessThanOrEqual(door.y)
    expect(box.left, 'centred on the gate').toBe(Math.round(door.x + door.w / 2 - box.w / 2))
    expect(box.left + box.w, 'left of the sign board at col 126 (2002..2046)').toBeLessThan(2002)
  })
})
