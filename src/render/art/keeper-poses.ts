// Which pose the Prism Keeper takes at which moment of the fight. Pure: what the fight says about this frame goes
// in (`KeeperLook`), the pose he is on his way to comes out. `keeper-draw.ts` lets him move there.
//
// He is proud of his crown, afraid for his light, and cannot see past his own nose. So he puffs himself up before
// he pushes, holds his face right up against the wall to search, and looks worried whenever he is not sure.

import { KEEPER_SEARCH_F } from '../../boss/keeper.ts'
import { KEEPER_ENTRANCE_SETTLE_F } from '../../boss/keeper-entrance.ts'
import type { KeeperLook } from '../../game/sim.ts'
import { KEEPER_STAND, type KeeperPose } from './keeper-rig.ts'

type Mutable = { -readonly [K in keyof KeeperPose]: KeeperPose[K] }

/** How long a hit shows: the glasses slip, he yelps, and pushes them back up. */
export const KEEPER_HURT_F = 30
/** The knock on the wall: three taps and a grin. */
export const KEEPER_KNOCK_F = 54
/** The moments of the end, on its own clock. */
const END = { gasp: 18, look: 40, sag: 88 } as const

const wave = (t: number, period: number): number => Math.sin((t / period) * Math.PI * 2)
/** From 0 to 1 as `t` goes from `a` to `b`, slow at both ends. */
export const smooth = (t: number, a: number, b: number): number => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/** Steps as far as he has come: what stands on the floor stays where it stands. */
function walk(p: Mutable, forward: number): void {
  const a = (forward / 24) * Math.PI * 2
  p.f1 = 5 * Math.cos(a)
  p.u1 = Math.max(0, -Math.sin(a)) * 4
  p.f2 = -5 * Math.cos(a)
  p.u2 = Math.max(0, Math.sin(a)) * 4
}

/** Both paws flat on the wall in front of him. */
function hands(p: Mutable): void {
  p.ax = 48
  p.ay = 60
  p.aa = -78
  p.bx = 48
  p.by = 34
  p.ba = -82
}

/**
 * Write the pose for `look` into `p` and return how much of the way to it he goes in one frame. `clock` runs on when
 * the fight is over; `still` holds everything that only sways.
 */
export function keeperPose(look: KeeperLook, clock: number, still: boolean, p: Mutable): number {
  Object.assign(p, KEEPER_STAND)
  const t = still ? 40 : look.t
  const breath = still ? 0 : wave(clock, 110)
  p.duck = 0.8 + 0.8 * breath
  p.ay += breath
  p.by -= breath
  if (!still && clock % 170 < 6) p.lid = 1

  if (look.ending >= 0) return ending(look.ending, still, p)
  if (look.entrance >= 0) return entrancePose(look.entrance, p)
  if (look.hurt >= 0 && look.hurt < KEEPER_HURT_F) {
    // The yelp: everything flies up but the glasses.
    const back = smooth(look.hurt, 18, KEEPER_HURT_F)
    p.lean = -3
    p.duck = still ? 2 : 5 * wave(look.hurt, 14) * (1 - back)
    p.tilt = -12 * (1 - back)
    p.turn = 0.55
    p.brow = -1
    p.lid = 1
    p.mouth = 1 - 0.7 * back
    p.smile = -1
    p.slip = 7 * (1 - back)
    p.ax = 60
    p.ay = 50
    p.aa = -30
    p.bx = 60
    p.by = 12 + 10 * back
    p.ba = -60
    return 0.5
  }

  switch (look.phase) {
    case 'push-announce':
    case 'clock-announce': {
      // He plants his feet, swells up with a breath, and lays himself against the wall.
      announce(t, p)
      if (look.phase === 'clock-announce') {
        // Like a man with a skittle ball: the wall is drawn right back.
        p.lean = -8
        p.tilt = -8
        p.aa = -60
        p.ba = -60
      }
      return 0.2
    }
    case 'push':
      hands(p)
      walk(p, look.dir * look.bodyX)
      p.lean = 2
      p.duck = 4 + (still ? 0 : 1.6 * Math.sin((look.bodyX / 12) * Math.PI * 2))
      p.hx = -5
      p.hy = 2
      p.tilt = 7
      p.turn = 0.52
      p.brow = 1
      p.lid = 0.3
      p.mouth = 0.22
      p.smile = 0
      return 0.35
    case 'clock-throw': {
      // The push that sends it off, and then he looks after it, hands still out.
      const go = smooth(look.t, 0, 10) * (1 - smooth(look.t, 34, 64))
      p.lean = 8 * go
      p.duck += 2 * go
      p.ax += 14 * go
      p.ay -= 24 * go
      p.aa -= 110 * go
      p.bx += 12 * go
      p.by -= 32 * go
      p.ba -= 110 * go
      p.brow = 0.8
      p.lid = 0.25
      p.mouth = 0.6 * go
      p.f1 = -4 * go
      p.f2 = 6 * go
      return 0.35
    }
    case 'search':
    case 'clock-watch': {
      const wall = look.phase === 'search'
      if (look.strike >= 0) return strike(look.strike, wall, still, p)
      if (look.knock >= 0 && look.knock < KEEPER_KNOCK_F) {
        // Three taps with one claw, and he is very pleased with himself.
        hands(p)
        const tap = still ? 0 : Math.max(0, wave(look.knock, 14)) * (look.knock < 42 ? 1 : 0)
        p.ax = 48 - 9 * tap
        p.ay = 48
        p.aa = -20
        p.turn = 0.5
        p.lid = 0.3
        p.smile = 1
        p.mouth = 0.5
        p.brow = 0.3
        p.duck = 2
        return 0.5
      }
      // Nose to the wall, up and down it, and he cannot make it out.
      const up = still ? 0 : wave(t, 96)
      const look2 = still ? 0 : wave(t, 58)
      p.lean = 0
      p.duck = 5 + 5 * up
      p.tilt = 5 * look2
      p.brow = -0.9
      p.lid = 0
      p.smile = -0.5
      p.px = 0.8
      p.py = 0.75 * look2
      if (wall) {
        p.hx = -2
        p.turn = 0.64
        p.squash = 1
        p.bx = 48
        p.by = 58
        p.ba = -84
      } else {
        // The wall is far off: he shades his eyes and peers after it.
        p.hx = 2
        p.bx = 60
        p.by = 62
      }
      if (wall) {
        p.by = 30
        p.ax = 48
        p.ay = 62
        p.aa = -78
      }
      if (t > 60 && t % 120 > 60) {
        // And he scratches his chin over it.
        p.ax = 39 + (still ? 0 : 1.6 * wave(t, 14))
        p.ay = 45 + p.duck * 0.6
        p.aa = -50
        p.mouth = 0.2
      }
      if (wall && look.strike < 0) {
        // The last frames of the search, before he backs off: he draws himself down and back, ready to go.
        const coil = smooth(t, KEEPER_SEARCH_F - 12, KEEPER_SEARCH_F)
        if (coil > 0) {
          p.duck += 5 * coil
          p.lean -= 4 * coil
          p.hx -= 3 * coil
          p.tilt += 6 * coil
          p.brow = 0.6
          p.smile = -0.2
          p.ax = 40
          p.ay = 66
          p.aa = 60
        }
      }
      return 0.22
    }
    case 'back':
      // He hurries back to his start facing the corner he searched: leaning into the way he goes, his head
      // thrown back, his legs scuttling fast, and dust kicked up behind his heels (`keeper-draw.ts`).
      walk(p, look.dir * look.bodyX * 1.5)
      p.turn = -0.5
      p.brow = -0.5
      p.px = -0.8
      p.lean = -2
      p.duck = 3
      p.tilt = -5
      p.hy = 2
      return 0.35
    case 'turn':
    case 'clock-reset':
      if (look.over) {
        // Pip is behind him: he looks over his shoulder, and draws his head in for his light.
        p.turn = -0.85
        p.hx = 7
        p.brow = -0.7
        p.lid = 0
        p.px = -0.7
        p.py = 0.4
        p.smile = -0.6
        p.duck = 3 + breath
        p.ax = 40
        p.ay = 60
        p.aa = -150
        return 0.2
      }
      p.brow = 0.5
      p.duck = 2
      return 0.25
    case 'interlude':
      if (t >= 158) {
        // See? That is how it goes.
        p.smile = 1
        p.mouth = 0.6
        p.lid = 0.4
        p.tilt = still ? 0 : 5 * wave(t, 20)
        p.duck = -2
        p.ax = 44
        p.ay = 52
        p.aa = -170
        return 0.25
      }
      if (t >= 150) return let_go(p)
      if (t >= 58) return haul(t - 58, still, p)
      return conjure(look, clock, still, p)
    case 'ring-follow':
      if (look.impatient) {
        // A ghost that cannot serve: he keeps driving the ring and gets impatient with it.
        const c = still ? 1 : wave(t, 48)
        p.smile = 1
        p.mouth = 0.35
        p.tilt = 5
        p.brow = 0
        p.bx = 65
        p.by = 40 - 5 * c
        p.ba = -60 + 50 * c
        p.lean = 2
        return 0.3
      }
      return conjure(look, clock, still, p)
    case 'ring-stay':
    case 'cage-rise':
      return conjure(look, clock, still, p)
    case 'hammer-up':
      return haul(t, still, p)
    case 'hammer-down':
      return let_go(p)
    case 'stuck': {
      // Head down against the crystal, both claws in it to the root, and pulling.
      const pull = still ? 0 : (0.5 + 0.5 * wave(t, 44)) ** 2
      p.lean = 1 - 3 * pull
      p.duck = 22 - 4 * pull
      p.hx = 4
      p.hy = 5
      p.tilt = 22 - 14 * pull
      p.turn = 0.3
      p.brow = -0.8
      p.lid = pull > 0.3 ? 1 : 0.05
      p.mouth = 0.3 + 0.5 * pull
      p.smile = -1
      p.py = 0.6
      p.ax = 55
      p.ay = 70
      p.aa = -4
      p.bx = 55
      p.by = 56
      p.ba = -10
      p.f1 = -3 + 2 * pull
      p.f2 = 4 + (still ? 0 : 2 * wave(t, 10) * pull)
      return 0.3
    }
    case 'scratch':
      // Nobody in it? He is quite sure there was somebody in it.
      p.tilt = 12
      p.turn = 0.6
      p.brow = -0.8
      p.lid = 0
      p.py = -0.8
      p.px = 0.2
      p.smile = -0.5
      p.ax = 24 + (still ? 0 : 2 * wave(t, 12))
      p.ay = 13 + (still ? 0 : 2 * wave(t, 12))
      p.aa = -35
      return 0.3
    case 'burst':
      // He got him, and is nearly sorry.
      p.duck = 6
      p.brow = -0.5
      p.mouth = 0.4
      p.ax = 54
      p.ay = 74
      p.aa = 80
      return 0.35
    case 'recover':
      p.duck = 4
      p.brow = -0.6
      p.smile = -0.6
      p.bx = 50
      p.by = 20
      p.ba = -120
      return 0.2
    default:
      return 0.2
  }
}

/**
 * His entrance: the planted push-announce pose as he comes up out of the floor, the standing pose as he
 * settles, and then the push-announce's first frames as his wall grows and his name goes up — the fight's
 * own first frame starts from there. Existing poses only.
 */
function entrancePose(f: number, p: Mutable): number {
  if (f >= KEEPER_ENTRANCE_SETTLE_F) return announce(Math.min(f - KEEPER_ENTRANCE_SETTLE_F, 10), p)
  if (f < 52) return announce(0, p)
  // He has settled: standing (the turn's own pose), then planting his feet.
  if (f < 56) {
    p.brow = 0.5
    p.duck = 2
    return 0.25
  }
  return announce(Math.min(f - 56, 4), p)
}

/** The push-announce: he plants his feet, swells up with a breath, and lays himself against the wall. */
function announce(t: number, p: Mutable): number {
  const lay = smooth(t, 14, 36)
  hands(p)
  p.turn = 0.52
  p.brow = 0.9
  p.lid = 0.22
  p.lean = -6 + 6 * lay
  p.duck = -4 + 7 * lay
  p.smile = 0.7
  p.f1 = -4
  p.f2 = 3
  return 0.2
}

/** The claw goes up and stays there, shaking; then it comes down, and the shards stand up. */
function strike(f: number, wall: boolean, still: boolean, p: Mutable): number {
  p.brow = 1
  p.lid = 0.28
  p.turn = wall ? 0.52 : 0.8
  if (f < 75) {
    p.lean = -5
    p.duck = -2
    p.tilt = -6
    p.smile = 1
    p.mouth = 0.35 + 0.3 * smooth(f, 0, 60)
    p.bx = 46 + (still ? 0 : wave(f, 8) * smooth(f, 30, 75))
    p.by = -14
    p.ba = -62
    p.ax = 48
    p.ay = 60
    p.aa = wall ? -84 : 20
    return 0.2
  }
  p.lean = 5
  p.duck = 7
  p.hx = wall ? -5 : 0
  p.tilt = 10
  p.mouth = 0.9
  p.bx = wall ? 48 : 64
  p.by = 66
  p.ba = 60
  p.ax = wall ? 47 : 58
  p.ay = 74
  p.aa = 75
  return 0.6
}

/** The ring is his doing: both claws up, driving it, and his eyes on Pip wherever he stands. */
function conjure(look: KeeperLook, clock: number, still: boolean, p: Mutable): number {
  const c = still ? 0 : wave(clock, 40)
  p.brow = 0.5
  p.lid = 0.2
  p.lean = 3
  p.ax = 58
  p.ay = 50 + 3 * c
  p.aa = -10
  p.bx = 62
  p.by = 34 - 3 * c
  p.ba = -20
  p.smile = 0.8
  // The pupils follow Pip: forward in the picture is the way he faces.
  const mid = look.bodyX + 28
  const toward = look.dir > 0 ? look.pipX - mid : mid - look.pipX
  p.px = Math.max(-1, Math.min(1, toward / 44))
  p.py = 0.55
  return 0.2
}

/** Hand over hand on the chain that hoists the hammer. The glasses catch the light, slowly. */
function haul(t: number, still: boolean, p: Mutable): number {
  const c = still ? 0 : Math.cos((t / 26) * Math.PI * 2)
  p.lean = 4
  p.duck = 2 + 3 * Math.abs(c)
  p.turn = 0.7
  p.brow = 1
  p.lid = 0.1
  p.mouth = 0.25
  p.smile = 0.3
  p.py = -0.7
  p.ax = KEEPER_CHAIN_X
  p.ay = 46 - 10 * c
  p.aa = -80
  p.bx = KEEPER_CHAIN_X + 1
  p.by = 16 + 14 * c
  p.ba = -80
  p.flash = still || t % 40 >= 20 ? 1 : 0
  return 0.4
}
/** Where the chain hangs that he hauls on, from his box's left edge as he looks right. */
export const KEEPER_CHAIN_X = 67

/** He lets go, and both paws come down with it. */
function let_go(p: Mutable): number {
  p.lean = 7
  p.duck = 8
  p.tilt = 10
  p.brow = 1
  p.mouth = 1
  p.ax = 58
  p.ay = 70
  p.aa = 50
  p.bx = 64
  p.by = 64
  p.ba = 50
  return 0.5
}

/** His light is out of the dome: he turns to it, then his arms sink. */
function ending(f: number, still: boolean, p: Mutable): number {
  p.lid = 0
  p.brow = -1
  p.smile = -0.8
  if (f < END.gasp) {
    p.mouth = 1
    p.duck = 3
    p.slip = 2
    p.ax = 34
    p.ay = 40
    p.aa = -80
    p.bx = 58
    p.by = 38
    p.ba = -100
    return 0.4
  }
  p.turn = f < END.sag ? -0.9 : 0.2
  p.px = -0.4
  p.py = f < END.look ? 0.6 : -0.7
  p.mouth = f < END.sag ? 0.8 : 0.4
  p.duck = 4 + 10 * smooth(f, END.sag, 116) + (still ? 0 : 0.6 * wave(f, 8))
  p.ay = 66
  return 0.16
}
