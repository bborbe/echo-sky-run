import { describe, expect, it } from 'vitest'
import { Juice, WALL_SIGN_F, type StepFacts } from './juice.ts'

const BOX = { x: 10, y: 10, w: 16, h: 16 }

/** The facts a death step produces. */
function death(): StepFacts {
  return {
    inputDir: 0,
    grounded: true,
    wasGrounded: true,
    prevVy: 0,
    vx: 0,
    vy: 0,
    player: BOX,
    stomps: [],
    died: true,
    deathBox: BOX,
    deathSuper: false,
    bigHit: false,
    baronHit: false,
    echoPlaced: null,
    echoRefused: false,
    blockHit: null,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    superForm: false,
  }
}

/** The facts a stomp step produces: a hit-stop, no death. */
function stomp(): StepFacts {
  return {
    ...death(),
    died: false,
    stomps: [{ kind: 'gear-goomba', x: 10, y: 10, w: 16, h: 16 }],
  }
}

describe('reduced motion gates the shake, not the timing', () => {
  it('shakes on a death when the setting is off', () => {
    const juice = new Juice()
    juice.observe(death())
    expect(juice.shake).toBeGreaterThan(0)
    const offset = juice.shakeOffset()
    expect(offset.x !== 0 || offset.y !== 0).toBe(true)
  })

  it('returns a zero offset on the same death step when the setting is on', () => {
    const juice = new Juice()
    juice.reducedMotion = true
    juice.observe(death())
    expect(juice.shake).toBeGreaterThan(0)
    expect(juice.shakeOffset()).toEqual({ x: 0, y: 0 })
  })

  it('still counts the shake down, so the death hold keeps its length', () => {
    const juice = new Juice()
    juice.reducedMotion = true
    juice.observe(death())
    const started = juice.shake
    juice.tickHold()
    expect(juice.shake).toBe(started - 1)
    expect(juice.dying()).toBe(true)
  })

  it('leaves a stomp hit-stop exactly as it was', () => {
    const withReduced = new Juice()
    withReduced.reducedMotion = true
    withReduced.observe(stomp())
    const plain = new Juice()
    plain.observe(stomp())

    expect(withReduced.hitStop).toBe(plain.hitStop)
    expect(withReduced.holding()).toBe(plain.holding())
    // A stomp does not shake today, at either setting.
    expect(withReduced.shake).toBe(0)
    expect(plain.shake).toBe(0)
  })
})

describe('reduced motion keeps the wall sign still', () => {
  /** The sign's sideways knock and opacity on every step it is up. */
  function looks(reduced: boolean): { knock: number; alpha: number }[] {
    const juice = new Juice()
    juice.reducedMotion = reduced
    juice.observe({
      ...death(),
      died: false,
      grounded: false,
      echoRefused: true,
      echoWall: { box: { x: 0, y: 26, w: 32, h: 4 }, parts: [{ x: 0, y: 26, w: 10, h: 4 }] },
    })
    const out: { knock: number; alpha: number }[] = []
    while (juice.wallSign !== null && out.length < 100) {
      out.push({ ...juice.wallSignLook() })
      juice.tick()
    }
    return out
  }

  it('knocks against the wall when the setting is off', () => {
    expect(looks(false).some((look) => look.knock !== 0)).toBe(true)
  })

  it('never moves or fades when the setting is on, and stays up just as long', () => {
    const still = looks(true)
    expect(still).toHaveLength(WALL_SIGN_F)
    expect(still.every((look) => look.knock === 0)).toBe(true)
    expect(still.every((look) => look.alpha === 1)).toBe(true)
    expect(looks(false).some((look) => look.alpha < 1)).toBe(true)
    expect(looks(false)).toHaveLength(WALL_SIGN_F)
  })
})
