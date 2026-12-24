// World 5's ghost lamps share one ghost: every lamp of a room reached so far is lit only while the
// ghost is home in a lamp; a later room's lamp is drawn as it always was.

import { beforeAll, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from '../levels/test/test-5-1.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { LAMP_H, LAMP_W } from './art/crown-machines.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

type Arc = { readonly x: number; readonly y: number; readonly r: number; readonly style: string }
const arcs: Arc[] = []
const draws: { readonly img: unknown; readonly args: readonly unknown[] }[] = []
let lastArc: { readonly x: number; readonly y: number; readonly r: number } | null = null

function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillStyle: '',
    beginPath: (): void => {
      lastArc = null
    },
    arc: (x: number, y: number, r: number): void => {
      lastArc = { x, y, r }
    },
    fill: (): void => {
      if (lastArc !== null) arcs.push({ ...lastArc, style: String(target.fillStyle) })
    },
    createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    fillRect: (): void => {},
    drawImage: (img: unknown, ...args: unknown[]): void => {
      draws.push({ img, args })
    },
  }
  return new Proxy(target, { get: (o, key) => (key in o ? o[key as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D
}

const map = parseLevel(LEVEL_ROWS)
const rules = flagRules(LEVEL_META as never)
const LAMP_COLS = [C.lamp0.col, C.lamp1.col, C.lamp2.col, C.lamp3b.col, C.lamp3c.col, C.lamp3d.col, C.lamp3.col]

/** True when each lamp's glass head is lit (the echo glow fill) or dark (the panel fill). */
function litLamps(echoRoom: number, lampGhost: 'home' | 'carried' | 'out'): boolean[] {
  arcs.length = 0
  const sim = createSim(map, undefined, rules)
  sim.echoRoom = echoRoom
  sim.lampGhost = lampGhost
  sim.echoesLeft = lampGhost === 'home' ? 0 : lampGhost === 'carried' ? 1 : 0
  const state: WorldState = {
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
    echoesLeft: sim.echoesLeft,
    echoLimit: 1,
    echoRooms: sim.rules.echoRooms,
    echoFlashF: 0,
    echoRelightF: -1,
    lampGhost,
    echoRoom,
  }
  new WorldPainter(INK).draw(context(), 256, 0, 0, state)
  return LAMP_COLS.map((col) => {
    const cx = col * TILE + TILE / 2
    const glass = arcs.find((a) => a.r === 7 && Math.round(a.x) === cx)
    expect(glass, `lamp at col ${col}`).toBeDefined()
    expect([INK.echoDeep, INK.panel]).toContain(glass!.style)
    return glass!.style === INK.echoDeep
  })
}

describe('the ghost lamps of the rooms reached so far', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => context() }),
    }
  })

  it('lights every lamp of rooms 0..current only while the ghost is home; later rooms stay lit', () => {
    expect(litLamps(1, 'out')).toEqual([false, false, true, true, true, true, true])
    expect(litLamps(1, 'carried')).toEqual([false, false, true, true, true, true, true])
    expect(litLamps(1, 'home')).toEqual([true, true, true, true, true, true, true])
    expect(litLamps(0, 'out')).toEqual([false, true, true, true, true, true, true])
    expect(litLamps(2, 'carried')).toEqual([false, false, false, true, true, true, true])
    expect(litLamps(3, 'out')).toEqual([false, false, false, false, true, true, true])
    expect(litLamps(6, 'out')).toEqual([false, false, false, false, false, false, false])
  }, 30_000)

  it('draws every lamp of a multi-lamp room in the Crown look, each with its own ghost state', () => {
    const lamps = [
      { col: C.lamp0.col, row: C.lamp0.row },
      { col: C.lamp1.col, row: C.lamp1.row },
    ]
    const sim = createSim(map, undefined, rules)
    const state: WorldState = {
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
      echoesLeft: 0,
      echoLimit: 2,
      echoRooms: [{ echoes: 2, picture: 'stands', sign: { col: 1, row: 1 }, won: [], lamps }],
      echoFlashF: 0,
      echoRelightF: -1,
      lampGhost: 'out',
      lampGhosts: ['out', 'home'],
      echoRoom: 0,
    }
    const painter = new WorldPainter(INK, { name: 'crown-of-hours' })
    const pictureAt = (col: number): unknown => {
      const left = col * TILE + TILE / 2 - LAMP_W / 2
      const top = C.lamp0.row * TILE - LAMP_H
      const found = draws.find((d) => d.args.length === 2 && d.args[0] === left && d.args[1] === top)
      expect(found, `lamp at col ${col}`).toBeDefined()
      return found!.img
    }
    draws.length = 0
    painter.draw(context(), 256, 0, 0, state)
    expect(pictureAt(C.lamp0.col), 'the lamp whose ghost is out').not.toBe(pictureAt(C.lamp1.col))
    draws.length = 0
    painter.draw(context(), 256, 0, 0, { ...state, lampGhost: 'home', lampGhosts: ['home', 'home'] })
    expect(pictureAt(C.lamp0.col), 'both ghosts home draw the one lit picture').toBe(pictureAt(C.lamp1.col))
  })
})
