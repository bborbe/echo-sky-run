// B-1's gate faces (steps 4 and 5) and the Echo timer ring, read through the real painter's pixels:
// one ghost face per lamp at the gate the room's plate opens. Both faces stay lit while every lamp of
// the room is out (the gate open or opening) and blink together in the last second of the longest-
// living ghost; before that each face follows its own lamp and blinks with its own ghost; an
// empty/lit pair only ever means the gate is shut. The states are driven through the real simulation.

import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { roomEchoLimit } from '../game/echo-rooms.ts'
import { INK } from './art/palette.ts'
import { RING_SIZE } from './art/fx.ts'
import { Juice } from './juice.ts'
import { Pixels, installPixelCanvas } from './pixel-canvas.ts'
import { WorldPainter, type WorldState } from './world.ts'
import { GATE_FACE_GAP, GATE_FACE_H, GATE_FACE_PAD, GATE_FACE_W, gateFaceLooks, gateFacesBox, type GateFaceLook } from './gate-lamp-faces.ts'
import { go, hop, key, playTestB1Moves, playTestB1Steps, playTestB1ToStep5, settle, testB1Step5Moves, TEST_B_1_PROFILE, wait, waitFor, type Move } from '../levels/test/test-b-1.route.ts'
import { LEVEL_ROWS } from '../levels/test/test-b-1.level.ts'

const map = parseLevel(LEVEL_ROWS)
const VIEW_W = 398
const VIEW_H = 224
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

/** Paint the sim with the camera on the gate (the gate 100 px from the left edge) and read each face's look off the pixels. */
function facesAt(sim: SimState, gateCol: number): GateFaceLook[] {
  painter ??= new WorldPainter(INK)
  const door = sim.switches.doors.find((d) => d.x === gateCol * TILE)
  if (door === undefined) throw new Error(`no door at col ${gateCol}`)
  const count = sim.lampGhosts.length
  const box = gateFacesBox(door, count)
  const camX = door.x - 100
  const px = new Pixels(VIEW_W, VIEW_H)
  painter.draw(px.ctx, VIEW_W, camX, 0, stateOf(sim))
  const looks: GateFaceLook[] = []
  for (let i = 0; i < count; i++) {
    const fx = box.left + GATE_FACE_PAD + i * (GATE_FACE_W + GATE_FACE_GAP)
    const fy = box.top + GATE_FACE_PAD
    let lit = false
    for (let y = fy; y < fy + GATE_FACE_H && !lit; y++) {
      for (let x = fx; x < fx + GATE_FACE_W; x++) {
        if (px.at(x - camX, y) === INK.echo) {
          lit = true
          break
        }
      }
    }
    looks.push(lit ? 'full' : 'spent')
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

const gate157 = (s: SimState): boolean => s.switches.doors.find((d) => d.x === 157 * TILE)?.open === true

describe('B-1 gate faces (steps 4 and 5): one face per lamp, lit while its ghost is out', () => {
  beforeAll(() => {
    installPixelCanvas()
  })

  it('carried/carried at gate 123 shows both faces as empty outlines', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1Steps(sim, 4)
    playTestB1Moves(sim, step4ToCarriedBoth())
    expect(sim.lampGhosts.join(','), 'both ghosts carried').toBe('carried,carried')
    expect(sim.field.echoes.length, 'no Echo left out').toBe(0)
    expect(facesAt(sim, 123)).toEqual(['spent', 'spent'])
  })

  it('step 5: out/carried, out/out and home/out at gate 157', () => {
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
    expect(gate157(late), 'the gate stays shut').toBe(false)
  })

  it('both lamps out: both faces stay lit until the last living ghost is gone, blink in its last second, then go empty', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    const rows: { lamps: string; looks: GateFaceLook[]; longest: number; gate: boolean; echoes: number }[] = []
    let wasOutOut = false
    playTestB1Moves(sim, step5Stay(135.1, 69, 7), (s) => {
      if (s.lampGhosts.join(',') === 'out,out') wasOutOut = true
      if (!wasOutOut) return
      let longest = 0
      for (const e of s.field.echoes) if (e.life > longest) longest = e.life
      rows.push({ lamps: s.lampGhosts.join(','), looks: facesAt(s, 157), longest, gate: gate157(s), echoes: s.field.echoes.length })
    })
    expect(rows.length, 'frames with both lamps out were read').toBeGreaterThan(100)
    // The first ghost has faded (its Echo gone) and the second still lives: both faces stay lit.
    const faded = rows.filter((r) => r.echoes === 1 && r.longest > 60)
    expect(faded.length, 'the first ghost faded with the second still out').toBeGreaterThan(20)
    expect(faded.every((r) => r.looks.join() === 'full,full'), 'both lit while the second ghost lives').toBe(true)
    expect(faded.every((r) => r.gate), 'the gate is open while the second ghost lives').toBe(true)
    // The last second of the longest-living ghost: both faces blink together on its cadence.
    const last = rows.filter((r) => r.longest > 0 && r.longest <= 60)
    expect(last.length, 'the last second was read').toBeGreaterThan(30)
    for (const r of last) {
      const hidden = Math.floor(r.longest / 4) % 2 === 0
      expect(r.looks.join(), `longest ${r.longest}`).toBe(hidden ? 'spent,spent' : 'full,full')
    }
    expect(last.some((r) => r.looks.join() === 'spent,spent'), 'blinks to the outline').toBe(true)
    expect(last.some((r) => r.looks.join() === 'full,full'), 'and back to the filled faces').toBe(true)
    expect(last.every((r) => r.gate), 'the gate stays open through the last second').toBe(true)
    // After the last ghost is gone: both faces empty and the gate shut (the door shuts a frame or two
    // after the lamp comes home, the beetle's fold).
    const after = rows.filter((r) => r.longest === 0)
    expect(after.length, 'frames after the last ghost').toBeGreaterThan(0)
    expect(after.every((r) => r.looks.join() === 'spent,spent'), 'both faces empty once no ghost lives').toBe(true)
    expect(after[after.length - 1]!.gate, 'the gate is shut once no ghost lives').toBe(false)
    const shutAfter = after.findIndex((r) => !r.gate)
    expect(shutAfter, 'the gate shuts at once (the beetle folds)').toBeGreaterThanOrEqual(0)
    expect(shutAfter, 'the gate shuts within a few frames').toBeLessThanOrEqual(3)
  })

  it('one ghost out and one carried: the face blinks with its own ghost, not the other lamp\'s', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    const rows: { looks: GateFaceLook[]; life: number }[] = []
    playTestB1Moves(sim, step5Stay(135.1, 130, 7), (s) => {
      if (s.lampGhosts.join(',') !== 'out,carried') return
      const e = s.lampEchoes[0] ?? null
      if (e === null || e.life > 60 || e.life <= 0) return
      rows.push({ looks: facesAt(s, 157), life: e.life })
    })
    expect(rows.length, 'the last second of the out ghost was read').toBeGreaterThan(30)
    for (const r of rows) {
      expect(r.looks[1], 'the carried lamp stays empty').toBe('spent')
      expect(r.looks[0], `life ${r.life}`).toBe(Math.floor(r.life / 4) % 2 === 0 ? 'spent' : 'full')
    }
    expect(rows.some((r) => r.looks[0] === 'spent'), 'face 1 blinks to the outline').toBe(true)
    expect(rows.some((r) => r.looks[0] === 'full'), 'and back').toBe(true)
  })

  it('a lit pair only ever means every lamp is out; an empty/lit pair only ever means the gate is shut', () => {
    const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
    playTestB1ToStep5(sim)
    playTestB1Moves(sim, step5Stay(135.1, 69, 7), (s) => {
      const lamps = s.lampGhosts
      const looks = gateFaceLooks(lamps, s.lampEchoes, lamps.length)
      const bothLit = looks.every((l) => l === 'full')
      if (bothLit) expect(lamps.every((g) => g === 'out'), 'a lit pair means every lamp out').toBe(true)
      if (!lamps.every((g) => g === 'out')) expect(bothLit, 'not every lamp out: never both lit').toBe(false)
    })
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

describe('the Echo timer ring through the painter', () => {
  beforeAll(() => {
    installPixelCanvas()
  })
  const MAP = parseLevel(['................', '................', '................', '................', 'S..............F', '################'])
  const ECHO = { x: 96, y: 48, w: 32, h: 4 }

  /** Paint one Echo and count the bright (lit) ring pixels above it. */
  function ringLit(echo: { life: number; maxLife?: number; ringLife?: number }): number {
    painter ??= new WorldPainter(INK)
    const sim = createSim(MAP)
    const px = new Pixels(MAP.cols * TILE, MAP.rows * TILE)
    painter.draw(px.ctx, px.wide, 0, 0, {
      ...stateOf(sim),
      echoes: [{ ...ECHO, prevX: ECHO.x, prevY: ECHO.y, ...echo }],
    } as WorldState)
    // The ring sits just above the ghost: a 13 x 13 clock face at (x + (32 - 13) / 2, gy - 14).
    let n = 0
    for (let y = ECHO.y - 32; y < ECHO.y - 14; y++) {
      for (let x = ECHO.x; x < ECHO.x + ECHO.w; x++) if (px.at(x, y) === INK.echoRim) n++
    }
    return n
  }

  it('a lamp ghost with 330 frames empties its ring over 330, not over 240', () => {
    const at120 = ringLit({ life: 120, maxLife: 240 })
    const at165 = ringLit({ life: 165, maxLife: 240 })
    expect(at165, 'a normal Echo at 165 has more of the ring lit than at 120').toBeGreaterThan(at120)
    // A 330 f lamp ghost at 165 is half spent: the same ring as a 240 f Echo at 120.
    expect(ringLit({ life: 165, maxLife: 330, ringLife: 330 }), 'the 330 ghost at half life').toBe(at120)
  })

  it('a normal 360-frame Echo (lifetime assist, 1-S) keeps the shipped ring', () => {
    const full = ringLit({ life: 240, maxLife: 240 })
    // At life 300 the shipped ring is still full (300 / 240 clamps to 1); over its own 360 it would be 7/8.
    expect(ringLit({ life: 300, maxLife: 360 }), 'a 360 Echo at 300 keeps the full shipped ring').toBe(full)
    expect(ringLit({ life: 300, maxLife: 360, ringLife: 360 }), 'over 360 it would differ').not.toBe(full)
  })

  it('RING_SIZE stays the 13 px clock face the ring count reads', () => {
    expect(RING_SIZE).toBe(13)
  })
})
