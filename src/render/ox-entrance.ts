// The Stormwright's entrance on screen (`boss/ox-show.ts` says when): he sleeps as he will sleep at the end, one eye
// opens, he sits up, pulls his hat straight and hauls the lever, and the lights of the night shift come on.

import { OX_ROOM_W, type OxView } from '../boss/ox.ts'
import { OX_ENTRANCE, oxShare } from '../boss/ox-show.ts'
import { VIEW_H } from './camera.ts'
import { OX_PIVOT, oxBody, oxHat, oxHead, oxHorn, oxKnob } from './art/ox.ts'
import { MOOD_AT, PART, drawFreeArms, drawGenerator, drawOxArms, drawOxBody, drawPupils, drawSteam, lay, part, type OxPose } from './ox-draw.ts'

type Ctx = CanvasRenderingContext2D

/** How far his head and his shoulders lie down, and how far the hat has slid over his brow. */
const LIE_HEAD = 50
const LIE_BODY = 34
const HAT_SLIP = [5, 13] as const

const pose: OxPose = { mood: 'asleep', hx: 0, hy: 0, hat: 0, bx: 0, by: 0, grip: 0, bare: false, hands: null }
const hands: [number, number, number, number] = [0, 0, 0, 0]
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function drawOxEntrance(ctx: Ctx, view: OxView, f: number, pipX: number, pipY: number, reducedMotion: boolean): void {
  if (f >= OX_ENTRANCE.grab[1]) {
    hauls(ctx, view, f, pipX, pipY, reducedMotion)
    return
  }
  const up = oxShare(f, OX_ENTRANCE.rise)
  const straight = oxShare(f, OX_ENTRANCE.straight)
  pose.mood = f < OX_ENTRANCE.peek ? 'asleep' : f < OX_ENTRANCE.rise[0] + 8 ? 'peek' : straight === 1 ? 'stare' : 'wonder'
  const breath = f < OX_ENTRANCE.peek && !reducedMotion && f % 60 >= 30 ? 1 : 0
  // Reduced motion keeps the sleeping and resting pictures but shrinks the sit-up: head, body, horns
  // and the generators on them travel only a few px.
  const lie = reducedMotion ? 0.04 : 1
  const down = Math.round(LIE_HEAD * (1 - up) * lie) + breath
  pose.hx = 0
  pose.hy = down
  pose.by = Math.round(LIE_BODY * (1 - up) * lie)
  lay(ctx, part(PART.body, oxBody), 0, pose.by)
  for (let side = 0; side < 2; side++) lay(ctx, part(PART.horn + (side * 64 + 32) * 64 + 16, () => oxHorn(side, 0, 0)), 0, down)

  const hatX = Math.round(HAT_SLIP[0] * (1 - straight))
  const hatY = down + Math.round(HAT_SLIP[1] * (1 - straight))
  // His hands: folded under his chin, one at the hat's brim, and then both on the lever.
  const knob = oxKnob(view.lever)
  const grab = oxShare(f, OX_ENTRANCE.grab)
  const reach = oxShare(f, OX_ENTRANCE.reach)
  hands[0] = Math.round(mix(mix(207, 164, up), mix(OX_PIVOT.x, knob.x, 0.5), grab))
  hands[1] = Math.round(mix(mix(199, 188, up), mix(OX_PIVOT.y, knob.y, 0.5), grab))
  hands[2] = Math.round(mix(mix(mix(177, 222, up), 228 + hatX, reach), mix(OX_PIVOT.x, knob.x, 0.76), grab))
  hands[3] = Math.round(mix(mix(mix(199, 188, up), 74 + hatY, reach), mix(OX_PIVOT.y, knob.y, 0.76), grab))
  const arms = (): void => drawFreeArms(ctx, view.lever, false, hands, pose.by, false)
  // While he lies, his head is on his arms; sitting up, they are in front of him.
  if (up < 0.65) arms()
  lay(ctx, part(PART.head + MOOD_AT[pose.mood], () => oxHead(pose.mood)), 0, pose.hy)
  drawPupils(ctx, pose, pipX, pipY, pose.mood === 'peek' ? 0 : -1)
  lay(ctx, part(PART.hat, oxHat), hatX, hatY)
  if (up >= 0.65) arms()
  if (down !== 0) {
    ctx.save()
    ctx.translate(0, down)
  }
  drawGenerator(ctx, view, 0)
  drawGenerator(ctx, view, 1)
  if (down !== 0) ctx.restore()
}

/** Both hands on the lever: over it goes, and he sinks back into his long night. */
function hauls(ctx: Ctx, view: OxView, f: number, pipX: number, pipY: number, reducedMotion: boolean): void {
  const [from, to] = OX_ENTRANCE.haul
  const small = reducedMotion ? 0.35 : 1
  const pull = oxShare(f, [from, from + 8]) * (1 - oxShare(f, [to, to + 14]))
  pose.mood = f < from ? 'stare' : f < to + 6 ? 'strain' : 'tired'
  pose.hx = Math.round(mix(0, view.lever * 8, pull) * small)
  pose.hy = Math.round(5 * pull * small)
  pose.bx = Math.round(view.lever * 5 * pull * small)
  pose.by = Math.round(3 * pull * small)
  pose.grip = pull > 0 ? 1 : 0
  drawOxBody(ctx, pose)
  drawPupils(ctx, pose, pipX, pipY)
  if (f >= from + 4) drawSteam(ctx, f - from - 4, pose.hx, pose.hy, reducedMotion)
  drawOxArms(ctx, view.lever, pose)
  drawGenerator(ctx, view, 0)
  drawGenerator(ctx, view, 1)
}

/** The dim, still hall, over everything but Pip, until the lamps are on. */
export function drawOxNight(ctx: Ctx, f: number): void {
  const dark = 1 - oxShare(f, OX_ENTRANCE.bright)
  if (dark === 0) return
  ctx.globalAlpha = 0.5 * dark
  ctx.fillStyle = '#081420'
  ctx.fillRect(0, 0, OX_ROOM_W, VIEW_H)
  ctx.globalAlpha = 1
}
