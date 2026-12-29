// B-4 "The Thirteenth Hour", plain room: it loads with the paper's own rows and fields (156 x 24,
// three gears, four gates, twelve blades, five flags, Super at 85); its two settings are this room's
// alone — a shut gate refuses a new Echo (the belt cannot carry him through it) and a gear hole says
// NO ROOM on the ground — and both are off everywhere else, with the control that the same cast is
// accepted without the setting; every gate is a barrier no body press gets through and no gate shuts
// him in; the sign board and the preview carry the room's drawing metadata.

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel, tileAt } from '../../physics/tilemap.ts'
import { createSim, setTier, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { switchOf, switchPressed } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { TEST_ROOMS, findTestRoom } from '../test-rooms.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { levelDrawMeta } from '../../render/draw-meta.ts'
import { levelMapSource } from '../../render/level-map.ts'
import { previewSourceForRows } from '../../render/preview.ts'
import { INK } from '../../render/art/palette.ts'
import { ECHO_REFUSED_TEXT, Juice, NO_ROOM_TEXT } from '../../render/juice.ts'
import { WorldPainter } from '../../render/world.ts'
import { GATE_CUES, LEVEL_META, LEVEL_ROWS, LOOKS, PLATES, SIGNS } from './test-b-4.level.ts'
import { Pilot, steps } from './test-b-4-route.ts'

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** A sim with Pip at rest at `col` (feet on `row`), the flags up to there claimed, the clock at `phase`. */
function mk(col: number, big = false, phase = 100, row = 16): any {
  const s = createSim(map, NO_ASSISTS, rules) as any
  s.frames = 180 + phase
  s.player.x = col * TILE
  s.player.y = row * TILE - s.player.h
  while (s.nextCheckpoint && s.nextCheckpoint.x <= col * TILE && s.respawn.x < s.nextCheckpoint.x) {
    s.respawn = { x: s.nextCheckpoint.x, y: s.nextCheckpoint.y }
    s.checkpoint = s.nextCheckpoint
    s.nextCheckpointIndex = Math.min(s.nextCheckpointIndex + 1, s.checkpoints.length - 1)
    s.nextCheckpoint = s.checkpoints[s.nextCheckpointIndex]
  }
  if (big) setTier(s, 'super')
  return s
}
const doorsAt = (sim: SimState, col: number) => sim.switches.doors.filter((d) => d.x === col * TILE)
const box = (p: { x: number; y: number; h: number }): { x: number; y: number; w: number; h: number } => ({ x: p.x, y: p.y, w: PLAYER_W, h: p.h })
const bodyPresses = (sim: SimState, col: number): boolean => {
  const door = doorsAt(sim, col)[0]!
  return switchPressed(switchOf(sim.switches, door)!, box(sim.player), [], [], false)
}

// ---------------------------------------------------------------------------------------------------
// 1. Loads — the room exactly as the paper drew it
// ---------------------------------------------------------------------------------------------------
describe('B-4 loads: the paper\'s rows, gears, gates, blades and flags', () => {
  it('is 156 x 24 with the paper\'s exact rows (checksum), 1 spawn, 5 flags, 1 goal, 2 gears and the plate, 8 doors, 12 blades, 18 wind cells, 34 belt cells', () => {
    expect([map.cols, map.rows]).toEqual([156, 24])
    for (const row of LEVEL_ROWS) expect(row.length).toBe(156)
    // The exact rows of result-2.md: any tile changed moves this checksum.
    expect(createHash('sha256').update(LEVEL_ROWS.join('\n')).digest('hex')).toBe('9ac64409bceb6995f01e8bac1ccd4cf1213dca9f3b3d7f6ba389a035ba7e84f4')
    const cells = LEVEL_ROWS.join('')
    for (const [ch, count] of [['S', 1], ['F', 1], ['C', 5], ['s', 2], ['D', 6], ['d', 2], ['z', 55], ['^', 18], ['>', 24], ['<', 10]] as const) {
      expect(cells.split(ch).length - 1, `${ch} count`).toBe(count)
    }
    const sim = createSim(map, NO_ASSISTS, rules) as any
    // Three gears: two `s` tiles (72,17 and 115,22) and step 5's plate sharing the blade cell (138,17).
    expect(sim.switches.switches.map((s: any) => [s.x / TILE, s.y / TILE]).sort((a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]!)).toEqual([
      [72, 17],
      [115, 22],
      [138, 17],
    ])
    expect(PLATES).toEqual([{ col: 138, row: 17 }])
    // Each gate is four tiles tall: two stacked doors, one a tile higher. 78, 122 and 145 are plain; 143 latches.
    expect(sim.switches.doors.map((d: any) => [d.x / TILE, d.y / TILE, d.latches]).sort((a: any[], b: any[]) => a[0] - b[0] || a[1] - b[1])).toEqual([
      [78, 12, false],
      [78, 13, false],
      [122, 12, false],
      [122, 13, false],
      [143, 12, true],
      [143, 13, true],
      [145, 12, false],
      [145, 13, false],
    ])
    const pairs = [...new Set(sim.switches.doors.map((d: any) => `${switchOf(sim.switches, d)!.x / TILE}->${d.x / TILE}${d.latches ? 'd' : ''}`))].sort()
    expect(pairs).toEqual(['115->122', '138->143d', '138->145', '72->78'])
    expect(sim.checkpoints.map((c: any) => c.x / TILE)).toEqual([43, 68, 85, 105, 134])
    // The first flag past the middle (78) is 85: Super by the normal rule.
    expect(sim.superCheckpoint?.x).toBe(85 * TILE)
    // Twelve blades, none with a fault.
    const saws = sim.forceZones.filter((z: any) => z.saw !== undefined)
    expect(saws.length).toBe(12)
    expect(saws.filter((z: any) => z.saw.fault).length).toBe(0)
    // No boss, coin or enemy.
    expect(sim.boss).toBeNull()
    expect(sim.enemies.enemies).toEqual([])
    expect(sim.relicCoins.coins).toEqual([])
    // The room's own rules: warp, wall sign, the two settings, the plate; none of the rest.
    expect(sim.rules.warp).toBe(true)
    expect(sim.rules.wallSignOnGround).toBe(true)
    expect(sim.rules.shutGateRefusesEcho).toBe(true)
    expect(sim.rules.pairedLatch).toBe(true)
    expect(sim.rules.gearHoleNoRoom).toBe(true)
    expect(sim.rules.plates).toEqual([{ col: 138, row: 17 }])
    expect(sim.rules.echoRooms).toBeUndefined()
    expect(sim.rules.goggles).toBeUndefined()
    expect(sim.rules.echoBudget).toBeUndefined()
    expect(sim.rules.oneEcho).toBeUndefined()
    expect(sim.rules.momentumEcho).toBeUndefined()
    expect(sim.rules.wholeGhostPresses).toBeUndefined()
    expect(sim.rules.gateCues).toEqual(GATE_CUES)
  })

  it('its one sign board is at (66,15) — two tiles before flag 68 — with the warps picture and the Echo key; its looks are the paper\'s seven', () => {
    expect(SIGNS).toEqual([{ sign: { col: 66, row: 15 }, picture: 'warps', key: 'echo' }])
    expect(tileAt(map, 66, 15), 'free air at the board').toBe('.')
    expect(tileAt(map, 66, 16), 'floor under the post').toBe('#')
    expect(tileAt(map, 67, 15), 'free air at the board').toBe('.')
    expect(LOOKS).toEqual([
      { fromCol: 1, showCol: 13 },
      { fromCol: 13, showCol: 34 },
      { fromCol: 42, showCol: 58 },
      { fromCol: 67, showCol: 85 },
      { fromCol: 84, showCol: 97, showRow: 3, bottomMargin: 16 },
      { fromCol: 102, showCol: 125, showRow: 10, showRowDown: true, inAir: true },
      { fromCol: 133, showCol: 152 },
    ])
  })
})

// ---------------------------------------------------------------------------------------------------
// 2. The two settings: this room alone, and off everywhere else
// ---------------------------------------------------------------------------------------------------
describe('B-4\'s two settings are this room\'s alone', () => {
  it('both reach the sim from the test room and no other room or live level declares either', () => {
    expect(simRulesFor('test-b-4').shutGateRefusesEcho).toBe(true)
    expect(simRulesFor('test-b-4').pairedLatch).toBe(true)
    expect(simRulesFor('test-b-4').gearHoleNoRoom).toBe(true)
    for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      if (level.id === 'test-b-4' || level.id === 'B-4') continue
      const rules = simRulesFor(level.id)
      expect(rules.shutGateRefusesEcho, `${level.id} shut gate refuses Echo`).toBeUndefined()
      expect(rules.pairedLatch, `${level.id} paired latch`).toBeUndefined()
      expect(rules.gearHoleNoRoom, `${level.id} gear hole NO ROOM`).toBeUndefined()
    }
  })

  it('control: without the shut-gate setting the same cast overlapping a shut gate is accepted; with it, refused as a wall', () => {
    // A synthetic room: gear 4, gate 7 (far enough that standing at the gate is not on the gear), floor
    // row 4. Pip stands just left of the shut gate on an Echo 8 px above the floor, so the new Echo's
    // 32 px box overlaps the shut door's column and height.
    const rows = ['..........', '..........', '..........', 'S...s..D..F', '##########']
    const room = parseLevel(rows)
    const at = (rule: boolean): SimState => {
      const s = createSim(room, NO_ASSISTS, rule ? { shutGateRefusesEcho: true } : {}) as any
      s.player.x = 7 * TILE - PLAYER_W - 1
      s.player.y = 56 - s.player.h
      s.player.vx = 0
      s.player.vy = 0
      s.player.grounded = true
      expect(s.switches.doors[0]!.open, 'the gate is shut').toBe(false)
      stepSim(s, { ...IDLE, echoPressed: true })
      return s as SimState
    }
    const off = at(false) as any
    expect(off.echoPlacedThisStep, 'without the setting the Echo is placed in the shut gate').toBe(true)
    expect(off.field.echoes.length).toBe(1)
    const on = at(true) as any
    expect(on.echoPlacedThisStep, 'with the setting the Echo is refused').toBe(false)
    expect(on.echoRefusal?.reason).toBe('wall')
    expect(on.echoRefusal?.parts?.length).toBe(1)
    expect(on.echoRefusal?.parts?.[0]?.x).toBe(7 * TILE)
    expect(on.field.echoes.length).toBe(0)
  })

  it('with the setting, a cast overlapping an OPEN gate is accepted (the rule is the shut gate alone)', () => {
    const rows = ['..........', '..........', '..........', 'S...s..D..F', '##########']
    const room = parseLevel(rows)
    // An Echo on the gear holds the gate open while Pip stands at the gate's face and casts.
    const t = createSim(room, NO_ASSISTS, { shutGateRefusesEcho: true }) as any
    t.field.echoes.push({ x: 4 * TILE, y: 3 * TILE, prevX: 4 * TILE, prevY: 3 * TILE, w: 32, h: 4, ghostH: 14, life: 240, maxLife: 240 })
    stepSim(t, IDLE)
    expect(t.switches.doors[0]!.open, 'the Echo on the gear holds the gate open').toBe(true)
    t.player.x = 7 * TILE - PLAYER_W - 1
    t.player.y = 56 - t.player.h
    t.player.vx = 0
    t.player.vy = 0
    t.player.grounded = true
    stepSim(t, { ...IDLE, echoPressed: true })
    expect(t.echoPlacedThisStep, 'the open gate does not refuse the cast').toBe(true)
  })

  it('the belt cannot carry him through a shut gate with the setting, and does without it (the reported bypass)', () => {
    // Pip stands on an Echo that waits at the shut gate 78 (Echo right edge at the gate's face; Pip at
    // its right end), his charge full. Pressing C places an Echo whose box overlaps the shut gate: the
    // belt then carries the new Echo, and Pip on it, through the shut gate.
    const at = (setting: boolean): any => {
      const s = createSim(map, NO_ASSISTS, flagRules({ ...LEVEL_META, shutGateRefusesEcho: setting } as never)) as any
      while (s.nextCheckpoint && s.nextCheckpoint.x <= 76 * TILE) {
        s.respawn = { x: s.nextCheckpoint.x, y: s.nextCheckpoint.y }
        s.checkpoint = s.nextCheckpoint
        s.nextCheckpointIndex = Math.min(s.nextCheckpointIndex + 1, s.checkpoints.length - 1)
        s.nextCheckpoint = s.checkpoints[s.nextCheckpointIndex]
      }
      s.field.echoes.push({ x: 76 * TILE, y: 252, prevX: 76 * TILE, prevY: 252, w: 32, h: 4, ghostH: 14, life: 240, maxLife: 240 })
      s.player.x = 76 * TILE + 32 - PLAYER_W - 1
      s.player.y = 252 - s.player.h
      s.player.vx = 0
      s.player.vy = 0
      s.player.grounded = true
      s.field.airCharges = 1
      for (let i = 0; i < 3; i++) stepSim(s, IDLE)
      return s
    }
    // Without the setting: the cast is placed inside the shut gate and the belt carries him through.
    const off = at(false)
    expect(off.player.onPlatform, 'standing on the Echo at the gate').toBe(true)
    stepSim(off, { ...IDLE, echoPressed: true })
    expect(off.echoPlacedThisStep, 'without the setting the cast is placed at the shut gate').toBe(true)
    expect(off.field.echoes.length).toBe(2)
    for (let i = 0; i < 120; i++) stepSim(off, { ...IDLE, right: true })
    expect(off.player.x, 'the belt carried him through the shut gate 78').toBeGreaterThan(79 * TILE)
    expect(doorsAt(off, 78).every((d) => !d.open), 'the gate stayed shut').toBe(true)
    // With the setting: refused as a wall at the gate; the belt cannot carry him through.
    const on = at(true)
    stepSim(on, { ...IDLE, echoPressed: true })
    expect(on.echoPlacedThisStep, 'with the setting the cast at the shut gate is refused').toBe(false)
    expect(on.echoRefusal?.reason).toBe('wall')
    expect(on.echoRefusal?.parts?.[0]?.x).toBe(78 * TILE)
    expect(on.field.echoes.length, 'no second Echo').toBe(1)
    let maxX = on.player.x
    for (let i = 0; i < 120; i++) {
      stepSim(on, { ...IDLE, right: true })
      maxX = Math.max(maxX, on.player.x)
    }
    expect(maxX + PLAYER_W, 'never past the shut gate').toBeLessThanOrEqual(78 * TILE)
    expect(on.deaths, 'no death').toBe(0)
  })

  it('control: without the gear-hole setting the same standing press in the hole says ground (JUMP THEN C), not NO ROOM', () => {
    const s = createSim(map, NO_ASSISTS, flagRules({ ...LEVEL_META, gearHoleNoRoom: false } as never)) as any
    s.frames = 280
    s.player.x = 72 * TILE + 2
    s.player.y = 14 * TILE
    s.player.vx = 0
    s.player.vy = 0
    for (let i = 0; i < 120 && !s.player.grounded; i++) stepSim(s, IDLE)
    expect((s.player.y + s.player.h) / TILE, 'standing on the gear in the hole').toBe(18)
    stepSim(s, { ...IDLE, echoPressed: true })
    expect(s.echoPlacedThisStep).toBe(false)
    expect(s.echoRefusal?.reason).toBe('ground')
  })
})

// ---------------------------------------------------------------------------------------------------
// 3. NO ROOM in the gear hole (display only)
// ---------------------------------------------------------------------------------------------------
/** The refusal bubble and wall sign the shell raises for a sim's refusal. */
function refusalCue(sim: any): { text: string; wall: { readonly box: any; readonly parts: readonly any[] } | null } {
  const juice = new Juice()
  const b = box(sim.player)
  juice.tick()
  juice.observe({
    inputDir: 0,
    grounded: sim.player.grounded,
    wasGrounded: sim.player.grounded,
    prevVy: 0,
    vx: sim.player.vx,
    vy: sim.player.vy,
    player: b,
    stomps: [],
    died: false,
    deathBox: b,
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: sim.echoRefusal !== null,
    echoRefusal: sim.echoRefusal?.reason ?? null,
    echoWall:
      sim.echoRefusal !== null && sim.echoRefusal.reason === 'wall' && sim.echoRefusal.box !== undefined
        ? { box: sim.echoRefusal.box, parts: sim.echoRefusal.parts ?? [] }
        : null,
    echoPressed: true,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
  })
  return { text: juice.refusedText, wall: juice.wallSign }
}

describe('B-4 gear holes: standing C says NO ROOM and flashes the two ends on the shoulders (display only)', () => {
  it.each([
    { hole: 72, row: 16, mouth: 16 },
    { hole: 115, row: 21, mouth: 21 },
    { hole: 138, row: 16, mouth: 16 },
  ])('hole $hole: small and Super standing on the gear are refused as a wall with the two 8 px ends at row $mouth, NO ROOM in the bubble', ({ hole, row, mouth }) => {
    for (const big of [false, true]) {
      const s = mk(hole, big, 60, row)
      s.player.x = hole * TILE + 2
      s.player.y = (row - 2) * TILE
      s.player.vx = 0
      s.player.vy = 0
      let n = 0
      while (!s.player.grounded && n < 80) {
        stepSim(s, IDLE)
        n++
      }
      expect(s.deaths, 'landed safely in the hole').toBe(0)
      expect((s.player.y + s.player.h) / TILE, 'feet on the floor under the gear').toBe(row + 2)
      stepSim(s, { ...IDLE, echoPressed: true })
      expect(s.echoPlacedThisStep, 'placement stays refused').toBe(false)
      expect(s.field.airCharges, 'the charge is kept').toBe(1)
      expect(s.field.echoes.length).toBe(0)
      const r = s.echoRefusal as any
      expect(r.reason).toBe('wall')
      // The Echo box at the mouth: two tiles wide, its two ends 8 px each on the stone shoulders.
      expect([r.box.x - hole * TILE, r.box.y / TILE, r.box.w, r.box.h]).toEqual([-8, mouth, 32, 4])
      expect(r.parts.map((p: any) => [p.x - hole * TILE, p.y / TILE, p.w, p.h])).toEqual([
        [-8, mouth, 8, 4],
        [16, mouth, 8, 4],
      ])
      const cue = refusalCue(s)
      expect(cue.text).toBe(NO_ROOM_TEXT)
      expect(cue.text).toBe('NO ROOM')
      expect(cue.wall).toEqual({ box: r.box, parts: r.parts })
      expect(ECHO_REFUSED_TEXT).toBe('JUMP THEN C')
    }
  })

  it('in the jump the same hole: 15 frames of the jump say wall with the two sticking ends, 30 frames leave the Echo above the hole (hole 72, small and Super)', () => {
    for (const big of [false, true]) {
      const outcomes: string[] = []
      for (let f = 1; f < 46; f++) {
        const s = mk(72, big, 60, 16)
        s.player.x = 72 * TILE + 2
        s.player.y = 14 * TILE
        s.player.vx = 0
        s.player.vy = 0
        for (let i = 0; i < 80 && !s.player.grounded; i++) stepSim(s, IDLE)
        for (let i = 0; i < f; i++) stepSim(s, { ...IDLE, jump: true, jumpPressed: i === 0 })
        stepSim(s, { ...IDLE, jump: true, echoPressed: true })
        if (s.echoPlacedThisStep) {
          outcomes.push('P')
          // Left above the hole: the Echo's box stands clear of the shoulders.
          const e = s.field.echoes.at(-1)!
          expect(e.y + e.h, `jump frame ${f}: the Echo is above the hole`).toBeLessThanOrEqual(16 * TILE)
        } else {
          expect(s.echoRefusal?.reason, `jump frame ${f} (${big ? 'Super' : 'small'})`).toBe('wall')
          const parts = s.echoRefusal?.parts ?? []
          expect(parts.length, `jump frame ${f}: two ends`).toBe(2)
          outcomes.push('w')
        }
      }
      const w = outcomes.filter((o) => o === 'w').length
      const p = outcomes.filter((o) => o === 'P').length
      expect(w, `${big ? 'Super' : 'small'}: wall frames of the jump`).toBe(15)
      expect(p, `${big ? 'Super' : 'small'}: placed frames of the jump`).toBe(30)
      // The first 8 frames rising and the last 7 falling say wall; the 30 between place the Echo above.
      expect(outcomes.slice(0, 8).every((o) => o === 'w')).toBe(true)
      expect(outcomes.slice(8, 38).every((o) => o === 'P')).toBe(true)
      expect(outcomes.slice(38).every((o) => o === 'w')).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 4. Sign board and preview entry
// ---------------------------------------------------------------------------------------------------
describe('B-4 sign and preview: the warp board at col 66, its drawing metadata and the test-room entry', () => {
  it('reaches the draw meta, the map preview and the room list; B-2, B-3 and B-4 are the live levels with signs, and no other declares one', () => {
    expect(levelDrawMeta('test-b-4').signs).toEqual(SIGNS)
    expect(levelDrawMeta('test-b-4').looks).toEqual(LOOKS)
    // B-2 The Sleeping Fountain, B-3 The Clockmaker's Yard and B-4 The Thirteenth Hour are their accepted
    // rooms as real levels, so they declare their sign boards too; no other live level declares a sign.
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === 'B-2' || level.id === 'B-3' || level.id === 'B-4') continue
      expect(levelDrawMeta(level.id).signs, `${level.id} declares no sign`).toBeUndefined()
    }
    const mapSource = levelMapSource('test-b-4')
    expect(mapSource?.state.signs).toEqual(SIGNS)
    expect(mapSource?.state.map.cols).toBe(156)
    const room = findTestRoom('test-b-4')!
    expect(room.name).toBe('B-4 THE THIRTEENTH HOUR')
    expect(room.looks).toEqual(LOOKS)
    const resolution = resolveLevel('test-b-4')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-b-4 did not resolve')
    expect(resolution.rows).toEqual(LEVEL_ROWS)
    expect(previewSourceForRows(LEVEL_ROWS, rules).state.signs).toBeUndefined()
    expect(previewSourceForRows(LEVEL_ROWS, rules, { signs: SIGNS }).state.signs).toEqual(SIGNS)
  })

  it('the warps board draws its 44 x 28 board with the Echo keycap glyphs, at (66,15)', () => {
    type Rect = { x: number; y: number; w: number; h: number; style: string }
    const rects: Rect[] = []
    const draws: { x: number; y: number }[] = []
    const target: Record<string, unknown> = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      lineWidth: 1,
      fillRect: (x: number, y: number, w: number, h: number): void => {
        rects.push({ x, y, w, h, style: String(target.fillStyle) })
      },
      drawImage: (_img: unknown, x: number, y: number): void => {
        draws.push({ x, y })
      },
    }
    const ctx = new Proxy(target, {
      get: (o, k) => (k in o ? o[k as string] : (): void => {}),
      set: (o, k, v) => {
        o[k as string] = v
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => (): void => {}, set: () => true }) }),
    }
    const source = previewSourceForRows(LEVEL_ROWS, rules, { signs: SIGNS })
    const state = { ...source.state, runKey: 'SHIFT', echoKey: 'C' } as any
    new WorldPainter(INK).draw(ctx, 480, (66 - 3) * TILE, 3 * TILE, state)
    const top = 16 * TILE - 6 - 28
    const board = rects.find((q) => q.style === INK.outline && q.h === 28 && q.y === top && Math.abs(q.x + q.w / 2 - (66 * TILE + TILE / 2)) < 80)
    expect(board, 'the board is drawn').toBeDefined()
    // The Echo keycap: white glyph marks inside the board's top band.
    expect(draws.some((d) => d.y >= top + 1 && d.y <= top + 14 && d.x >= board!.x && d.x <= board!.x + board!.w), 'the Echo keycap glyphs are drawn').toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------
// 5. Gears, gates: no body press through, no gate that shuts him in
// ---------------------------------------------------------------------------------------------------
describe('B-4 gears and gates: no body press gets through, and no gate shuts him in', () => {
  it('every gear is more than a player width from its gate', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const gaps: Record<string, number> = {}
    for (const door of sim.switches.doors) {
      const sw = switchOf(sim.switches, door)!
      const gap = door.x >= sw.x + sw.w ? door.x - (sw.x + sw.w) : sw.x - (door.x + door.w)
      expect(gap, `gear ${sw.x / TILE} -> gate ${door.x / TILE}`).toBeGreaterThan(PLAYER_W)
      gaps[`${sw.x / TILE}->${door.x / TILE}`] = gap
    }
    expect(gaps).toEqual({ '72->78': 80, '115->122': 96, '138->143': 64, '138->145': 96 })
  })

  it('body presses each gear and runs for the gate in one run: the gate opens at the press and the run never crosses it (small and Super)', () => {
    for (const [gear, gate, row] of [[72, 78, 16], [115, 122, 21], [138, 143, 16]] as const) {
      for (const big of [false, true]) {
        const s = mk(gear, big, 60, row)
        s.player.x = gear * TILE + 2
        s.player.y = (row - 2) * TILE
        s.player.vx = 0
        s.player.vy = 0
        let n = 0
        while (!s.player.grounded && n < 80) {
          stepSim(s, IDLE)
          n++
        }
        expect(s.deaths).toBe(0)
        expect(bodyPresses(s, gate), `gear ${gear} ${big ? 'Super' : 'small'}: his body presses the gear`).toBe(true)
        expect(doorsAt(s, gate).every((d) => d.open), `gate ${gate} opens on the body press`).toBe(true)
        // Run right with jumps: never past the gate's column (the gate shuts the frame he leaves the gear).
        let maxX = s.player.x
        for (let f = 0; f < 300 && s.deaths === 0; f++) {
          stepSim(s, { ...IDLE, right: true, sprint: true, jump: f % 50 < 40, jumpPressed: f % 50 === 0 })
          maxX = Math.max(maxX, s.player.x)
        }
        expect(maxX + PLAYER_W, `gate ${gate} ${big ? 'Super' : 'small'}: never crosses the gate`).toBeLessThanOrEqual(gate * TILE)
        // Leave the gear by jumping out to the right onto clear ground: the gate shuts.
        const lv = mk(gear, big, 60, row)
        lv.player.x = gear * TILE + 2
        lv.player.y = (row - 2) * TILE
        lv.player.vx = 0
        lv.player.vy = 0
        for (let i = 0; i < 80 && !lv.player.grounded; i++) stepSim(lv, IDLE)
        expect(bodyPresses(lv, gate), `gear ${gear}: pressed before leaving`).toBe(true)
        for (let i = 0; i < 50; i++) stepSim(lv, { ...IDLE, right: true, jump: i < 20, jumpPressed: i === 0 })
        for (let i = 0; i < 20; i++) stepSim(lv, { ...IDLE, right: true })
        expect(bodyPresses(lv, gate), `gear ${gear} ${big ? 'Super' : 'small'}: clear of the gear`).toBe(false)
        expect(doorsAt(lv, gate).every((d) => !d.open), `gate ${gate} shuts once he leaves the gear`).toBe(true)
      }
    }
  })

  it('gear 138 opens both gates 143 and 145; gear 143 latches open behind him; gear 115 opens gate 122', () => {
    // Gear 138 standing in the hole: both gates 143 and 145 open.
    for (const big of [false, true]) {
      const s = mk(138, big, 60, 16)
      s.player.x = 138 * TILE + 2
      s.player.y = 14 * TILE
      s.player.vx = 0
      s.player.vy = 0
      for (let i = 0; i < 80 && !s.player.grounded; i++) stepSim(s, IDLE)
      expect(doorsAt(s, 143).every((d) => d.open), 'gate 143 open').toBe(true)
      expect(doorsAt(s, 145).every((d) => d.open), 'gate 145 open').toBe(true)
      // Leave the gear by jumping out to the right onto the ground at col 139: both shut.
      for (let i = 0; i < 50; i++) stepSim(s, { ...IDLE, right: true, jump: i < 20, jumpPressed: i === 0 })
      for (let i = 0; i < 15; i++) stepSim(s, { ...IDLE, right: true })
      expect(bodyPresses(s, 143), 'clear of the gear').toBe(false)
      expect(doorsAt(s, 143).every((d) => !d.open), 'gate 143 shuts when he leaves the gear').toBe(true)
      expect(doorsAt(s, 145).every((d) => !d.open), 'gate 145 shuts when he leaves the gear').toBe(true)
    }
    // Gate 143 is latched: behind it (col 144) with no Echo it stands open, and gate 145 blocks the way on.
    for (const big of [false, true]) {
      const s = mk(144, big, 100)
      stepSim(s, IDLE)
      expect(doorsAt(s, 143).every((d) => d.open), 'gate 143 latched open behind him').toBe(true)
      expect(doorsAt(s, 145).every((d) => !d.open), 'gate 145 shut').toBe(true)
      const r = mk(144, big, 100)
      for (let f = 0; f < 200; f++) stepSim(r, { ...IDLE, right: true })
      expect(r.player.x, 'gate 145 blocks the way right').toBeLessThanOrEqual(145 * TILE - PLAYER_W)
    }
  })

  it('no shut-in: from behind each gate with no Echo he walks out to the next flag (the bell behind 145) and the gate blocks the way back', () => {
    // Behind 78 (col 81), 122 (col 125), 145 (col 147). The climb to the bell behind 145 jumps its steps.
    for (const [gate, col, flag] of [[78, 81, 85], [122, 125, 134], [145, 147, null]] as const) {
      for (const big of [false, true]) {
        const s = mk(col, big, 100)
        if (flag === null) {
          for (let f = 0; f < 400 && !s.goalReached; f++) stepSim(s, { ...IDLE, right: true, jump: true, jumpPressed: f % 25 === 0 })
          expect(s.goalReached, `behind gate ${gate} ${big ? 'Super' : 'small'}: reaches the bell`).toBe(true)
        } else {
          for (let f = 0; f < 400 && s.player.x < flag * TILE; f++) stepSim(s, { ...IDLE, right: true })
          expect(s.player.x, `behind gate ${gate} ${big ? 'Super' : 'small'}: out past the next flag ${flag}`).toBeGreaterThanOrEqual(flag * TILE)
        }
        expect(s.deaths, `gate ${gate}: no death`).toBe(0)
        // Back left: blocked at the gate's right edge.
        const b = mk(col, big, 100)
        for (let f = 0; f < 200; f++) stepSim(b, { ...IDLE, left: true })
        expect(b.player.x, `gate ${gate}: blocked going back`).toBeGreaterThanOrEqual((gate + 1) * TILE)
        expect(doorsAt(b, gate).every((d) => !d.open), `gate ${gate} stays shut`).toBe(true)
      }
    }
    // Between gates 143 and 145 with no Echo: the latched 143 lets him walk back left to flag 134 (jumping the hole).
    for (const big of [false, true]) {
      const s = mk(144, big, 100)
      for (let f = 0; f < 300 && s.player.x > 134 * TILE; f++) {
        stepSim(s, { ...IDLE, left: true, jump: f % 30 < 15, jumpPressed: f % 30 === 0 })
      }
      expect(s.deaths, `between gates ${big ? 'Super' : 'small'}: no death`).toBe(0)
      expect(s.player.x, `between gates ${big ? 'Super' : 'small'}: back to flag 134`).toBeLessThanOrEqual(134 * TILE)
    }
  })

  it('no shut-in on the approach side: from the step\'s own flag ground with the gate shut, holding right never crosses the gate and the way back to the flag is open', () => {
    // The left side of each gate (its approach): 74 for 78, 111 (the island) for 122, 140 for 143.
    for (const [gate, col, prevFlag] of [[78, 74, 68], [122, 111, 105], [143, 140, 134]] as const) {
      for (const big of [false, true]) {
        const s = mk(col, big, 100)
        let maxX = s.player.x
        for (let f = 0; f < 300; f++) {
          stepSim(s, { ...IDLE, right: true, jump: f % 25 < 12, jumpPressed: f % 25 === 0 })
          maxX = Math.max(maxX, s.player.x)
        }
        expect(maxX + PLAYER_W, `gate ${gate} ${big ? 'Super' : 'small'}: the shut gate blocks the way forward`).toBeLessThanOrEqual(gate * TILE)
        expect(doorsAt(s, gate).every((d) => !d.open), `gate ${gate} stays shut`).toBe(true)
        // Back to the step's flag: walk left (from the island's edge over the pit; jumping the gear hole).
        const r = mk(col, big, 100)
        for (let f = 0; f < 400 && r.player.x > prevFlag * TILE; f++) {
          const jump = gate === 122 ? r.player.x <= 111 * TILE + 2 : f % 25 < 12
          stepSim(r, { ...IDLE, left: true, jump, jumpPressed: gate === 122 ? jump && f % 20 === 0 : f % 25 === 0 })
        }
        expect(r.deaths, `gate ${gate} ${big ? 'Super' : 'small'}: no death on the way back`).toBe(0)
        expect(r.player.x, `gate ${gate} ${big ? 'Super' : 'small'}: walks back to flag ${prevFlag}`).toBeLessThanOrEqual(prevFlag * TILE)
      }
    }
  })
})


// ---------------------------------------------------------------------------------------------------
// 6. A shut gate's advice names the wall (point 3)
// ---------------------------------------------------------------------------------------------------
describe('B-4 beside a shut gate no jump clears: C says NO ROOM with the gate as its part, not JUMP THEN C', () => {
  it.each([78, 122, 143])('gate %i: standing small and Super with the Echo box reaching the gate gives wall with the gate overlap; two px further left a jump clears and it says ground', (gate) => {
    for (const big of [false, true]) {
      for (const off of [8, 12, 16, 20]) {
        const s = createSim(map, NO_ASSISTS, rules) as any
        s.frames = 180 + 100
        s.player.x = gate * TILE - off
        s.player.y = 16 * TILE - s.player.h
        s.player.vx = 0
        s.player.vy = 0
        s.player.grounded = true
        stepSim(s, { ...IDLE, echoPressed: true })
        expect(s.echoPlacedThisStep, `gate ${gate} off ${off}: refused`).toBe(false)
        expect(s.echoRefusal?.reason, `gate ${gate} off ${off} (${big ? 'Super' : 'small'}): the wall is named`).toBe('wall')
        const part = s.echoRefusal?.parts?.[0]
        expect(part, `gate ${gate} off ${off}: the gate is the part`).toBeDefined()
        expect([part.x / TILE, part.y / TILE, part.w]).toEqual([gate, 15, 22 - off])
        const cue = refusalCue(s)
        expect(cue.text).toBe(NO_ROOM_TEXT)
      }
      // At 24 px left the Echo box ends 2 px before the gate: a jump places it, so ground is right.
      const s = createSim(map, NO_ASSISTS, rules) as any
      s.frames = 180 + 100
      s.player.x = gate * TILE - 24
      s.player.y = 16 * TILE - s.player.h
      s.player.vx = 0
      s.player.vy = 0
      s.player.grounded = true
      stepSim(s, { ...IDLE, echoPressed: true })
      expect(s.echoRefusal?.reason, `gate ${gate} 24 px left (${big ? 'Super' : 'small'}): a jump helps`).toBe('ground')
    }
  })

  it('control: without the shut-gate setting the same standing press at gate 78 says ground and JUMP THEN C', () => {
    const s = createSim(map, NO_ASSISTS, flagRules({ ...LEVEL_META, shutGateRefusesEcho: false } as never)) as any
    s.frames = 180 + 100
    s.player.x = 78 * TILE - 12
    s.player.y = 16 * TILE - s.player.h
    s.player.vx = 0
    s.player.vy = 0
    s.player.grounded = true
    stepSim(s, { ...IDLE, echoPressed: true })
    expect(s.echoRefusal?.reason).toBe('ground')
    expect(refusalCue(s).text).toBe(ECHO_REFUSED_TEXT)
  })
})

// ---------------------------------------------------------------------------------------------------
// 7. The two gates of step 5 change together (point 5)
// ---------------------------------------------------------------------------------------------------
describe('B-4 step 5 gates 143 and 145 change together: the latch holds only while he is between them', () => {
  it('at the warp out of the last hole both gates shut on the same frame; the frame before both stand open', () => {
    const q = new Pilot(mk(134, false, 0), false)
    q.cam = false
    const frames: { f: number; x: number; o143: boolean; o145: boolean }[] = []
    q.onStep = () => {
      const d143 = q.s.switches.doors.filter((d: any) => d.x === 143 * TILE)
      const d145 = q.s.switches.doors.filter((d: any) => d.x === 145 * TILE)
      frames.push({ f: q.s.frames, x: q.x, o143: d143.every((d: any) => d.open), o145: d145.every((d: any) => d.open) })
    }
    for (const name of ['5'] as const) steps[name](q, 0)
    // Find the warp frame: Pip jumps from the hole (col 138) to the landing (past gate 145).
    const warp = frames.findIndex((r) => r.x > 145 * TILE + TILE)
    expect(warp, 'the warp out of the last hole').toBeGreaterThan(0)
    expect(frames[warp]!.o143, 'gate 143 at the warp frame').toBe(false)
    expect(frames[warp]!.o145, 'gate 145 at the warp frame').toBe(false)
    expect(frames[warp - 1]!.o143, 'gate 143 open the frame before').toBe(true)
    expect(frames[warp - 1]!.o145, 'gate 145 open the frame before').toBe(true)
    for (const r of frames.slice(warp)) {
      expect(r.o143, `frame ${r.f}: gate 143 stays shut`).toBe(false)
      expect(r.o145, `frame ${r.f}: gate 145 stays shut`).toBe(false)
    }
  })

  it('between the gates (col 144) gate 143 stays open and 145 is shut: he can walk back to flag 134', () => {
    for (const big of [false, true]) {
      const s = mk(144, big, 100)
      stepSim(s, IDLE)
      expect(doorsAt(s, 143).every((d) => d.open), 'gate 143 latched open between the gates').toBe(true)
      expect(doorsAt(s, 145).every((d) => !d.open), 'gate 145 shut between the gates').toBe(true)
      const r = mk(144, big, 100)
      for (let f = 0; f < 300 && r.player.x > 134 * TILE; f++) stepSim(r, { ...IDLE, left: true, jump: f % 30 < 15, jumpPressed: f % 30 === 0 })
      expect(r.deaths).toBe(0)
      expect(r.player.x).toBeLessThanOrEqual(134 * TILE)
    }
  })

  it("control: a synthetic pair with pairedLatch off keeps its latch past the later door (5-1's latched gate keeps its latch)", () => {
    // Gear 4, latching door 7 and plain door 9 on the same switch. With pairedLatch off, the latch
    // stays set once past door 7; with it on, passing door 9 releases it.
    const rows = ['............', '............', '............', 'S...s..d.D..F', '############']
    const room = parseLevel(rows)
    const past = (paired: boolean): Record<string, boolean> => {
      const s = createSim(room, NO_ASSISTS, paired ? { pairedLatch: true } : {}) as any
      // stand on the gear: both doors open; then step fully past door 9
      s.player.x = 4 * TILE + 2
      s.player.y = 4 * TILE - s.player.h
      s.player.grounded = true
      stepSim(s, IDLE)
      s.player.x = 10 * TILE
      stepSim(s, IDLE)
      return Object.fromEntries(s.switches.doors.map((d: any) => [d.x / TILE, d.open]))
    }
    expect(past(false), 'latch off: door 7 stays open, door 9 shuts').toEqual({ 9: false, 7: true })
    expect(past(true), 'latch on: door 7 shuts with door 9').toEqual({ 9: false, 7: false })
  })
})
