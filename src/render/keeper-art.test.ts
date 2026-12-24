import { describe, expect, it } from 'vitest'
import { KEEPER_BODY_TOP_Y, KEEPER_BODY_W, KEEPER_DOME_BACK_PX, KEEPER_DOME_HALF_W, KEEPER_DOME_Y, KEEPER_ENDING_F, KEEPER_FLOOR_Y, KEEPER_ROOM_LEFT, KEEPER_ROOM_RIGHT, KEEPER_SEARCH_F } from '../boss/keeper.ts'
import type { KeeperLook } from '../game/sim.ts'
import { drawKeeperRig, KEEPER_RIG_INKS, KEEPER_RIG_W, KEEPER_RIG_X, KEEPER_RIG_Y, KEEPER_STAND, type KeeperDomeLook, type KeeperPose } from './art/keeper-rig.ts'
import { keeperPose } from './art/keeper-poses.ts'
import { keeperLightAt } from './keeper-cave.ts'

// He himself: a picture made of a pose. What matters is that he is one creature with a closed line round him, that
// the dome is where Pip lands whatever he does, that a lit dome is the only gold on his back, that the moments of
// the fight can be told apart, and that he moves between them.

const LOOK: KeeperLook = {
  phase: 'ring-follow', t: 0, round: 2, hits: 0, dir: 1, bodyX: 100, strike: -1, knock: -1, hurt: -1, bump: -1, over: false, impatient: false, pipX: 60,
  dome: 'dark', lamps: -1, wall: false, wallX: 0, cage: 0, hammer: false, hammerX: 0, hammerY: 0, dive: -1, diveX: 0, ending: -1,
  entrance: -1,
}
const MOMENTS: Readonly<Record<string, Partial<KeeperLook>>> = {
  announce: { phase: 'push-announce', t: 5 },
  push: { phase: 'push', t: 30 },
  search: { phase: 'search', t: 30 },
  knock: { phase: 'search', knock: 4 },
  claw: { phase: 'search', strike: 50 },
  strike: { phase: 'search', strike: 78 },
  hit: { phase: 'turn', hurt: 5 },
  over: { phase: 'turn', over: true },
  back: { phase: 'back' },
  follow: { phase: 'ring-follow', pipX: 60 },
  impatient: { phase: 'ring-follow', impatient: true, t: 12 },
  hammer: { phase: 'hammer-up', t: 5 },
  blow: { phase: 'hammer-down' },
  stuck: { phase: 'stuck', t: 25 },
  scratch: { phase: 'scratch', t: 10 },
  throw: { phase: 'clock-throw', t: 14 },
  gasp: { phase: 'done', ending: 10 },
}
type Pose = { -readonly [K in keyof KeeperPose]: KeeperPose[K] }
function poseAt(part: Partial<KeeperLook>, clock = 50, still = false): Pose {
  const p: Pose = { ...KEEPER_STAND }
  keeperPose({ ...LOOK, ...part }, clock, still, p)
  return p
}
const picture = (p: KeeperPose, dome: KeeperDomeLook = 'dark', sink = 0): Uint8Array => Uint8Array.from(drawKeeperRig(p, dome, sink))
const at = (px: Uint8Array, x: number, y: number): string | undefined => KEEPER_RIG_INKS[px[(y + KEEPER_RIG_Y) * KEEPER_RIG_W + x + KEEPER_RIG_X] - 1]
const DOME_X = KEEPER_DOME_BACK_PX - KEEPER_DOME_HALF_W
const DOME_Y = KEEPER_DOME_Y - KEEPER_BODY_TOP_Y

describe('the Prism Keeper himself', () => {
  it('is one creature: every pose is a single piece with a dark line round it, standing on the floor, inside his sheet', () => {
    for (const [name, look] of Object.entries(MOMENTS)) {
      const px = picture(poseAt(look))
      let total = 0
      let first = -1
      for (let i = 0; i < px.length; i++) {
        if (px[i] === 0) continue
        total++
        if (first < 0) first = i
        const x = i % KEEPER_RIG_W
        const y = Math.floor(i / KEEPER_RIG_W)
        expect(x > 0 && x < KEEPER_RIG_W - 1 && y > 0, `${name} touches the edge at ${x},${y}`).toBe(true)
        if (px[i - 1] === 0 || px[i + 1] === 0 || px[i - KEEPER_RIG_W] === 0) expect(KEEPER_RIG_INKS[px[i] - 1], `${name} leaks at ${x},${y}`).toBe('outline')
      }
      // Flood it from any pixel: nothing is left over.
      const seen = new Uint8Array(px.length)
      const todo = [first]
      seen[first] = 1
      let found = 0
      while (todo.length > 0) {
        const i = todo.pop() as number
        found++
        for (const j of [i - 1, i + 1, i - KEEPER_RIG_W, i + KEEPER_RIG_W, i - KEEPER_RIG_W - 1, i - KEEPER_RIG_W + 1, i + KEEPER_RIG_W - 1, i + KEEPER_RIG_W + 1]) {
          if (px[j] > 0 && seen[j] === 0) {
            seen[j] = 1
            todo.push(j)
          }
        }
      }
      expect(found, `${name} is in pieces`).toBe(total)
      const floor = KEEPER_FLOOR_Y - KEEPER_BODY_TOP_Y - 1
      let feet = 0
      for (let x = -KEEPER_RIG_X; x < KEEPER_RIG_W - KEEPER_RIG_X; x++) if (at(px, x, floor) !== undefined) feet++
      expect(feet, `${name} stands`).toBeGreaterThan(15)
    }
  })

  it('keeps the dome where Pip lands, as wide as the landing counts, in every pose', () => {
    for (const [name, look] of Object.entries(MOMENTS)) {
      const px = picture(poseAt(look), 'lit')
      // Over the whole band there is something solid at the height of his feet, or within the curve of the glass.
      for (let x = DOME_X; x < DOME_X + 2 * KEEPER_DOME_HALF_W; x++) {
        let top = -1
        for (let y = DOME_Y; y < DOME_Y + 16 && top < 0; y++) if (at(px, x, y) !== undefined) top = y
        expect(top, `${name} at ${x}`).toBeGreaterThanOrEqual(DOME_Y)
        expect(top, `${name} at ${x}`).toBeLessThanOrEqual(DOME_Y + 8)
      }
      // And the middle of it is free to be seen and landed on.
      for (let x = DOME_X + 10; x < DOME_X + 24; x++) expect(at(px, x, DOME_Y - 1), `${name} covers the dome at ${x}`).toBeUndefined()
    }
  })

  it('shows gold on his back only while the dome is a target', () => {
    const gold = (dome: KeeperDomeLook): number => {
      const px = picture(poseAt({}), dome)
      let n = 0
      for (let y = DOME_Y; y < DOME_Y + 16; y++) for (let x = DOME_X; x < DOME_X + 36; x++) if (['amber', 'brassLight', 'cream', 'white'].includes(at(px, x, y) ?? '')) n++
      return n
    }
    expect(gold('lit')).toBeGreaterThan(250)
    expect(gold('dark')).toBeLessThan(5)
    // A shut dome is as dull as a dark one.
    expect(gold('shut')).toBeLessThan(5)
    expect(gold('cracked')).toBeLessThan(5)
    expect(gold('sunken')).toBeLessThan(5)
  })

  it('gives way under a landing: the middle of the dome sinks by half its height, and stays down when the light is out', () => {
    // The first row in which the skin shows, in the middle and at the roll beside it.
    const skin = (dome: KeeperDomeLook, x: number): number => {
      const px = picture(poseAt({}), dome)
      for (let y = DOME_Y; y < DOME_Y + 16; y++) if (['white', 'cream', 'brassLight', 'brassDark', 'earthLight'].includes(at(px, x, y) ?? '')) return y - DOME_Y
      return 16
    }
    const mid = KEEPER_DOME_BACK_PX
    expect(skin('lit', mid)).toBeLessThanOrEqual(2)
    expect(skin('pressed', mid)).toBeGreaterThanOrEqual(8)
    expect(skin('pressed', DOME_X + 1)).toBeLessThan(skin('pressed', mid))
    expect(skin('sunken', mid)).toBeGreaterThanOrEqual(8)
  })

  it('has a pose for every moment, each clearly another one', () => {
    const all = Object.entries(MOMENTS).map(([name, look]) => [name, picture(poseAt(look))] as const)
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        let n = 0
        for (let k = 0; k < all[i][1].length; k++) if (all[i][1][k] !== all[j][1][k]) n++
        expect(n, `${all[i][0]} and ${all[j][0]}`).toBeGreaterThan(150)
      }
    }
  })

  it('backs off with his head thrown back and his legs scuttling, and coils for a moment before he goes', () => {
    // The back-off: he keeps his eye on the corner behind him, head thrown back, and his feet off the floor.
    const back = poseAt(MOMENTS.back)
    expect(back.turn).toBeLessThan(0)
    expect(back.tilt).toBeLessThan(0)
    let off = 0
    for (let bodyX = 80; bodyX < 104; bodyX += 3) {
      const p = poseAt({ ...MOMENTS.back, bodyX })
      if (p.u1 > 0 || p.u2 > 0) off += 1
    }
    expect(off).toBeGreaterThan(3)
    // The last frames of the search: he is drawn down and back, ready to hurry off; the clock-watch pose,
    // which shares the search's sway, has no coil.
    const coil = poseAt({ phase: 'search', t: KEEPER_SEARCH_F - 1 })
    const plain = poseAt({ phase: 'clock-watch', t: KEEPER_SEARCH_F - 1 })
    expect(coil.duck).toBeGreaterThan(plain.duck + 2)
    expect(coil.lean).toBeLessThan(plain.lean - 2)
  })

  it('moves inside a moment, and stands still when motion is reduced', () => {
    for (const phase of ['push', 'search', 'hammer-up', 'stuck', 'scratch', 'ring-stay', 'ring-follow']) {
      const seen = new Set<string>()
      const held = new Set<string>()
      for (let t = 0; t < 60; t += 5) {
        const look = { phase, t, bodyX: 100 + (phase === 'push' ? t * 1.2 : 0), impatient: false }
        seen.add(picture(poseAt(look, 50 + t)).join())
        held.add(picture(poseAt({ ...look, bodyX: 100 }, 50 + t, true)).join())
      }
      expect(seen.size, phase).toBeGreaterThan(5)
      expect(held.size, phase).toBe(1)
    }
    // The impatient gesture with a ghost that cannot serve moves, and holds still for reduced motion.
    const seen = new Set<string>()
    const held = new Set<string>()
    for (let t = 0; t < 60; t += 5) {
      seen.add(picture(poseAt({ phase: 'ring-follow', impatient: true, t }, 50 + t)).join())
      held.add(picture(poseAt({ phase: 'ring-follow', impatient: true, t }, 50 + t, true)).join())
    }
    expect(seen.size).toBeGreaterThan(5)
    expect(held.size).toBe(1)
    // His eyes follow Pip: looking left of him and right of him differ in the pupils.
    expect(picture(poseAt({ phase: 'ring-follow', pipX: 40 })).join()).not.toBe(picture(poseAt({ phase: 'ring-follow', pipX: 300 })).join())
  })

  it('stays behind the wall he pushes: nose and paws end where it begins', () => {
    for (const look of [MOMENTS.push, MOMENTS.search, MOMENTS.knock, MOMENTS.claw, { phase: 'push-announce', t: 45 }]) {
      const px = picture(poseAt(look))
      // Only his feet may reach under it, by the length of a claw.
      for (let y = -KEEPER_RIG_Y; y < 78; y++) for (let x = KEEPER_BODY_W + 3; x < KEEPER_RIG_W - KEEPER_RIG_X; x++) expect(at(px, x, y), `${look.phase} at ${x},${y}`).toBeUndefined()
    }
  })

  it('goes under the floor whole', () => {
    expect(picture(poseAt({}), 'dark', 104).some((ink) => ink > 0)).toBe(false)
  })

  it('loses his armour piece by piece at the end, until only the timber is left', () => {
    let before = Infinity
    for (const shed of [0, 3, 5, 6, 7, 8]) {
      const n = Uint8Array.from(drawKeeperRig(poseAt({ phase: 'done', ending: 60 }), shed >= 5 ? 'gone' : 'cracked', 0, shed)).filter((ink) => ink > 0).length
      expect(n, `${shed} pieces off`).toBeLessThan(before)
      before = n
    }
    expect(before).toBeGreaterThan(200)
  })
})

describe('his cave', () => {
  it('is dark until the last hit, and the light then goes through it once, from left to right, without a jump', () => {
    expect(keeperLightAt(-1)).toBe(0)
    let last = 0
    for (let f = 0; f <= KEEPER_ENDING_F; f++) {
      const now = keeperLightAt(f)
      expect(now - last).toBeGreaterThanOrEqual(0)
      expect(now - last).toBeLessThan(8)
      last = now
    }
    expect(last).toBe(KEEPER_ROOM_RIGHT - KEEPER_ROOM_LEFT)
  })

  it('no lamp of his flashes: the glasses catch the light at most three times in two seconds', () => {
    let changes = 0
    let was = poseAt({ phase: 'hammer-up', t: 0 }).flash
    for (let t = 1; t <= 120; t++) {
      const now = poseAt({ phase: 'hammer-up', t }).flash
      if (now !== was) changes++
      was = now
    }
    expect(changes / 2).toBeLessThanOrEqual(3)
  })
})
