// The pictures of `CrownKit.shown`: World 5's own things as they will look, playing by themselves in the look's test
// room until their rules are there. Nothing here is asked for by a level.

import type { CrownPicture } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { BEETLE_SHAKE_F, CHASER_TURN_F } from './art/crown-guards.ts'
import type { BeetleState, ChaserLook, CrownGuards } from './crown-guards.ts'
import type { CrownPendulums } from './crown-pendulum.ts'
import { COME_F, TAKE_F, type CrownMachines, type LampLook } from './crown-machines.ts'

/** Frames from one showing to the next. */
export const SHOW_F = 120

/**
 * What a shown lamp does at a frame: he goes to Pip or comes home once in every showing, and it is dark or lit between.
 * `still` is reduced motion's rest: the state the lamp is left in between two showings, never mid-flight.
 */
export function lampAt(look: 'lit' | 'dark' | 'taken' | 'coming', clock: number, x: number, floor: number, still = false): LampLook {
  if (still) return { kind: look === 'taken' ? 'lit' : look === 'coming' ? 'dark' : look }
  const age = clock % SHOW_F
  if (look === 'taken') return age < TAKE_F ? { kind: 'taken', t: age / TAKE_F, x: x - 34, y: floor - 8 } : age < 80 ? { kind: 'dark' } : { kind: 'lit' }
  if (look === 'coming') return age < COME_F ? { kind: 'coming', t: age / COME_F, x: x + 52, y: floor - 62 } : age < 80 ? { kind: 'lit' } : { kind: 'dark' }
  return { kind: look }
}

/** A shown beetle's state at a frame, and how long it has been shaking. */
export function beetleAt(look: 'folded' | 'shaking' | 'spiked' | 'turns', clock: number): { readonly state: BeetleState; readonly timer: number } {
  if (look === 'folded') return { state: 'walk', timer: 0 }
  if (look === 'spiked') return { state: 'spiked', timer: 0 }
  if (look === 'shaking') return { state: 'shake', timer: clock % BEETLE_SHAKE_F }
  const age = clock % (SHOW_F * 2)
  return age < SHOW_F ? { state: 'walk', timer: 0 } : age < SHOW_F + BEETLE_SHAKE_F ? { state: 'shake', timer: age - SHOW_F } : { state: 'spiked', timer: 0 }
}

/** His speed after Pip, as his rules have it: Pip's best. */
const CHASE_PX = 3
/** A Chaser who rolls `reach` px to and fro, and stands and turns at both ends. */
export function rollingAt(clock: number, reach: number): { readonly at: number; readonly look: ChaserLook } {
  const run = Math.ceil(reach / CHASE_PX)
  const leg = run + CHASER_TURN_F + 24
  const right = Math.floor(clock / leg) % 2 === 0
  const age = clock % leg
  const gone = Math.min(reach, age * CHASE_PX)
  const at = right ? gone : reach - gone
  if (age < run) return { at, look: { does: 'roll', prey: 'pip', right, turn: 0, way: right ? CHASE_PX : -CHASE_PX } }
  if (age < run + 24) return { at, look: { does: 'reach', prey: 'pip', right, turn: 0, way: 0 } }
  return { at, look: { does: 'turn', prey: 'pip', right: !right, turn: age - run - 24, way: 0 } }
}
const STILL = { prey: 'pip', right: true, turn: 0, way: 0 } as const
function chaserAt(look: 'stand' | 'turn' | 'reach' | 'lookUp' | 'ghost', clock: number): ChaserLook {
  if (look === 'ghost') return { ...STILL, does: 'stand', prey: 'ghost', right: false }
  if (look === 'turn') return { ...STILL, does: 'turn', turn: clock % CHASER_TURN_F }
  return { ...STILL, does: look }
}

/** What the pictures are drawn with. */
interface Painters {
  readonly machines: CrownMachines
  readonly guards: CrownGuards
  readonly pendulums: CrownPendulums
}

export function drawShown(ctx: CanvasRenderingContext2D, { machines, guards, pendulums }: Painters, shown: readonly CrownPicture[], viewW: number, camX: number, clock: number, still = false): void {
  for (const p of shown) {
    const x = Math.round(p.col * TILE)
    if (x < camX - 130 || x > camX + viewW + 130) continue
    const floor = p.floorRow * TILE
    if (p.kind === 'lamp') machines.drawLamp(ctx, x, floor, lampAt(p.look, clock, x, floor, still), clock)
    else if (p.kind === 'pendulum') pendulums.draw(ctx, x + TILE / 2, floor + TILE / 2, p.hang, clock, still || clock === 0)
    else if (p.kind === 'chaser') {
      // At rest the rolling one stands at his start, and the dust of his rollers is away.
      const { at, look } = p.look === 'rolls' && !still
        ? rollingAt(clock, p.tiles * TILE)
        : { at: 0, look: p.look === 'rolls' ? { ...STILL, does: 'stand' as const } : chaserAt(p.look, clock) }
      guards.drawChaser(ctx, x + at, floor, look, clock)
    } else {
      const { state, timer } = beetleAt(p.look, clock)
      guards.drawBeetle(ctx, x, floor, state, timer, false, clock)
    }
  }
}
