import { describe, expect, it } from 'vitest'
import { groundUnder, moveBox, type Box } from '../physics/collision.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { createPlayer, NO_INPUT, stepPlayer } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  canPlaceEcho,
  canWarp,
  consumeWarp,
  createEchoField,
  ECHO_AIR_CHARGES,
  ECHO_LIFE_ASSIST_F,
  ECHO_LIFE_F,
  ECHO_W,
  echoBoxAt,
  echoLifeFor,
  echoPlatforms,
  isBlinking,
  placeEcho,
  refreshAirCharges,
  tickEchoes,
  WARP_HOLD_F,
  warpTarget,
  warpTargetPoint,
} from './echo.ts'

const OPEN = parseLevel([
  '................',
  '................',
  '................',
  '................',
  '################',
])

const WALL_AT_ROW_3 = parseLevel([
  '................',
  '................',
  '................',
  '....#...........',
  '################',
])

/** A player box in mid-air, well clear of the floor at y = 64. */
function airborne(x = 32, y = 20): Box {
  return { x, y, w: PLAYER_W, h: PLAYER_H }
}

describe('placement', () => {
  it('places an Echo mid-air and spends the charge', () => {
    const field = createEchoField()
    expect(field.airCharges).toBe(ECHO_AIR_CHARGES)

    expect(placeEcho(field, airborne(), OPEN)).toBe(true)
    expect(field.echoes).toHaveLength(1)
    expect(field.airCharges).toBe(0)
    expect(field.echoes[0].life).toBe(ECHO_LIFE_F)
  })

  it('lands the Echo as a thin top at the player feet', () => {
    const box = echoBoxAt(airborne(32, 20))
    expect(box.y).toBe(20 + PLAYER_H)
    // Centred on the player, and wider than he is — a platform exactly his width leaves no margin
    // to land on, which is what made Pip slide off it.
    expect(box.x + box.w / 2).toBe(32 + PLAYER_W / 2)
    expect(box.w).toBeGreaterThan(PLAYER_W)
    expect(box.h).toBe(4)
  })

  it('allows only one mid-air Echo per airtime', () => {
    const field = createEchoField()
    expect(placeEcho(field, airborne(32, 20), OPEN)).toBe(true)
    expect(canPlaceEcho(field, airborne(80, 20), OPEN)).toBe(false)
    expect(placeEcho(field, airborne(80, 20), OPEN)).toBe(false)
    expect(field.echoes).toHaveLength(1)
  })

  it('refuses a placement inside a wall', () => {
    const field = createEchoField()
    // Feet at y = 60, so the Echo top would sit inside the wall at row 3 (y 48..63).
    const inWall: Box = { x: 64, y: 44, w: PLAYER_W, h: PLAYER_H }
    expect(canPlaceEcho(field, inWall, WALL_AT_ROW_3)).toBe(false)
    expect(placeEcho(field, inWall, WALL_AT_ROW_3)).toBe(false)
    expect(field.echoes).toHaveLength(0)
    expect(field.airCharges).toBe(ECHO_AIR_CHARGES)
  })

  // The rule the operator kept: standing on solid ground, the Echo box lands at the feet and inside
  // the floor tile, so the placement is refused. The legibility cue is the only thing that changes —
  // the rule must still leave the field empty and the charge unspent.
  it('refuses a grounded placement, leaving the field and the charge untouched', () => {
    const field = createEchoField()
    // Feet on the floor top (row 4 starts at y = 64), so the Echo box would sit inside the tile.
    const onGround: Box = { x: 32, y: 64 - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    expect(canPlaceEcho(field, onGround, OPEN)).toBe(false)
    expect(placeEcho(field, onGround, OPEN)).toBe(false)
    expect(field.echoes).toHaveLength(0)
    expect(field.airCharges).toBe(ECHO_AIR_CHARGES)
  })
})

describe('air charge', () => {
  it('refreshes on solid ground', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)
    expect(field.airCharges).toBe(0)

    const onGround: Box = { x: 32, y: 48, w: PLAYER_W, h: PLAYER_H }
    refreshAirCharges(field, onGround, OPEN, [])
    expect(field.airCharges).toBe(ECHO_AIR_CHARGES)
  })

  it('does not refresh while standing on an Echo', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)

    const platforms = echoPlatforms(field)
    const onEcho: Box = { x: 32, y: platforms[0].y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    expect(groundUnder(onEcho, OPEN, platforms)).toBe('platform')

    refreshAirCharges(field, onEcho, OPEN, platforms)
    expect(field.airCharges).toBe(0)
  })
})

describe('lifetime', () => {
  it('is removed after 240 frames', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)

    for (let i = 0; i < ECHO_LIFE_F - 1; i++) tickEchoes(field)
    expect(field.echoes).toHaveLength(1)
    expect(field.echoes[0].life).toBe(1)

    tickEchoes(field)
    expect(field.echoes).toHaveLength(0)
  })

  it('blinks only for its last 60 frames', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)
    expect(isBlinking(field.echoes[0])).toBe(false)

    for (let i = 0; i < ECHO_LIFE_F - 60; i++) tickEchoes(field)
    expect(isBlinking(field.echoes[0])).toBe(true)
  })
})

describe('the lifetime assist', () => {
  it('places a 360 f Echo when on: alive after 359 steps, gone after 360', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN, echoLifeFor(true))
    expect(field.echoes[0].life).toBe(ECHO_LIFE_ASSIST_F)
    expect(field.echoes[0].maxLife).toBe(ECHO_LIFE_ASSIST_F)

    for (let i = 0; i < ECHO_LIFE_ASSIST_F - 1; i++) tickEchoes(field)
    expect(field.echoes).toHaveLength(1)
    expect(field.echoes[0].life).toBe(1)

    tickEchoes(field)
    expect(field.echoes).toHaveLength(0)
  })

  it('is the shipped 240 f with the assist off', () => {
    expect(echoLifeFor(false)).toBe(ECHO_LIFE_F)
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN, echoLifeFor(false))
    expect(field.echoes[0].life).toBe(ECHO_LIFE_F)

    for (let i = 0; i < ECHO_LIFE_F - 1; i++) tickEchoes(field)
    expect(field.echoes[0].life).toBe(1)
    tickEchoes(field)
    expect(field.echoes).toHaveLength(0)
  })
})

describe('the recharge assist', () => {
  it('refills the mid-air charge on Echo-platform ground when on', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)
    expect(field.airCharges).toBe(0)

    const platforms = echoPlatforms(field)
    const onEcho: Box = { x: 32, y: platforms[0].y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    refreshAirCharges(field, onEcho, OPEN, platforms, true)
    expect(field.airCharges).toBe(ECHO_AIR_CHARGES)
  })

  it("leaves today's rule alone when off: an Echo platform does not refill", () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)
    const platforms = echoPlatforms(field)
    const onEcho: Box = { x: 32, y: platforms[0].y - PLAYER_H, w: PLAYER_W, h: PLAYER_H }
    refreshAirCharges(field, onEcho, OPEN, platforms, false)
    expect(field.airCharges).toBe(0)
  })
})

describe('one-way top', () => {
  it('is solid when the player falls onto it', () => {
    const field = createEchoField()
    placeEcho(field, airborne(), OPEN)
    const platforms = echoPlatforms(field)

    const s = createPlayer(32, 0)
    for (let i = 0; i < 60; i++) stepPlayer(s, NO_INPUT, OPEN, platforms)

    expect(s.grounded).toBe(true)
    expect(s.y + PLAYER_H).toBe(platforms[0].y)
    expect(s.y + PLAYER_H).toBeLessThan(4 * 16) // landed on the Echo, not the floor
  })

  it('is passed through when the player rises into it', () => {
    const field = createEchoField()
    placeEcho(field, airborne(32, 20), OPEN)
    const platforms = echoPlatforms(field)

    const fromBelow: Box = { x: 32, y: 40, w: PLAYER_W, h: PLAYER_H }
    const r = moveBox(fromBelow, 0, -40, OPEN, platforms)
    expect(r.hitTop).toBe(false)
    expect(r.y).toBe(0)
  })
})

describe('warp', () => {
  /** Two live Echoes: A at x = 32, then B at x = 96, B placed last. */
  function twoEchoes() {
    const field = createEchoField()
    expect(placeEcho(field, airborne(32, 20), OPEN)).toBe(true)
    field.airCharges = ECHO_AIR_CHARGES // a ground touch between the two placements
    expect(placeEcho(field, airborne(96, 20), OPEN)).toBe(true)
    return field
  }

  it('warp-to-newest: the target is the most recently placed Echo, not the nearest', () => {
    const field = twoEchoes()
    const newest = field.echoes[1]
    expect(warpTarget(field)).toBe(newest)

    const box = consumeWarp(field, OPEN, PLAYER_H)
    expect(box).not.toBeNull()
    expect(box!.x).toBe(newest.x + (ECHO_W - PLAYER_W) / 2)
    expect(box!.y).toBe(newest.y - PLAYER_H)
  })

  it('echo-consumed-on-warp: the target is gone and the older Echo survives', () => {
    const field = twoEchoes()
    const oldest = field.echoes[0]

    expect(consumeWarp(field, OPEN, PLAYER_H)).not.toBeNull()
    expect(field.echoes).toHaveLength(1)
    expect(field.echoes[0]).toBe(oldest)
  })

  it('blocked-spot-refusal: a wall that moved into the Echo refuses the warp and eats nothing', () => {
    const field = createEchoField()
    placeEcho(field, airborne(32, 20), OPEN)
    // The Echo is where it was placed; a wall has since arrived in its box (row 3, x 64..79).
    const e = field.echoes[0]
    e.x = 64
    e.y = 48

    expect(canWarp(field, WALL_AT_ROW_3)).toBe(false)
    expect(consumeWarp(field, WALL_AT_ROW_3, PLAYER_H)).toBeNull()
    expect(field.echoes).toHaveLength(1)
  })

  it('blocked-spot-refusal: a piston that rose into the Echo refuses the warp and eats nothing', () => {
    const field = createEchoField()
    placeEcho(field, airborne(32, 20), OPEN)
    // A rod's body has since arrived in the Echo's box (64..96, 48..52) — it is not a tile, so only
    // the frame's solids can see it.
    const e = field.echoes[0]
    e.x = 64
    e.y = 48
    const rod = [{ x: 64, y: 32, w: 32, h: 32 }]

    expect(canWarp(field, OPEN, rod)).toBe(false)
    expect(consumeWarp(field, OPEN, PLAYER_H, rod)).toBeNull()
    expect(field.echoes).toHaveLength(1)
  })

  it('no-echo-refusal: a hold with nothing alive refuses and leaves the field empty', () => {
    const field = createEchoField()
    expect(warpTarget(field)).toBeNull()
    expect(canWarp(field, OPEN)).toBe(false)
    expect(consumeWarp(field, OPEN, PLAYER_H)).toBeNull()
    expect(field.echoes).toHaveLength(0)
  })

  it('tether-draws: the point is the newest Echo\'s top centre, and null once a solid blocks it', () => {
    const field = createEchoField()
    expect(warpTargetPoint(field, OPEN)).toBeNull()

    // Two placements, so the air charges must cover both — one charge would leave a single Echo and
    // make "newest vs oldest" untestable.
    field.airCharges = 2
    expect(placeEcho(field, airborne(32, 20), OPEN)).toBe(true)
    expect(placeEcho(field, airborne(80, 20), OPEN)).toBe(true)
    // Two live Echoes at different places: with one, "newest" and "oldest" are the same object and the
    // assertion below would pass without the rule.
    expect(field.echoes).toHaveLength(2)
    expect(field.echoes[0].x).not.toBe(field.echoes[1].x)
    const newest = field.echoes[field.echoes.length - 1]
    // The far end is the Echo the warp would take Pip to — its top centre, never the oldest.
    expect(warpTargetPoint(field, OPEN)).toEqual({ x: newest.x + ECHO_W / 2, y: newest.y })
    // A rod in that box draws nothing, exactly as it refuses the warp: the line and the rule agree.
    expect(warpTargetPoint(field, OPEN, [{ x: newest.x, y: newest.y - 8, w: ECHO_W, h: 16 }])).toBeNull()
  })

  it('tether-available: the predicate is true only while an Echo is alive and its spot is free', () => {
    const field = createEchoField()
    expect(canWarp(field, OPEN)).toBe(false)

    placeEcho(field, airborne(32, 20), OPEN)
    expect(canWarp(field, OPEN)).toBe(true)

    const e = field.echoes[0]
    e.x = 64
    e.y = 48
    expect(canWarp(field, WALL_AT_ROW_3)).toBe(false)
  })

  it('the hold threshold is the spec value, above a tap and below a deliberate hold', () => {
    expect(WARP_HOLD_F).toBe(12)
  })
})
