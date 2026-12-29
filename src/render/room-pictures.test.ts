// The plain pictures of test-5-4's steps 3 and 4 (5-4 § 10 point 5, § 11): the slime's ring on the
// floor at cols 76..79, the slime's own mark on the plate at (84,27), and the wires from the plate and
// the switch to their gates, dim while the gate is shut and bright while it is open.

import { beforeAll, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import type { Door } from '../game/switches.ts'
import { flagRules } from '../levels/level-rules.ts'
import { ROOM_5_4_COLS as C } from '../levels/test/test-5-4.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { drawRoomPicturesBehind, drawRoomPicturesOver, type RoomPicture } from './room-pictures.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

interface Dab {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly fill: string
  readonly alpha: number
}

function context(): { ctx: CanvasRenderingContext2D; dabs: Dab[] } {
  const dabs: Dab[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'fillRect') {
        return (x: number, y: number, w: number, h: number): void => {
          dabs.push({ x, y, w, h, fill: String(target.fillStyle), alpha: Number(target.globalAlpha) })
        }
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, dabs }
}

const covers = (dabs: readonly Dab[], x: number, y: number): boolean =>
  dabs.some((d) => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h)

/** The whole map in view: every picture lies inside it. */
const ALL = { x: 0, y: 0, w: 199 * TILE, h: 52 * TILE }

const behind = (pictures: readonly RoomPicture[], doors: readonly Door[] = [], view = ALL): Dab[] => {
  const { ctx, dabs } = context()
  drawRoomPicturesBehind(ctx, pictures, doors, INK, view)
  return dabs
}

const over = (pictures: readonly RoomPicture[], view = ALL): Dab[] => {
  const { ctx, dabs } = context()
  drawRoomPicturesOver(ctx, pictures, INK, view)
  return dabs
}

const doorAt = (gate: { readonly col: number; readonly row: number }, open: boolean): Door => ({
  x: gate.col * TILE,
  y: (gate.row + 1) * TILE - 48,
  w: TILE,
  h: 48,
  open,
  latches: false,
  latched: false,
})

describe('the plain pictures of steps 3 and 4', () => {
  it('draws the slime’s ring on the floor over cols 76..79 at floor row 28, bright: the landing place of the first leap', () => {
    const ring: RoomPicture = { kind: 'slime-ring', col: C.slimeRingFirst, cols: C.slimeRingLast - C.slimeRingFirst + 1, row: C.floorRow }
    const dabs = behind([ring])
    const rose = dabs.filter((d) => d.fill === INK.rose)
    expect(rose.length, 'rose pixels of the ring').toBeGreaterThan(80)
    // It stays at full strength: it is the landing place of the slime's first leap, where Pip warps from first.
    expect(dabs.every((d) => d.alpha === 1), 'the ring is at full alpha').toBe(true)
    // It lies inside the four columns (cols 76..79 = px 1216..1280) and straddles the floor line (y 448).
    const left = Math.min(...rose.map((d) => d.x))
    const right = Math.max(...rose.map((d) => d.x + d.w))
    const top = Math.min(...rose.map((d) => d.y))
    const bottom = Math.max(...rose.map((d) => d.y + d.h))
    expect(left).toBeGreaterThanOrEqual(C.slimeRingFirst * TILE)
    expect(right).toBeLessThanOrEqual((C.slimeRingLast + 1) * TILE)
    expect(top).toBeLessThan(C.floorRow * TILE)
    expect(bottom).toBeGreaterThan(C.floorRow * TILE)
    // The dark casing and the light glint are drawn too.
    expect(dabs.some((d) => d.fill === INK.outline)).toBe(true)
    expect(dabs.some((d) => d.fill === INK.roseLight)).toBe(true)
  })

  it('draws the slime’s mark on the plate tile at (84,27), framed bright: the strongest mark in the room', () => {
    const dabs = over([{ kind: 'slime-mark', col: C.plate3.col, row: C.plate3.row }])
    const rose = dabs.filter((d) => d.fill === INK.rose || d.fill === INK.roseDark)
    expect(rose.length, 'rose pixels of the mark').toBeGreaterThan(10)
    // The bright frame round the tile, at full alpha — the ring stays at full alpha too.
    const bright = dabs.filter((d) => d.fill === INK.roseLight && d.alpha === 1)
    expect(bright.length, 'the bright frame').toBeGreaterThanOrEqual(4)
    expect(dabs.every((d) => d.alpha === 1), 'the mark is at full alpha').toBe(true)
    for (const d of dabs) {
      expect(d.x).toBeGreaterThanOrEqual(C.plate3.col * TILE)
      expect(d.x + d.w).toBeLessThanOrEqual((C.plate3.col + 1) * TILE)
      expect(d.y).toBeGreaterThanOrEqual(C.plate3.row * TILE)
      expect(d.y + d.h).toBeLessThanOrEqual((C.plate3.row + 1) * TILE)
    }
    expect(dabs.some((d) => d.fill === INK.outline)).toBe(true)
  })

  it('runs the plate’s wire from its gate’s foot to the plate, dim shut and bright open', () => {
    const wire: RoomPicture = { kind: 'wire', plate: C.plate3, gate: C.gate3 }
    const gateX = C.gate3.col * TILE + TILE / 2
    const gateFootY = (C.gate3.row + 1) * TILE - 6
    const plateX = C.plate3.col * TILE + TILE / 2
    const plateY = C.plate3.row * TILE + TILE / 2
    const shut = behind([wire], [doorAt(C.gate3, false)])
    expect(covers(shut, gateX, gateFootY), 'gate foot').toBe(true)
    expect(covers(shut, plateX, plateY), 'plate centre').toBe(true)
    expect(shut.every((d) => d.alpha === 0.6)).toBe(true)
    expect(shut.some((d) => d.fill === INK.brass)).toBe(true)
    const open = behind([wire], [doorAt(C.gate3, true)])
    expect(open.every((d) => d.alpha === 1)).toBe(true)
    expect(open.some((d) => d.fill === INK.white)).toBe(true)
  })

  it('runs step 4’s wire from the gate on the walk down to the switch hanging under it', () => {
    const wire: RoomPicture = { kind: 'wire', plate: C.switch4, gate: C.gate4 }
    const gateX = C.gate4.col * TILE + TILE / 2
    const gateFootY = (C.gate4.row + 1) * TILE - 6
    const switchX = C.switch4.col * TILE + TILE / 2
    const switchY = C.switch4.row * TILE + TILE / 2
    const dabs = behind([wire], [doorAt(C.gate4, false)])
    expect(covers(dabs, gateX, gateFootY), 'gate foot on the walk').toBe(true)
    expect(covers(dabs, switchX, switchY), 'the hanging switch').toBe(true)
  })
})

const MAP = parseLevel([
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..........................',
  '..S...s...D............F..',
  '##########################',
])

function worldState(roomPictures: readonly RoomPicture[]): WorldState {
  const sim = createSim(MAP, undefined, flagRules({ id: 'pictures-test' }))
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
    juice: new Juice(),
    roomPictures,
  }
}

describe('the room pictures in the world painter', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context().ctx }),
    }
  })

  it('draws the ring and the slime mark and the wire behind the props', () => {
    const pictures: readonly RoomPicture[] = [
      { kind: 'slime-ring', col: 1, cols: 3, row: 8 },
      { kind: 'slime-mark', col: 6, row: 7 },
      { kind: 'wire', plate: { col: 6, row: 7 }, gate: { col: 10, row: 7 } },
    ]
    const { ctx, dabs } = context()
    new WorldPainter(INK).draw(ctx, 398, 0, 0, worldState(pictures))
    // The ring at cols 1..3 on the floor row 8 (px 16..64, y 128).
    expect(dabs.some((d) => d.fill === INK.rose && d.x >= 16 && d.x < 64 && d.y >= 121 && d.y < 136), 'ring').toBe(true)
    // The slime mark on the plate tile at (6,7) (px 96..112, y 112..128).
    expect(dabs.some((d) => (d.fill === INK.rose || d.fill === INK.roseDark) && d.x >= 96 && d.x < 112 && d.y >= 112 && d.y < 128), 'slime mark').toBe(true)
    // The wire's brass core along the floor from the plate to the gate (px 104..168, y ~ 122).
    expect(dabs.some((d) => d.fill === INK.brass && d.y >= 120 && d.y <= 128 && d.x >= 100 && d.x <= 170), 'wire').toBe(true)
  })
  it('culls by world bounds: a view far from a picture draws nothing and looks up no door; a view showing it draws it', () => {
    const pictures: RoomPicture[] = [
      { kind: 'slime-ring', col: 76, cols: 4, row: 28 },
      { kind: 'slime-mark', col: 84, row: 27 },
      { kind: 'wire', plate: { col: 84, row: 27 }, gate: { col: 94, row: 27 } },
    ]
    // The opening room's view (cols 0..24, rows 25..39): every picture lies far to the right.
    const far = { x: 0, y: 25 * TILE, w: 398, h: 224 }
    expect(behind(pictures, [], far).length, 'off screen: the ring and the wires draw nothing').toBe(0)
    expect(over(pictures, far).length, 'off screen: the slime mark draws nothing').toBe(0)
    // A view over the ring (cols 70..94): the ring and the wire show.
    const near = { x: 70 * TILE, y: 20 * TILE, w: 398, h: 224 }
    expect(behind(pictures, [], near).length, 'on screen: the pictures draw').toBeGreaterThan(0)
    expect(over(pictures, near).length, 'on screen: the mark draws').toBeGreaterThan(0)
    // The door list is read only for a visible wire: a door far away (its gate at col 163) is not looked up
    // when the view shows only the ring at cols 76..79.
    const ringOnly: RoomPicture[] = [{ kind: 'slime-ring', col: 76, cols: 4, row: 28 }]
    const wireFar: RoomPicture[] = [{ kind: 'wire', plate: { col: 160, row: 23 }, gate: { col: 163, row: 20 } }]
    const ringView = { x: 70 * TILE, y: 20 * TILE, w: 398, h: 224 }
    expect(behind(ringOnly, [], ringView).length).toBeGreaterThan(0)
    expect(behind(wireFar, [], ringView).length, 'the far wire draws nothing').toBe(0)
  })

})
