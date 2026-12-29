import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import {
  CHASER_BOT_H,
  CHASER_BOT_W,
  CRATE_CRAB_H,
  CRATE_CRAB_W,
  GEAR_GOOMBA_H,
  GEAR_GOOMBA_W,
  GLOW_BAT_H,
  GLOW_BAT_W,
  MIRROR_SLIME_H,
  MIRROR_SLIME_W,
  ROYAL_BEETLE_H,
  ROYAL_BEETLE_RAISED_H,
  ROYAL_BEETLE_W,
  ROYAL_CHASER_H,
  ROYAL_CHASER_W,
  GUST_WING_H,
  GUST_WING_W,
  HOOK_GULL_H,
  HOOK_GULL_W,
  SHELL_H,
  SHELL_W,
  SPIKE_BEETLE_H,
  SPIKE_BEETLE_W,
  STEAM_TURTLE_H,
  STEAM_TURTLE_W,
} from '../../game/enemies.ts'
import {
  PISTON_EXTEND_PX,
  PISTON_H,
  PISTON_W,
  WINDMILL_CYCLE_F,
  WINDMILL_RADIUS,
  WINDMILL_TREAD_W,
} from '../../game/props.ts'
import { SMALL_H, SMALL_W, SUPER_H, SUPER_W } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { CATALOGUE, animation } from './catalogue.ts'
import { PISTON_ARROW_DOWN, PISTON_ARROW_UP, PISTON_CALM_BAR, PISTON_TWO_BARS } from './props.ts'
import { ECHO_PLATFORM, RING_SEGMENTS, litSegments, ringFraction } from './fx.ts'
import { boundaryKeys, bottomRow, maskColours, maskSize, opaqueBounds, pixelDiff, unionBounds } from './mask.ts'
import { INK, INK_HEX } from './palette.ts'
import { tileShape } from './tiles.ts'

/** The animations that move — named here, so the catalogue cannot quietly mark one as held. */
const MOVING = new Set([
  ...['small', 'super'].flatMap((f) => ['idle', 'run', 'sprint', 'death', 'climb'].map((p) => `pip-${f}-${p}`)),
  'goomba-walk',
  'turtle-walk',
  'turtle-shell-kicked',
  'qblock-full',
  'checkpoint-open',
  'checkpoint-claimed',
  'checkpoint-super-open',
  'checkpoint-super-claimed',
  'cave-flag-super-claimed',
  'cave-flag-claimed',
  'live-slime-rest',
  'live-slime-crouch',
  'live-slime-swell',
  'guard-roll',
  'goal-flag',
  'echo-fading',
  'echo-refused',
  'echo-spawn-ring',
  'echo-timer-ring',
  'echo-spark',
  'dust',
  'spike-beetle-walk',
  'gust-wing-fly',
  'chaser-bot-walk',
  'crate-crab-walk',
  'crate-crab-windup',
  'hook-gull-fly',
  'hook-gull-lock',
  'hook-gull-guard',
  'nimbus-fly',
  'glow-bat-hover',
  'glow-bat-announce',
  'glow-bat-dive',
  'glow-bat-aura',
  'mirror-slime-rest',
  'mirror-slime-announce',
  'mirror-slime-leap',
  'mirror-slime-aura',
  'royal-beetle-walk',
  'royal-beetle-shake',
  'dream-eater-walk',
  'royal-chaser-roll',
  'royal-chaser-turn',
  'royal-chaser-ghost-roll',
  'royal-chaser-ghost-turn',
  'windmill-spin',
  'piston-legs',
  'piston-rotor',
  'echo-goggles',
  'fists-key',
  'fists-lamp-lit',
  'fists-body',
  'ferry-face',
  'ferry-pupil',
  'ferry-boiler',
  'ferry-foam',
  'ferry-flag',
  'ferry-shadow',
  'ferry-puff',
  'ferry-soot',
  'ferry-barrel',
  'ferry-hatch',
  'ferry-surrender',
  'fists-tail',
  'keeper-armor',
  'keeper-mole',
])

/** Two frames of a moving animation must differ by more than a stray pixel. */
const MIN_FRAME_DIFF_PX = 4

describe('the sprite catalogue', () => {
  it('holds only rectangular masks, one size per animation', () => {
    for (const anim of CATALOGUE) {
      if (anim.name === 'echo-spawn-ring' || anim.name === 'echo-timer-ring') continue
      const first = maskSize(anim.frames[0])
      for (const frame of anim.frames) {
        expect(maskSize(frame), anim.name).toEqual(first)
      }
    }
  })

  it('draws only with palette colours', () => {
    for (const anim of CATALOGUE) {
      for (const frame of anim.frames) {
        for (const hex of maskColours(frame, anim.keys)) {
          expect(INK_HEX.has(hex), `${anim.name} uses ${hex}`).toBe(true)
        }
      }
    }
  })

  it('flags exactly the named animations as moving', () => {
    const flagged = new Set(CATALOGUE.filter((a) => a.moves).map((a) => a.name))
    expect([...flagged].sort()).toEqual([...MOVING].sort())
  })

  it('gives every moving animation frames that really differ, and every held pose one frame', () => {
    for (const anim of CATALOGUE) {
      if (anim.moves) {
        expect(anim.frames.length, anim.name).toBeGreaterThanOrEqual(2)
        for (let i = 0; i < anim.frames.length; i++) {
          for (let j = i + 1; j < anim.frames.length; j++) {
            const a = anim.frames[i]
            const b = anim.frames[j]
            // Rings grow, so their frames differ in size; a size change is a difference.
            const diff = a.length === b.length && a[0].length === b[0].length ? pixelDiff(a, b) : Infinity
            expect(diff, `${anim.name} frames ${i} and ${j}`).toBeGreaterThanOrEqual(MIN_FRAME_DIFF_PX)
          }
        }
      } else if (anim.kind === 'character' || anim.kind === 'prop') {
        expect(anim.frames.length, anim.name).toBe(1)
      }
    }
  })

  it('outlines every character and prop in sepia, with at least three fill tones', () => {
    for (const anim of CATALOGUE) {
      if (anim.kind !== 'character' && anim.kind !== 'prop') continue
      anim.frames.forEach((frame, i) => {
        const offenders = boundaryKeys(frame).filter((key) => INK[anim.keys[key]] !== INK.outline)
        expect(offenders, `${anim.name}[${i}] has non-outline boundary pixels`).toEqual([])
        const fills = [...maskColours(frame, anim.keys)].filter((hex) => hex !== INK.outline)
        expect(fills.length, `${anim.name}[${i}] fill tones`).toBeGreaterThanOrEqual(3)
      })
    }
  })

  it('lists every animation the spec asks for', () => {
    const names = new Set(CATALOGUE.map((a) => a.name))
    for (const form of ['small', 'super']) {
      for (const pose of ['idle', 'run', 'sprint', 'jump', 'fall', 'land', 'death']) {
        expect(names.has(`pip-${form}-${pose}`), `pip-${form}-${pose}`).toBe(true)
      }
    }
    for (const name of [
      'echo-platform',
      'echo-fading',
      'echo-refused',
      'echo-spawn-ring',
      'echo-timer-ring',
      'goomba-walk',
      'goomba-squash',
      'turtle-walk',
      'turtle-shell',
      'turtle-shell-kicked',
      'qblock-full',
      'qblock-used',
      'mushroom',
      'checkpoint-open',
      'checkpoint-claimed',
      'goal-flag',
      'sign',
      'tile-top',
      'tile-edges',
      'spike-beetle-walk',
      'gust-wing-fly',
      'chaser-bot-walk',
      'crate-crab-walk',
      'crate-crab-windup',
      'crate-crab-snap',
      'crate-crab-claw',
      'hook-gull-fly',
      'hook-gull-lock',
      'hook-gull-guard',
      'hook-gull-dive',
      'nimbus-fly',
      'glow-bat-hover',
      'glow-bat-announce',
      'glow-bat-dive',
      'glow-bat-recover',
      'mirror-slime-rest',
      'mirror-slime-announce',
      'mirror-slime-leap',
      'mirror-slime-squash',
      'royal-beetle-walk',
      'royal-beetle-shake',
      'royal-beetle-spiked',
      'echo-switch',
      'echo-door',
      'hatch-shut',
      'hatch-open',
      'piston-head',
      'piston-legs',
      'piston-shoe',
      'piston-rotor',
      'windmill-spin',
      'windmill-tread',
      'map-path',
      'relic-coin-1',
      'relic-coin-2',
      'relic-coin-3',
      'map-node',
      'map-node-current',
    ]) {
      expect(names.has(name), name).toBe(true)
    }
  })
})

describe('hitbox and sprite sizes (spec § 4)', () => {
  /** The mask size, for the non-hazard size checks. */
  function spriteSize(name: string): { w: number; h: number } {
    return maskSize(animation(name).frames[0])
  }

  // The live hazards. The flattened Gear-Goomba is a corpse, not a hazard. The piston is deliberately
  // absent: its head is a surface a rider stands on, so its sprite is exactly its hitbox's height (the
  // test below) rather than the hazard's forgiving 85–90 % — a shorter drawn top than the solid one
  // reads as Pip sunk into the head.
  const hazards = [
    ['goomba-walk', GEAR_GOOMBA_W, GEAR_GOOMBA_H],
    ['turtle-walk', STEAM_TURTLE_W, STEAM_TURTLE_H],
    ['turtle-shell', SHELL_W, SHELL_H],
    ['turtle-shell-kicked', SHELL_W, SHELL_H],
    ['spike-beetle-walk', SPIKE_BEETLE_W, SPIKE_BEETLE_H],
    ['gust-wing-fly', GUST_WING_W, GUST_WING_H],
    ['chaser-bot-walk', CHASER_BOT_W, CHASER_BOT_H],
    ['crate-crab-walk', CRATE_CRAB_W, CRATE_CRAB_H],
    ['crate-crab-windup', CRATE_CRAB_W, CRATE_CRAB_H],
    ['crate-crab-snap', CRATE_CRAB_W, CRATE_CRAB_H],
    ['hook-gull-fly', HOOK_GULL_W, HOOK_GULL_H],
    ['hook-gull-lock', HOOK_GULL_W, HOOK_GULL_H],
    ['hook-gull-guard', HOOK_GULL_W, HOOK_GULL_H],
    ['hook-gull-dive', HOOK_GULL_W, HOOK_GULL_H],
    ['glow-bat-hover', GLOW_BAT_W, GLOW_BAT_H],
    ['mirror-slime-rest', MIRROR_SLIME_W, MIRROR_SLIME_H],
    ['royal-beetle-walk', ROYAL_BEETLE_W, ROYAL_BEETLE_H],
    ['royal-beetle-shake', ROYAL_BEETLE_W, ROYAL_BEETLE_H],
    ['royal-beetle-spiked', ROYAL_BEETLE_W, ROYAL_BEETLE_RAISED_H],
    ['royal-chaser-stand', ROYAL_CHASER_W, ROYAL_CHASER_H],
    ['royal-chaser-roll', ROYAL_CHASER_W, ROYAL_CHASER_H],
    ['royal-chaser-turn', ROYAL_CHASER_W, ROYAL_CHASER_H],
    ['royal-chaser-reach', ROYAL_CHASER_W, ROYAL_CHASER_H],
    ['royal-chaser-lookUp', ROYAL_CHASER_W, ROYAL_CHASER_H],
  ] as const

  it('keeps every hazard hitbox at 85–90 % of what is drawn, on each axis', () => {
    for (const [name, hitW, hitH] of hazards) {
      // The opaque box over all frames: transparent padding cannot inflate the sprite.
      const { w, h } = unionBounds(animation(name).frames)
      expect(hitW / w, `${name} width ${hitW}/${w}`).toBeGreaterThanOrEqual(0.85)
      expect(hitW / w, `${name} width ${hitW}/${w}`).toBeLessThanOrEqual(0.9)
      expect(hitH / h, `${name} height ${hitH}/${h}`).toBeGreaterThanOrEqual(0.85)
      expect(hitH / h, `${name} height ${hitH}/${h}`).toBeLessThanOrEqual(0.9)
    }
  })

  it('draws each hazard at exactly the spec § 4 sprite size', () => {
    const drawn = (name: string): { w: number; h: number } => {
      const { w, h } = unionBounds(animation(name).frames)
      return { w, h }
    }
    expect(drawn('goomba-walk')).toEqual({ w: 18, h: 18 })
    expect(drawn('turtle-walk')).toEqual({ w: 18, h: 27 })
    expect(drawn('turtle-shell')).toEqual({ w: 18, h: 18 })
    expect(drawn('turtle-shell-kicked')).toEqual({ w: 18, h: 18 })
    expect(drawn('spike-beetle-walk')).toEqual({ w: 18, h: 18 })
    expect(drawn('gust-wing-fly')).toEqual({ w: 18, h: 18 })
    expect(drawn('chaser-bot-walk')).toEqual({ w: 18, h: 18 })
    expect(drawn('crate-crab-walk')).toEqual({ w: 23, h: 18 })
    expect(drawn('crate-crab-windup')).toEqual({ w: 23, h: 18 })
    expect(drawn('crate-crab-snap')).toEqual({ w: 23, h: 18 })
    expect(drawn('crate-crab-claw')).toEqual({ w: 22, h: 12 })
    expect(drawn('hook-gull-fly')).toEqual({ w: 18, h: 18 })
    expect(drawn('hook-gull-lock')).toEqual({ w: 18, h: 18 })
    expect(drawn('hook-gull-guard')).toEqual({ w: 18, h: 18 })
    expect(drawn('hook-gull-dive')).toEqual({ w: 18, h: 18 })
    expect(drawn('glow-bat-hover')).toEqual({ w: 18, h: 18 })
    expect(drawn('glow-bat-announce')).toEqual({ w: 18, h: 18 })
    expect(drawn('glow-bat-dive')).toEqual({ w: 18, h: 18 })
    expect(drawn('glow-bat-recover')).toEqual({ w: 18, h: 18 })
    expect(drawn('mirror-slime-rest')).toEqual({ w: 18, h: 18 })
    expect(drawn('mirror-slime-announce')).toEqual({ w: 18, h: 18 })
    expect(drawn('mirror-slime-leap')).toEqual({ w: 18, h: 18 })
    expect(drawn('royal-beetle-walk')).toEqual({ w: 18, h: 18 })
    expect(drawn('royal-beetle-shake')).toEqual({ w: 18, h: 18 })
    expect(drawn('royal-beetle-spiked')).toEqual({ w: 18, h: 40 })
    for (const name of ['royal-chaser-stand', 'royal-chaser-roll', 'royal-chaser-turn', 'royal-chaser-reach', 'royal-chaser-lookUp', 'royal-chaser-ghost-stand', 'royal-chaser-ghost-roll', 'royal-chaser-ghost-turn', 'royal-chaser-ghost-reach', 'royal-chaser-ghost-lookUp']) {
      expect(drawn(name), name).toEqual({ w: 18, h: 40 })
    }
    expect(drawn('piston-head')).toEqual({ w: 36, h: PISTON_H })
  })

  it('draws the piston body exactly as tall as its hitbox, so a rider\'s feet land on its top row', () => {
    // The one hazard whose sprite is *not* 85–90 % on the vertical axis. Its head is a one-way top, so
    // a bottom-anchored taller sprite would put its drawn top above the solid top and read as Pip sunk
    // in by the difference. Width keeps the hazard convention (2 px a side over a 32 px box).
    const { w, h } = unionBounds(animation('piston-head').frames)
    expect(h).toBe(PISTON_H)
    expect(w / PISTON_W).toBeGreaterThanOrEqual(1.1)
    expect(w / PISTON_W).toBeLessThanOrEqual(1.15)
    // The head's top row is the solid top: an unbroken outline row, the full width of the sprite.
    expect(animation('piston-head').frames[0][0]).toBe('o'.repeat(36))
  })

  it('draws one pair of scissor legs per pixel of reach, each exactly as tall as that reach', () => {
    // The legs replace the rod. Frame `i` is the legs for a head `i + 3` px out (below 3 px nothing is
    // drawn), standing on the mask's last row, so the painter blits the frame's bottom rows between the
    // head's underside and the floor line. The tallest frame is the sim's full travel.
    const legs = animation('piston-legs').frames
    expect(legs).toHaveLength(PISTON_EXTEND_PX - 2)
    legs.forEach((frame, i) => {
      const reach = i + 3
      expect(maskSize(frame), `legs[${i}]`).toEqual({ w: 36, h: PISTON_EXTEND_PX })
      // Feet on the floor line, and something to see on the row right under the head.
      expect(bottomRow(frame), `legs[${i}] feet`).toBe(PISTON_EXTEND_PX - 1)
      expect(frame[PISTON_EXTEND_PX - reach].replaceAll('.', '').length, `legs[${i}] top row`).toBeGreaterThan(0)
      // Centred under the head and never wider than it.
      const box = opaqueBounds(frame)
      expect(Math.abs(box.x + box.w / 2 - 18), `legs[${i}] centre`).toBeLessThanOrEqual(0.5)
    })
    expect(unionBounds(legs).h).toBe(PISTON_EXTEND_PX)
    // The feet slide in as the head rises: the stance at full reach is narrower than near rest.
    expect(opaqueBounds(legs[legs.length - 1]).w).toBeLessThan(opaqueBounds(legs[0]).w)
  })

  it('gives the head a toothed crush face: rows 28–30 are hazard stripes (FX4)', () => {
    const head = animation('piston-head')
    const ink = (x: number, y: number): string => INK[head.keys[head.frames[0][y][x]]]
    // An outline row above the teeth, the sprite's own outline row below them.
    for (let x = 0; x < 36; x++) {
      expect(ink(x, 27), `row 27 col ${x}`).toBe(INK.outline)
      expect(ink(x, 31), `row 31 col ${x}`).toBe(INK.outline)
    }
    for (const y of [28, 29, 30]) {
      for (let x = 1; x <= 34; x++) {
        const want = Math.floor((x + y) / 3) % 2 === 0 ? INK.hazard : INK.hazardDark
        expect(ink(x, y), `row ${y} col ${x}`).toBe(want)
      }
    }
  })

  it('gives the head a dark inset window for the lift\'s next action, and the four 10 × 8 symbol sprites (H2)', () => {
    const head = animation('piston-head')
    const headInk = (x: number, y: number): string => INK[head.keys[head.frames[0][y][x]]]
    // The inset window: the deep-steel pane inside its outline frame, with a steel highlight on its top row.
    for (let y = 12; y <= 24; y++) {
      for (let x = 7; x <= 28; x++) expect(headInk(x, y), `window pixel ${x},${y}`).toBe(INK.steelDeep)
    }
    for (let x = 7; x <= 28; x++) expect(headInk(x, 11), `window highlight ${x}`).toBe(INK.steel)
    // No dial and no scale: only the pane's own steel is inside the window, its frame is outline.
    for (let y = 11; y <= 25; y++) {
      for (let x = 6; x <= 29; x++) {
        const ink = headInk(x, y)
        if (x === 6 || x === 29 || y === 25) expect(ink, `frame pixel ${x},${y}`).toBe(INK.outline)
        else expect([INK.steelDeep, INK.steel], `window pixel ${x},${y}`).toContain(ink)
      }
    }
    // The four symbols are 10 × 8 sprites in the catalogue: arrow up, calm bar, arrow down and the two-bar still sign.
    const names = ['piston-symbol-up', 'piston-symbol-calm', 'piston-symbol-down', 'piston-symbol-held']
    for (const name of names) expect(maskSize(animation(name).frames[0]), name).toEqual({ w: 10, h: 8 })
    expect(animation('piston-symbol-up').keys['#']).toBe('cream')
    expect(animation('piston-symbol-down').keys['#']).toBe('hazard')
    expect(animation('piston-symbol-calm').keys['#']).toBe('steelLight')
    expect(animation('piston-symbol-held').keys['#']).toBe('steelLight')
    // The arrow down is the arrow up turned over, so the two differ by shape and not only by colour; the
    // calm bar is one bar in the middle and the still sign two bars apart.
    expect([...PISTON_ARROW_DOWN].reverse()).toEqual([...PISTON_ARROW_UP])
    expect(PISTON_ARROW_UP).not.toEqual(PISTON_ARROW_DOWN)
    expect(PISTON_CALM_BAR.filter((row) => row.includes('#'))).toHaveLength(2)
    expect(PISTON_TWO_BARS.filter((row) => row.includes('#'))).toHaveLength(4)
    expect(PISTON_TWO_BARS).not.toEqual(PISTON_CALM_BAR)
    for (const rows of [PISTON_ARROW_UP, PISTON_ARROW_DOWN, PISTON_CALM_BAR, PISTON_TWO_BARS]) {
      expect(rows).toHaveLength(8)
      for (const row of rows) expect(row).toHaveLength(10)
    }
  })

  it('draws the shoe as a 36×5 plate with a slot, and the rotor base no wider than it, with two blade frames (M2)', () => {
    const shoe = animation('piston-shoe')
    expect(maskSize(shoe.frames[0])).toEqual({ w: 36, h: 5 })
    // The slot the sliding foot runs in: 22 px of outline in the plate's middle row.
    expect(shoe.frames[0][2].slice(9, 31)).toBe('o'.repeat(22))
    expect(INK[shoe.keys[shoe.frames[0][2][8]]]).toBe(INK.steel)

    const rotor = animation('piston-rotor')
    expect(rotor.frames).toHaveLength(2)
    for (const frame of rotor.frames) expect(maskSize(frame)).toEqual({ w: 36, h: 12 })
    // The blade is the bottom three rows: wide on frame 0, narrow on frame 1.
    const bladeW = (i: number): number => rotor.frames[i][10].replaceAll('.', '').length
    expect(bladeW(0)).toBe(2 * 16)
    expect(bladeW(1)).toBe(2 * 8)
    // The two wide blades never touch: a gap between them, and a clear column at each end of the row.
    expect(rotor.frames[0][10]).toMatch(/^\.o[^.]+o\.\.o[^.]+o\.$/)
  })

  it('draws the windmill around the circle its treads travel, and a tread as wide as its box', () => {
    // The wheel is scenery, not a hazard, so it has no hitbox ratio to hold. What it owes the sim is
    // the rim: the tread circle (radius `WINDMILL_RADIUS`) must lie inside every frame.
    for (const frame of animation('windmill-spin').frames) {
      const box = opaqueBounds(frame)
      expect(box.w).toBeGreaterThanOrEqual(2 * WINDMILL_RADIUS)
      expect(box.h).toBeGreaterThanOrEqual(2 * WINDMILL_RADIUS)
      expect(maskSize(frame)).toEqual({ w: 144, h: 144 })
    }
    expect(maskSize(animation('windmill-tread').frames[0]).w).toBe(WINDMILL_TREAD_W)
    // One drawn frame per simulation step of the quarter turn, so the sails turn as smoothly as the
    // treads they carry.
    expect(animation('windmill-spin').frames).toHaveLength(WINDMILL_CYCLE_F / 4)
  })

  it('never draws a hazard frame smaller than its hitbox', () => {
    for (const [name, hitW, hitH] of hazards) {
      animation(name).frames.forEach((frame, i) => {
        const box = opaqueBounds(frame)
        expect(box.w, `${name}[${i}] width`).toBeGreaterThanOrEqual(hitW)
        expect(box.h, `${name}[${i}] height`).toBeGreaterThanOrEqual(hitH)
      })
    }
  })

  it('stands every hazard and Pip on the hitbox floor: the mask bottom row is the feet', () => {
    for (const anim of CATALOGUE) {
      if (anim.kind !== 'character') continue
      anim.frames.forEach((frame, i) => {
        expect(bottomRow(frame), `${anim.name}[${i}]`).toBe(frame.length - 1)
      })
    }
  })

  it('draws Pip at least as large as his hitbox in both forms', () => {
    const small = spriteSize('pip-small-idle')
    const big = spriteSize('pip-super-idle')
    expect(small).toEqual({ w: 16, h: 16 })
    expect(big).toEqual({ w: 16, h: 28 })
    expect(small.w).toBeGreaterThanOrEqual(SMALL_W)
    expect(small.h).toBeGreaterThanOrEqual(SMALL_H)
    expect(big.w).toBeGreaterThanOrEqual(SUPER_W)
    expect(big.h).toBeGreaterThanOrEqual(SUPER_H)
  })

  it('draws the Echo platform exactly as large as the box Pip stands on', () => {
    expect(maskSize(ECHO_PLATFORM)).toEqual({ w: 32, h: 4 })
  })
})

describe('the Echo timer ring', () => {
  it('shows the life left: full at placement, half at 120 f, empty at 0', () => {
    expect(ringFraction(ECHO_LIFE_F)).toBe(1)
    expect(ringFraction(120)).toBe(0.5)
    expect(ringFraction(0)).toBe(0)
    expect(litSegments(ECHO_LIFE_F)).toBe(RING_SEGMENTS)
    expect(litSegments(120)).toBe(RING_SEGMENTS / 2)
    expect(litSegments(0)).toBe(0)
  })

  it('lights more ring pixels the more life is left', () => {
    const lit = animation('echo-timer-ring').frames.map((m) => m.join('').split('r').length - 1)
    for (let i = 1; i < lit.length; i++) expect(lit[i]).toBeGreaterThan(lit[i - 1])
  })
})

describe('auto-tiling', () => {
  const map = parseLevel(['......', '.##...', '.##.#.', '######'])

  it('puts grass on a cell with open sky above and earth under a solid one', () => {
    expect(tileShape(map, 1, 1).top).toBe(true)
    expect(tileShape(map, 1, 2).top).toBe(false)
  })

  it('edges the open sides and leaves shared sides plain', () => {
    expect(tileShape(map, 1, 1)).toMatchObject({ left: true, right: false })
    expect(tileShape(map, 2, 1)).toMatchObject({ left: false, right: true })
    expect(tileShape(map, 4, 2)).toMatchObject({ top: true, left: true, right: true })
  })

  it('puts grass on a wall that reaches the top row, though nobody gets over it', () => {
    expect(tileShape(parseLevel(['#.', '##']), 0, 0).top).toBe(true)
  })

  it('draws no underside at the bottom of the map', () => {
    expect(tileShape(map, 0, 3).bottom).toBe(false)
  })
})
