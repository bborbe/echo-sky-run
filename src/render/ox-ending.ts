// The Stormwright's ending on screen (`boss/ox-show.ts` says when): the lever breaks, the lamps go out, the sun
// comes up behind his windows, and he hangs up his hat and goes to sleep. The way out opens in the right wall.

import { OX_FLOOR_Y, OX_ROOM_W, type OxView } from '../boss/ox.ts'
import { OX_ENDING, oxShare } from '../boss/ox-show.ts'
import { VIEW_H } from './camera.ts'
import { OX_PIVOT, oxBody, oxBrokenLever, oxDawn, oxHat, oxHead, oxHorn, oxKnob, type OxMood } from './art/ox.ts'
import { MOOD_AT, PART, drawFreeArms, drawGenerator, drawPupils, lay, part, type OxPose } from './ox-draw.ts'

type Ctx = CanvasRenderingContext2D

/** The glass of the hall's two windows: where its upper left pane begins. */
const WINDOWS = [[42, 90], [289, 90]] as const
/** The sun comes up in the right one, and he looks there. */
const SUN_WINDOW = 1
const SUN_UP = 30
const SUN_STEPS = 10
/** How far his head and his shoulders go down when he lies down on his arms. */
const LIE_HEAD = 50
const LIE_BODY = 34
/** From his head to the horn's middle: the way of the hat. */
const HAT_X = 60
const HAT_Y = 10
/** The way out: a door in the right wall. */
const DOOR = { x: OX_ROOM_W - 18, w: 18, h: 44 } as const
const GOLD = '#FFD98C'

/** Whether lamp `i` still burns: they go out one after the other, from the first he ever lit. */
export function oxLampBurns(i: number, f: number): boolean {
  const [from, to] = OX_ENDING.lampsOut
  return f < from + ((to - from) * i) / 5
}

const MOODS = (f: number): OxMood => {
  if (f < 18) return 'wince'
  const [yawn, awake] = OX_ENDING.yawn
  if (f >= OX_ENDING.lie[0] + 20) return 'asleep'
  if (f >= yawn && f < awake) return 'yawn'
  if (f >= awake) return 'blink'
  // He cannot believe the stump in his hand, nor the light.
  return 'wonder'
}

const pose: OxPose = { mood: 'wonder', hx: 0, hy: 0, hat: 0, bx: 0, by: 0, grip: 0, bare: true, hands: null }
const hands: [number, number, number, number] = [0, 0, 0, 0]
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function drawOxEnding(ctx: Ctx, view: OxView, f: number, reducedMotion: boolean): void {
  drawWindows(ctx, f)
  drawDoor(ctx, f)
  const dawn = oxShare(f, OX_ENDING.sunrise)
  const lie = oxShare(f, OX_ENDING.lie)
  // Reduced motion keeps the sleeping picture but shrinks the lie-down: head, body, horns and the
  // generators on them travel only a few px.
  const lieDown = lie * (reducedMotion ? 0.04 : 1)
  pose.mood = MOODS(f)
  // First he looks at the stump, then at the sun, and at last his head goes down on his arms.
  pose.hx = Math.round(7 * oxShare(f, [70, 100]) * (1 - lie))
  const stretch = pose.mood === 'yawn' && !reducedMotion ? -Math.round(5 * Math.sin((Math.PI * (f - OX_ENDING.yawn[0])) / (OX_ENDING.yawn[1] - OX_ENDING.yawn[0]))) : 0
  const breath = lie === 1 && !reducedMotion && f % 60 >= 30 ? 1 : 0
  pose.hy = (f >= 18 && f < 62 ? 3 : 0) + stretch + Math.round(LIE_HEAD * lieDown) + breath
  pose.by = Math.round(LIE_BODY * lieDown)
  lay(ctx, part(PART.body, oxBody), 0, pose.by)

  // His horns and what they carry go down with his head: the fight is over, nothing lands on them any more.
  const down = Math.round(LIE_HEAD * lieDown) + breath
  const bend = pose.hx
  for (let side = 0; side < 2; side++) lay(ctx, part(PART.horn + (side * 64 + bend + 32) * 64 + 16, () => oxHorn(side, bend, 0)), 0, down)

  const reach = oxShare(f, OX_ENDING.reach)
  const hang = oxShare(f, OX_ENDING.hang)
  const back = oxShare(f, OX_ENDING.back)
  const jump = f < 18 && !reducedMotion ? Math.round(14 * Math.sin((Math.PI * f) / 18)) : 0
  const hatX = Math.round(mix(pose.hx, HAT_X, hang))
  const hatY = Math.round(mix(pose.hy, HAT_Y + down, hang) - 26 * Math.sin(Math.PI * hang)) - jump

  // His hands: on the stump, in his lap, one at the hat, and folded under his chin at last.
  const stump = oxKnob(view.lever)
  const open = oxShare(f, [18, 60])
  hands[0] = Math.round(mix(mix(mix(OX_PIVOT.x, stump.x, 0.5), 162, open), 207, lie))
  hands[1] = Math.round(mix(mix(mix(OX_PIVOT.y, stump.y, 0.5), 190, open), 199, lie))
  const lapX = mix(mix(mix(OX_PIVOT.x, stump.x, 0.76), 224, open), 177, lie)
  const lapY = mix(mix(mix(OX_PIVOT.y, stump.y, 0.76), 190, open), 199, lie)
  const held = reach * (1 - back)
  hands[2] = Math.round(mix(lapX, 226 + hatX, held))
  hands[3] = Math.round(mix(lapY, 74 + hatY, held))

  const head = (): void => {
    lay(ctx, part(PART.head + MOOD_AT[pose.mood], () => oxHead(pose.mood)), pose.hx, pose.hy)
    // At the sun, once there is one; before that at what is left of the lever.
    if (dawn > 0.2) drawPupils(ctx, pose, 330, 130)
    else drawPupils(ctx, pose, hands[2], 230)
  }
  const arms = (): void => drawFreeArms(ctx, Math.round(view.lever * 20) / 20, f >= OX_ENDING.snap[0], hands, pose.by, true)
  // While he lies, his head is on his arms; before that they are in front of him.
  if (lie > 0.35) arms()
  head()
  lay(ctx, part(PART.hat, oxHat), hatX, hatY)
  if (lie <= 0.35) arms()

  if (down !== 0) {
    ctx.save()
    ctx.translate(0, down)
  }
  drawGenerator(ctx, view, 0)
  drawGenerator(ctx, view, 1)
  if (down !== 0) ctx.restore()
  drawBroken(ctx, f, stump.x, stump.y, reducedMotion)
}

/** The upper part of the lever flies off, turns over and lies on the floor. */
function drawBroken(ctx: Ctx, f: number, knobX: number, knobY: number, reducedMotion: boolean): void {
  const [from, to] = OX_ENDING.snap
  if (f < from) return
  const t = Math.min(1, (f - from) / (to - from))
  const way = knobX < OX_PIVOT.x ? -1 : 1
  const x0 = mix(OX_PIVOT.x, knobX, 0.65)
  const y0 = mix(OX_PIVOT.y, knobY, 0.65)
  const start = way * 0.9
  const steps = reducedMotion ? 0 : 12
  // Over once, and flat on the floor.
  const turn = steps === 0 || t === 1 ? 12 : Math.floor(t * steps)
  const at = start + ((way * (Math.PI * 2.5) - start) * turn) / 12
  const sheet = part(PART.broken + (way < 0 ? 0 : 20) + turn, () => oxBrokenLever(at))
  const y = mix(y0, OX_FLOOR_Y - 9, t) - (reducedMotion ? 0 : 46 * 4 * t * (1 - t) * 0.6)
  lay(ctx, sheet, Math.round(x0 + way * 62 * t), Math.round(y))
}

/** The night in the glass gives way to the morning; the sun comes up in one of the two windows. */
function drawWindows(ctx: Ctx, f: number): void {
  const t = oxShare(f, OX_ENDING.sunrise)
  if (t === 0) return
  const up = Math.round(t * SUN_STEPS)
  WINDOWS.forEach(([x, y], i) => {
    ctx.globalAlpha = Math.min(1, t * 2)
    const sun = i === SUN_WINDOW ? up : -1
    lay(ctx, part(PART.dawn + sun + 1, () => oxDawn(sun < 0 ? null : (SUN_UP * sun) / SUN_STEPS - 6)), x, y)
    // The light falls in, slanting down to the floor.
    ctx.fillStyle = GOLD
    const lean = i === SUN_WINDOW ? -58 : 40
    for (const [a, b] of [[0, 17], [19, 35], [36, 52], [54, 70]] as const) {
      ctx.globalAlpha = 0.17 * t
      ctx.beginPath()
      ctx.moveTo(x + a, y)
      ctx.lineTo(x + b, y)
      ctx.lineTo(x + b + lean, OX_FLOOR_Y)
      ctx.lineTo(x + a + lean, OX_FLOOR_Y)
      ctx.closePath()
      ctx.fill()
    }
  })
  ctx.globalAlpha = 1
}

/** The way out: the shutter in the right wall goes up, and the day stands behind it. */
function drawDoor(ctx: Ctx, f: number): void {
  const t = oxShare(f, OX_ENDING.door)
  if (t === 0) return
  const top = OX_FLOOR_Y - DOOR.h
  ctx.fillStyle = '#0A1822'
  ctx.fillRect(DOOR.x - 2, top - 2, DOOR.w + 2, DOOR.h + 2)
  ctx.fillStyle = '#FFF3CC'
  ctx.fillRect(DOOR.x, top, DOOR.w, DOOR.h)
  ctx.fillStyle = GOLD
  ctx.fillRect(DOOR.x, OX_FLOOR_Y - 10, DOOR.w, 10)
  const shut = Math.round(DOOR.h * (1 - t))
  ctx.fillStyle = '#2B4959'
  ctx.fillRect(DOOR.x, top, DOOR.w, Math.max(4, shut))
  ctx.fillStyle = '#456E7E'
  for (let y = top + Math.max(4, shut) - 2; y > top; y -= 6) ctx.fillRect(DOOR.x, y, DOOR.w, 1)
  // Its light on the floor in front.
  ctx.fillStyle = GOLD
  for (const [w, alpha] of [[26, 0.3], [48, 0.2]] as const) {
    ctx.globalAlpha = alpha * t
    ctx.beginPath()
    ctx.moveTo(DOOR.x, top + shut)
    ctx.lineTo(DOOR.x, OX_FLOOR_Y)
    ctx.lineTo(DOOR.x - w, OX_FLOOR_Y)
    ctx.closePath()
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Over everything but Pip: for a moment it is dark, as he always feared, and then the hall lies in warm light. */
export function drawOxMorning(ctx: Ctx, f: number): void {
  const dark = oxShare(f, [OX_ENDING.lampsOut[0], OX_ENDING.lampsOut[1]]) * (1 - oxShare(f, [OX_ENDING.sunrise[0] + 14, OX_ENDING.sunrise[1] - 30]))
  const light = oxShare(f, OX_ENDING.sunrise)
  if (dark > 0) {
    ctx.globalAlpha = 0.5 * dark
    ctx.fillStyle = '#081420'
    ctx.fillRect(0, 0, OX_ROOM_W, VIEW_H)
  }
  if (light > 0) {
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = 0.6 * light
    ctx.fillStyle = '#FFD0C2'
    ctx.fillRect(0, 0, OX_ROOM_W, VIEW_H)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 0.07 * light
    ctx.fillStyle = '#FFE2B0'
    ctx.fillRect(0, 0, OX_ROOM_W, VIEW_H)
  }
  ctx.globalAlpha = 1
}
