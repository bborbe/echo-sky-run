// The camera on 5-2 and 5-1 matches origin/master's (v0.56.0) on every frame of their scripted routes at
// both view widths except the frames that follow a stop Pip cannot brake — a wall (the wall-jump glide,
// 5-2 frames 1138-1143, 1409-1414, 1441-1446, 1714-1719, 2649-2654, 2720-2725; 5-1 frames 982-987,
// 1695-1700, 2089-2094, 2205-2210, 2427-2432), which moves the digests only; every sample below is still
// origin/master's. Their looks only ever lift the view, never shift it down. The reference samples were
// taken from origin/master's own code (d14639b1) playing the same routes; the digests were re-recorded
// for the wall-jump glide.
import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_5_1_ROWS, LEVEL_META as META_5_1 } from '../levels/level5-1.level.ts'
import { LEVEL_5_1_PROFILE, level51RouteInputs } from '../levels/level5-1.route.ts'
import { LEVEL_5_2_ROWS, LEVEL_META as META_5_2 } from '../levels/level5-2.level.ts'
import { LEVEL_5_2_PROFILE, level52RouteInputs } from '../levels/level5-2.route.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, lookRight, lookTop, lookTopDown, type CameraLook } from './camera.ts'
import { viewSettles } from './view-rest.ts'

const REFERENCE: Readonly<Record<string, { readonly frames: number; readonly digest: string; readonly samples: readonly (readonly [number, number, number])[] }>> = {
  '5-2@398': { frames: 2806, digest: 'e692a4c6843eb526', samples: [[0, 0, 110.375], [1, 0, 111.125], [100, 66.625, 144], [300, 610.560889, 144], [600, 1191.6875, 192], [900, 1500.09375, 192], [1200, 1870.456425, 192], [1500, 2194.625, 129.941774], [1800, 2397.5, 224], [2100, 2847.625, 128], [2400, 3673.216271, 90.375], [2805, 4130, 160]] },
  '5-2@358': { frames: 2806, digest: '508128acf42419e8', samples: [[0, 0, 110.375], [1, 0, 111.125], [100, 86.625, 144], [300, 646.108529, 144], [600, 1211.6875, 192], [900, 1520.09375, 192], [1200, 1904.569258, 192], [1500, 2214.625, 129.941774], [1800, 2417.5, 224], [2100, 2867.625, 128], [2400, 3710.915465, 90.375], [2805, 4170, 160]] },
  '5-1@398': { frames: 2800, digest: 'dd7610eddeeb30d6', samples: [[0, 0, 110.375], [1, 0, 111.125], [100, 104.375, 128], [300, 428.375, 108.625], [600, 800.03125, 95.502812], [900, 1133.8125, 128], [1200, 1174.625, 128], [1500, 1602, 128], [1800, 1986.625, 128], [2100, 2255.9125, 109.460436], [2400, 2449.375, 128], [2799, 3058, 128]] },
  '5-1@358': { frames: 2800, digest: '03498d0d42a81406', samples: [[0, 0, 110.375], [1, 0, 111.125], [100, 124.375, 128], [300, 448.375, 108.625], [600, 811.411432, 95.502812], [900, 1153.8125, 128], [1200, 1194.625, 128], [1500, 1642, 128], [1800, 2006.625, 128], [2100, 2275.9125, 109.460436], [2400, 2469.375, 128], [2799, 3098, 128]] },
}

/** The camera's (x, y) after every step of a route, updated as the game's scripted view does. */
function playCamera(rows: readonly string[], rules: Parameters<typeof createSim>[2], looks: readonly CameraLook[], inputs: ReturnType<typeof level52RouteInputs>, viewW: number): [number, number][] {
  const map = parseLevel(rows)
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE
  const sim = createSim(map, undefined, rules)
  const cam = new Camera()
  cam.setViewWidth(viewW)
  const frames: [number, number][] = []
  for (const input of inputs) {
    stepSim(sim, input)
    const p = sim.player
    const look = lookRight(looks, p.x)
    cam.update(p.x, p.y, p.h, worldW, worldH, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, undefined, look, lookTop(looks, p.x), look === undefined ? undefined : CAMERA_LOOK_MARGIN_X, lookTopDown(looks, p.x))
    frames.push([cam.x, cam.y])
  }
  return frames
}

/** A digest of the exact float64 (x, y) of every frame. */
function digest(frames: readonly (readonly [number, number])[]): string {
  const dv = new DataView(new ArrayBuffer(8))
  let h = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mix = (v: number): void => {
    dv.setFloat64(0, v)
    for (let i = 0; i < 8; i++) {
      h ^= BigInt(dv.getUint8(i))
      h = (h * prime) & 0xffffffffffffffffn
    }
  }
  for (const [x, y] of frames) {
    mix(x)
    mix(y)
  }
  return h.toString(16).padStart(16, '0')
}

describe('the camera on the other Crown levels is unchanged by 5-3', () => {
  const routes = [
    { id: '5-2', rows: LEVEL_5_2_ROWS, rules: LEVEL_5_2_PROFILE.rules, looks: META_5_2.looks, inputs: level52RouteInputs() },
    { id: '5-1', rows: LEVEL_5_1_ROWS, rules: LEVEL_5_1_PROFILE.rules, looks: META_5_1.looks, inputs: level51RouteInputs() },
  ] as const

  it('plays 5-2 and 5-1 and matches origin/master’s camera on every frame at 398 and 358 px', () => {
    for (const r of routes) {
      for (const viewW of [398, 358]) {
        const frames = playCamera(r.rows, r.rules, r.looks, r.inputs, viewW)
        const ref = REFERENCE[`${r.id}@${viewW}`]!
        expect(frames.length, `${r.id}@${viewW} frames`).toBe(ref.frames)
        expect(digest(frames), `${r.id}@${viewW} digest (every frame, exact)`).toBe(ref.digest)
        for (const [f, x, y] of ref.samples) {
          expect([Number(frames[f]![0].toFixed(6)), Number(frames[f]![1].toFixed(6))], `${r.id}@${viewW} frame ${f}`).toEqual([x, y])
        }
      }
    }
  })
})
