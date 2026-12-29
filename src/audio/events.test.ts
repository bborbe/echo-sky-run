import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F, WARP_HOLD_F } from '../echo/echo.ts'
import { createEnemy, GEAR_GOOMBA_H, SHELL_H, SHELL_W, type Enemy } from '../game/enemies.ts'
import { PISTON_CYCLE_F, PISTON_HALF_F, PISTON_WARN_F, pistonCycleT, pistonExtension } from '../game/props.ts'
import { createSim, stepSim, warpReady, type SimInput, type SimRules, type SimState } from '../game/sim.ts'
import { NO_ASSISTS } from '../game/assists.ts'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { OLD_LEVEL_1_1_ROWS } from '../levels/fixtures/old-level1-1.ts'
import { LEVEL_ROWS as LEVEL_3_1_ROWS } from '../levels/level3-1.level.ts'
import { LEVEL_ROWS as WARP_ROWS } from '../levels/test/test-warp.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { SoundWatcher } from './events.ts'
import type { SoundEvent } from './recipes.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** Open floor with the goal at the far right. */
const FLAT = parseLevel([
  '....................',
  '....................',
  '....................',
  '.S.................F',
  '####################',
])

/** A ? block over the spawn, as in the power tests. */
const BLOCK_MAP = parseLevel([
  '..........',
  '..?.......',
  '..........',
  '..S......F',
  '##########',
])

/** A checkpoint two tiles right of the spawn. */
const CHECKPOINT_MAP = parseLevel([
  '..........',
  '..........',
  '..........',
  '.S..C....F',
  '##########',
])

/** A piston four tiles right of the spawn — well inside its earshot. */
const PISTON_NEAR = parseLevel(['....................', 'S...p..............F', '####################'])

/**
 * Four rods in one row, all on phase 0, all inside earshot — the gym's shape. They reach full reach on
 * the same frame, so they must speak as one voice, not four retriggers of the same recipe.
 */
const PISTON_ROW = parseLevel(['..........', 'S........F', '..p.p.p.p.', '##########'])

/** The same rod thirty tiles out: further than a screen, so its cues do not carry. */
const FAR_COLS = 41
const PISTON_FAR = parseLevel([
  '.'.repeat(FAR_COLS),
  'S' + '.'.repeat(29) + 'p' + '.'.repeat(9) + 'F',
  '#'.repeat(FAR_COLS),
])

/** A pit right of the spawn: walking right falls in. */
const PIT_MAP = parseLevel([
  '..........',
  '..........',
  '..........',
  '.S.......F',
  '###....###',
])

type Script = (step: number, sim: SimState) => SimInput

/** Drive `steps` fixed steps through the watcher, the way `advance()` in main.ts does. */
function play(sim: SimState, steps: number, script: Script, watcher = new SoundWatcher()): SoundEvent[][] {
  const heard: SoundEvent[][] = []
  for (let i = 0; i < steps; i++) {
    const input = script(i, sim)
    watcher.before(sim, input)
    stepSim(sim, input)
    heard.push([...watcher.after(sim, input)])
  }
  return heard
}

/** Let Pip fall onto the floor and stand, so a scenario starts grounded. */
function settled(map: ReturnType<typeof parseLevel>): SimState {
  const sim = createSim(map)
  for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
  expect(sim.player.grounded).toBe(true)
  return sim
}

const all = (heard: SoundEvent[][]): SoundEvent[] => heard.flat()
const count = (heard: SoundEvent[][], e: SoundEvent): number => all(heard).filter((x) => x === e).length

describe('sound events from the fixed step', () => {
  it('raises nothing while Pip stands still', () => {
    expect(all(play(settled(FLAT), 120, () => IDLE))).toEqual([])
  })

  it('raises one jump on the frame the jump fires, and one land when he comes down', () => {
    const heard = play(settled(FLAT), 90, (i) => ({ ...IDLE, jump: i < 20, jumpPressed: i === 0 }))
    expect(heard[0]).toContain('jump')
    expect(count(heard, 'jump')).toBe(1)
    expect(count(heard, 'land')).toBe(1)
    const landAt = heard.findIndex((e) => e.includes('land'))
    expect(landAt).toBeGreaterThan(10)
  })

  it('hears a jump pressed just before landing, when the buffer fires it on touchdown', () => {
    const sim = settled(FLAT)
    const heard = play(sim, 120, (i, s) => {
      // First jump, then press again while still falling a few pixels above the floor.
      const late = i > 5 && !s.player.grounded && s.player.vy > 0 && s.player.y > 40
      return { ...IDLE, jump: true, jumpPressed: i === 0 || late }
    })
    expect(count(heard, 'jump')).toBeGreaterThanOrEqual(2)
  })

  it('places an Echo mid-air, refuses a second with no charge, and hears it expire once', () => {
    const sim = settled(FLAT)
    const heard = play(sim, ECHO_LIFE_F + 60, (i) => ({
      ...IDLE,
      jump: i < 10,
      jumpPressed: i === 0,
      echoPressed: i === 8 || i === 10,
    }))
    expect(heard[8]).toContain('echo-place')
    expect(heard[10]).toContain('echo-refuse')
    expect(count(heard, 'echo-place')).toBe(1)
    expect(count(heard, 'echo-refuse')).toBe(1)
    expect(count(heard, 'echo-expire')).toBe(1)
    expect(heard.findIndex((e) => e.includes('echo-expire'))).toBe(8 + ECHO_LIFE_F - 1)
  })

  it('bumps the ? block, raises the Mushroom, and hears it collected', () => {
    const sim = settled(BLOCK_MAP)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[][] = []
    // Same driver as the power tests: jump into the block, then chase the Mushroom as it walks right.
    for (let i = 0; i < 90 && sim.powers.mushrooms.length === 0; i++) {
      heard.push(...play(sim, 1, () => ({ ...IDLE, jump: true, jumpPressed: i === 0 }), watcher))
    }
    const bumpAt = heard.findIndex((e) => e.includes('block'))
    expect(bumpAt).toBeGreaterThan(0)
    expect(heard[bumpAt]).toContain('mushroom-appear')

    for (let i = 0; i < 400 && sim.power === 'small'; i++) {
      heard.push(...play(sim, 1, () => ({ ...IDLE, right: true }), watcher))
    }
    expect(sim.power).toBe('super')
    expect(count(heard, 'block')).toBe(1)
    expect(count(heard, 'mushroom-collect')).toBe(1)
  })

  it('hears a stomp', () => {
    const sim = settled(FLAT)
    sim.player.y -= 40
    sim.player.vy = 1
    const goomba: Enemy = createEnemy('gear-goomba', sim.player.x, sim.player.y + sim.player.h + 2)
    goomba.vx = 0
    sim.enemies.enemies.push(goomba)
    const heard = play(sim, 10, () => IDLE)
    expect(count(heard, 'stomp')).toBe(1)
    expect(goomba.y).toBeGreaterThan(0)
    expect(GEAR_GOOMBA_H).toBe(16)
  })

  it('hears a resting shell kicked away', () => {
    const sim = settled(FLAT)
    const shell = createEnemy('steam-turtle', sim.player.x + 20, sim.player.y + sim.player.h - SHELL_H)
    shell.mode = 'shell'
    shell.w = SHELL_W
    shell.h = SHELL_H
    shell.vx = 0
    sim.enemies.enemies.push(shell)
    const heard = play(sim, 40, () => ({ ...IDLE, right: true }))
    expect(count(heard, 'shell-kick')).toBe(1)
    expect(shell.mode).toBe('sliding')
  })

  it('hears a power-down, not a death, when Super Pip is hit', () => {
    const sim = settled(FLAT)
    sim.power = 'super'
    sim.player.y -= 12
    sim.player.h = 26
    const walker = createEnemy('gear-goomba', sim.player.x + 24, sim.player.y + sim.player.h - 16)
    sim.enemies.enemies.push(walker)
    const heard = play(sim, 60, () => IDLE)
    expect(count(heard, 'power-down')).toBe(1)
    expect(count(heard, 'death')).toBe(0)
    expect(sim.power).toBe('small')
  })

  it('hears a death, and nothing else on that step, when Small Pip is hit', () => {
    const sim = settled(FLAT)
    const walker = createEnemy('gear-goomba', sim.player.x + 24, sim.player.y + sim.player.h - 16)
    sim.enemies.enemies.push(walker)
    const heard = play(sim, 60, () => IDLE)
    const deathAt = heard.findIndex((e) => e.includes('death'))
    expect(deathAt).toBeGreaterThan(0)
    expect(heard[deathAt]).toEqual(['death'])
    expect(count(heard, 'power-down')).toBe(0)
  })

  it('hears a death in a pit, and no landing on the respawn', () => {
    const sim = settled(PIT_MAP)
    const heard = play(sim, 120, () => ({ ...IDLE, right: true }))
    const deathAt = heard.findIndex((e) => e.includes('death'))
    expect(deathAt).toBeGreaterThan(0)
    expect(heard[deathAt]).toEqual(['death'])
  })

  it('hears the checkpoint once, the first time it is claimed', () => {
    const sim = settled(CHECKPOINT_MAP)
    const heard = play(sim, 120, (i) => ({ ...IDLE, right: i < 40, left: i >= 60 && i < 80 }))
    expect(count(heard, 'checkpoint')).toBe(1)
  })

  it('hears the goal once, and nothing after the run is frozen', () => {
    const sim = settled(FLAT)
    const heard = play(sim, 600, () => ({ ...IDLE, right: true }))
    const goalAt = heard.findIndex((e) => e.includes('goal'))
    expect(goalAt).toBeGreaterThan(0)
    expect(count(heard, 'goal')).toBe(1)
    expect(all(heard.slice(goalAt + 1))).toEqual([])
  })

  it('raises 1-1 events along a plain run of the real level', () => {
    const sim = createSim(parseLevel(OLD_LEVEL_1_1_ROWS))
    const heard = play(sim, 400, (i) => ({ ...IDLE, right: true, jump: true, jumpPressed: i % 40 === 0 }))
    expect(count(heard, 'jump')).toBeGreaterThan(0)
    expect(count(heard, 'land')).toBeGreaterThan(0)
  })

  it('hears a piston: the warning hiss before the rise, the clank as the head reaches full reach', () => {
    const sim = settled(PISTON_NEAR)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!
    const watcher = new SoundWatcher()
    const heard: SoundEvent[][] = []
    const ts: number[] = []
    const exts: number[] = []
    for (let i = 0; i < 130; i++) {
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      ts.push(pistonCycleT(piston, sim.frames))
      exts.push(pistonExtension(piston, sim.frames))
      heard.push([...watcher.after(sim, IDLE)])
    }
    expect(count(heard, 'piston-warn')).toBe(1)
    expect(count(heard, 'piston')).toBe(1)

    const fullReach = Math.max(...exts)
    const clankAt = heard.findIndex((e) => e.includes('piston'))
    expect(clankAt).toBeGreaterThanOrEqual(0)
    // The clank marks the strike, not the rest: it lands on the frame the head reaches full reach.
    expect(ts[clankAt]).toBe(PISTON_HALF_F)
    expect(exts[clankAt]).toBe(fullReach)

    // And never on the retracted bottom, the first frame of the rise.
    expect(heard.some((e, i) => e.includes('piston') && ts[i] === 1)).toBe(false)

    // The hiss is the cue for the rise, so it still lands in the warning window before it.
    const warnAt = heard.findIndex((e) => e.includes('piston-warn'))
    expect(warnAt).toBeGreaterThanOrEqual(0)
    expect(ts[warnAt]).toBe(PISTON_CYCLE_F - PISTON_WARN_F)
  })

  it('speaks once for a row of in-step rods, not once per rod', () => {
    // Measured on the gym: six phase-0 rods fired six `piston` events on the same frame, and the engine
    // cuts a retriggered recipe — so the burst arrived as a stutter, not a clank.
    const heard = play(settled(PISTON_ROW), 130, () => IDLE)
    expect(count(heard, 'piston')).toBe(1)
    expect(count(heard, 'piston-warn')).toBe(1)
  })

  it('keeps a piston further than a screen away silent', () => {
    const heard = play(settled(PISTON_FAR), 130, () => IDLE)
    expect(count(heard, 'piston')).toBe(0)
    expect(count(heard, 'piston-warn')).toBe(0)
  })

  it('plays the jump cue on a jump off the net, not on a grab from the ground, and not on a drop', () => {
    const NET = parseLevel([
      '.........F',
      '.....R....',
      '.....R....',
      '.....R....',
      '.....R....',
      '..S..R....',
      '##########',
    ])
    const watcher = new SoundWatcher()
    const step = (sim: SimState, input: SimInput): SoundEvent[] => {
      watcher.before(sim, input)
      stepSim(sim, input)
      return [...watcher.after(sim, input)]
    }
    const grab = (): SimState => {
      const sim = createSim(NET)
      for (let i = 0; i < 4; i++) step(sim, IDLE)
      for (let i = 0; i < 40 && sim.player.x + 12 <= 5 * 16 + 2; i++) step(sim, { ...IDLE, right: true })
      // ArrowUp on the ground: up + jumpPressed. It grabs the net, so there is no jump.
      const heard = step(sim, { ...IDLE, up: true, jump: true, jumpPressed: true })
      expect(sim.player.climb).toBe(true)
      expect(heard).not.toContain('jump')
      for (let i = 0; i < 8; i++) step(sim, { ...IDLE, up: true })
      return sim
    }
    // A real jump off (Space, no down) plays the jump cue.
    const jumpSim = grab()
    const jumped = step(jumpSim, { ...IDLE, jump: true, jumpPressed: true })
    expect(jumpSim.player.climb).toBe(false)
    expect(jumped).toContain('jump')
    // Down plus jump drops with no jump cue.
    const dropSim = grab()
    const dropped = step(dropSim, { ...IDLE, down: true, jump: true, jumpPressed: true })
    expect(dropSim.player.climb).toBe(false)
    expect(dropped).not.toContain('jump')
    // The control: a plain ground jump still plays it.
    const flat = createSim(FLAT)
    for (let i = 0; i < 4; i++) step(flat, IDLE)
    expect(step(flat, { ...IDLE, jump: true, jumpPressed: true })).toContain('jump')
  })

  it('reuses one event list across steps (the step path allocates nothing)', () => {
    const sim = settled(FLAT)
    const watcher = new SoundWatcher()
    const list = watcher.events
    for (let i = 0; i < 60; i++) {
      const input = { ...IDLE, jump: true, jumpPressed: i % 20 === 0 }
      watcher.before(sim, input)
      stepSim(sim, input)
      expect(watcher.after(sim, input)).toBe(list)
    }
  })
})

describe('the refusal sound is the bubble’s own moment', () => {
  /** Jump, leave an Echo mid-air, then tap the Echo key: the press may begin a warp hold. */
  function midAirTap(level: '3-1'): { sim: SimState; heard: SoundEvent[][] } {
    const sim = createSim(parseLevel(LEVEL_3_1_ROWS), undefined, simRulesFor(level))
    const heard = play(sim, 16, (i) => {
      if (i === 0) return { ...IDLE, jump: true, jumpPressed: true }
      if (i < 7) return { ...IDLE, jump: true }
      if (i === 7) return { ...IDLE, jump: true, echoPressed: true }
      if (i === 12) return { ...IDLE, echoPressed: true, echoHeldF: 1 }
      if (i === 13) return { ...IDLE, echoHeldF: 0 }
      return IDLE
    })
    return { sim, heard }
  }

  it('a tap whose press may warp: silent at the press, one refuse on the release frame', () => {
    const { sim, heard } = midAirTap('3-1')
    expect(heard[7], 'the mid-air press placed an Echo').toContain('echo-place')
    expect(sim.field.airCharges, 'the mid-air Echo spent the charge').toBe(0)
    expect(warpReady(sim), 'the warp is on offer').toBe(true)
    expect(heard[12], 'nothing at the press').not.toContain('echo-refuse')
    expect(heard[13], 'the refuse sound comes with the bubble at the release').toContain('echo-refuse')
    expect(count(heard, 'echo-refuse')).toBe(1)
  })

  it('a hold that fires the warp: no refuse sound on any frame', () => {
    const sim = createSim(parseLevel(LEVEL_3_1_ROWS), undefined, simRulesFor('3-1'))
    const watcher = new SoundWatcher()
    play(sim, 8, (i) => {
      if (i === 0) return { ...IDLE, jump: true, jumpPressed: true }
      if (i < 7) return { ...IDLE, jump: true }
      return { ...IDLE, jump: true, echoPressed: true }
    }, watcher)
    expect(sim.field.echoes).toHaveLength(1)
    const heard = play(sim, WARP_HOLD_F, (i) => ({ ...IDLE, echoPressed: i === 0, echoHeldF: i + 1 }), watcher)
    expect(sim.warpFired, 'the warp fired on the hold frame').toBe(true)
    expect(count(heard, 'echo-refuse'), 'the press became a warp: nothing is refused').toBe(0)
    expect(count(heard, 'warp')).toBe(1)
  })

  it('a hold the room refuses to warp: no placement refusal sound at the press', () => {
    const sim = createSim(parseLevel(WARP_ROWS), undefined, simRulesFor('test-warp'))
    for (let i = 0; i < 600 && sim.player.x < 320; i++) stepSim(sim, { ...IDLE, right: true })
    let placed = false
    for (let i = 0; i < 45; i++) {
      const atApex = sim.player.vy >= 0 && sim.player.y < 120 && !placed
      stepSim(sim, { ...IDLE, jump: i < 2, jumpPressed: i === 0, echoPressed: atApex })
      if (atApex) placed = true
    }
    for (let i = 0; i < 40; i++) stepSim(sim, { ...IDLE, left: true })
    for (let i = 0; i < 120 && Math.abs(sim.player.vx) > 0.01; i++) stepSim(sim, IDLE)
    let guard = 0
    while (guard++ < 240 && sim.field.echoes.length > 0 && warpReady(sim)) stepSim(sim, IDLE)
    expect(warpReady(sim), 'the rod blocks the warp').toBe(false)
    expect(sim.field.echoes, 'the Echo is still alive').toHaveLength(1)
    const heard = play(sim, WARP_HOLD_F, (i) => ({ ...IDLE, echoPressed: i === 0, echoHeldF: i + 1 }))
    expect(sim.warpFired).toBe(true)
    expect(sim.warpRefused, 'the warp was refused').toBe(true)
    expect(count(heard, 'echo-refuse'), 'a press that became a warp never plays the placement refusal').toBe(0)
  })

  /** A flat room for World 5's supply: floor at row 8, spawn at col 3. */
  const SUPPLY_ROOM = parseLevel([
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '...S..............F.',
    '####################',
    '####################',
  ])
  const ONE_ECHO_ROOM = { echoes: 1, picture: 'stands', sign: { col: 1, row: 1 }, won: [] } as const

  /** Jump, leave the room's only Echo mid-air (spending the supply), then press again. */
  function spentSupply(warp: boolean): SoundEvent[][] {
    const sim = createSim(SUPPLY_ROOM, undefined, warp ? { warp: true, echoRooms: [ONE_ECHO_ROOM] } : { echoRooms: [ONE_ECHO_ROOM] })
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    const heard = play(sim, 20, (i) => {
      if (i === 0) return { ...IDLE, jump: true, jumpPressed: true }
      if (i < 7) return { ...IDLE, jump: true }
      if (i === 7) return { ...IDLE, jump: true, echoPressed: true }
      if (i === 12) return warp ? { ...IDLE, echoPressed: true, echoHeldF: 1 } : { ...IDLE, echoPressed: true }
      if (i === 13) return warp ? { ...IDLE, echoHeldF: 0 } : IDLE
      return IDLE
    })
    expect(heard[7], 'the mid-air press spent the room’s Echo').toContain('echo-place')
    expect(sim.echoesLeft).toBe(0)
    return heard
  }

  it('World 5 spent supply with no warp: the refuse sound at the press', () => {
    const heard = spentSupply(false)
    expect(heard[12], 'the bubble and the sound at the press').toContain('echo-refuse')
    expect(count(heard, 'echo-refuse')).toBe(1)
  })

  it('World 5 spent supply with the warp on offer: silent at the press, the refuse sound at the release', () => {
    const heard = spentSupply(true)
    expect(heard[12], 'nothing at the press').not.toContain('echo-refuse')
    expect(heard[13], 'the refuse sound comes with the bubble at the release').toContain('echo-refuse')
    expect(count(heard, 'echo-refuse')).toBe(1)
  })
})

describe('the Relic Coin chime', () => {
  // Two Relic Coins on the floor before the goal: walking right touches each in turn.
  const COINS = parseLevel(['..........', '..........', '..........', '.S.c.c...F', '##########'])

  it('plays the coin chime on the exact step each Relic Coin is taken, once per coin', () => {
    const sim = createSim(COINS)
    const watcher = new SoundWatcher()
    const takenAt: number[] = []
    for (let i = 0; i < 200 && sim.relicCoins.collected < 2; i++) {
      const input = { ...IDLE, right: true }
      watcher.before(sim, input)
      const before = sim.relicCoins.collected
      stepSim(sim, input)
      const events = [...watcher.after(sim, input)]
      const took = sim.relicCoins.collected - before
      if (took > 0) {
        expect(events.filter((e) => e === 'coin'), `step ${i} took ${took}`).toHaveLength(took)
        takenAt.push(i)
      } else {
        expect(events, `step ${i} took nothing`).not.toContain('coin')
      }
    }
    expect(sim.relicCoins.collected).toBe(2)
    expect(takenAt).toHaveLength(2)
    expect(takenAt[0]).not.toBe(takenAt[1])
  })

  it('plays one chime when one step takes two coins together', () => {
    const sim = createSim(COINS)
    for (let i = 0; i < 30; i++) stepSim(sim, IDLE) // settle on the floor
    // Both coins under Pip's box: the one step takes both, and still plays one chime.
    sim.relicCoins.coins.splice(
      0,
      sim.relicCoins.coins.length,
      { x: sim.player.x, y: sim.player.y, collected: false },
      { x: sim.player.x, y: sim.player.y, collected: false },
    )
    const watcher = new SoundWatcher()
    watcher.before(sim, IDLE)
    stepSim(sim, IDLE)
    const events = [...watcher.after(sim, IDLE)]
    expect(sim.relicCoins.collected).toBe(2)
    expect(events.filter((e) => e === 'coin')).toHaveLength(1)
  })

  it('still chimes on the step that kills him: the pickup runs before the damage', () => {
    // Find the step on which the Gear-Goomba's walk reaches Pip.
    const probe = settled(FLAT)
    probe.enemies.enemies.push(createEnemy('gear-goomba', probe.player.x + 24, probe.player.y + probe.player.h - 16))
    let deathStep = -1
    for (let i = 0; i < 60 && deathStep < 0; i++) {
      const before = probe.deaths
      stepSim(probe, IDLE)
      if (probe.deaths > before) deathStep = i
    }
    expect(deathStep).toBeGreaterThan(0)
    // Replay it, with a Relic Coin under Pip on the killing step: one step takes the coin and kills him.
    const sim = settled(FLAT)
    sim.enemies.enemies.push(createEnemy('gear-goomba', sim.player.x + 24, sim.player.y + sim.player.h - 16))
    const watcher = new SoundWatcher()
    let events: SoundEvent[] = []
    for (let i = 0; i <= deathStep; i++) {
      if (i === deathStep) sim.relicCoins.coins.splice(0, 0, { x: sim.player.x, y: sim.player.y, collected: false })
      watcher.before(sim, IDLE)
      stepSim(sim, IDLE)
      events = [...watcher.after(sim, IDLE)]
    }
    expect(sim.deaths).toBe(1)
    expect(sim.relicCoins.collected).toBe(1)
    expect(events).toContain('death')
    expect(events).toContain('coin')
  })

  it('is silent on the frames no coin is taken', () => {
    const sim = createSim(COINS)
    const heard = play(sim, 60, () => IDLE)
    expect(all(heard)).not.toContain('coin')
  })
})

describe('the secret switch chime', () => {
  // A secret switch one tile right of the spawn: walking right touches it once.
  const SWITCH = parseLevel(['..........', '..........', '..........', '.SX......F', '##########'])

  it('plays secret-found on the exact step the switch is first touched, once for the run', () => {
    const sim = createSim(SWITCH)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[] = []
    let touchedAt = -1
    for (let i = 0; i < 200 && touchedAt < 0; i++) {
      const input = { ...IDLE, right: true }
      watcher.before(sim, input)
      const before = sim.secretSwitchTouched
      stepSim(sim, input)
      const events = [...watcher.after(sim, input)]
      if (!before && sim.secretSwitchTouched) {
        touchedAt = i
        expect(events, `step ${i} touched the switch`).toContain('secret-found')
      } else {
        expect(events, `step ${i} touched nothing`).not.toContain('secret-found')
      }
      heard.push(...events)
    }
    expect(touchedAt).toBeGreaterThanOrEqual(0)
    // Standing on the switch afterwards raises nothing more: the latch is the run's.
    const rest = play(sim, 60, () => IDLE, watcher)
    expect(count(rest, 'secret-found')).toBe(0)
    expect(heard.filter((e) => e === 'secret-found')).toHaveLength(1)
  })

  it('is silent on a level with no secret switch', () => {
    const heard = play(settled(FLAT), 120, () => ({ ...IDLE, right: true }))
    expect(all(heard)).not.toContain('secret-found')
  })
})

describe('a wide plate whose gate shuts (B-1 step 6: the bell\'s gate, a lost weight)', () => {
  // Open floor, a plate at cols 5-6, its gate at col 12. Walking over the plate opens the gate; walking
  // off it shuts the gate again — the heavy gate-shut speaks, in place of the light click, heard where
  // he is. A one-tile plate keeps the plain click, and a declared gear-and-gate pair speaks gate-shut too.
  const ROOM = parseLevel([
    '....................',
    '....................',
    '....................',
    '....................',
    '.S..........D.....F.',
    '####################',
  ])
  const GEAR_ROOM = parseLevel([
    '....................',
    '....................',
    '....................',
    '....................',
    '.S...s......D.....F.',
    '####################',
  ])
  /** Play a run, keeping each frame's sound beside the door's open state after that frame. */
  const runWithDoors = (
    map: ReturnType<typeof parseLevel>,
    rules: SimRules,
    stopX: number,
  ): { heard: SoundEvent[][]; door: boolean[] } => {
    const sim = createSim(map, NO_ASSISTS, rules)
    for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[][] = []
    const door: boolean[] = []
    for (let i = 0; i < 300; i++) {
      const input = { ...IDLE, right: sim.player.x < stopX * TILE }
      watcher.before(sim, input)
      stepSim(sim, input)
      heard.push([...watcher.after(sim, input)])
      door.push(sim.switches.doors[0]!.open)
    }
    return { heard, door }
  }
  const run = (map: ReturnType<typeof parseLevel>, rules: SimRules, stopX: number): SoundEvent[][] =>
    runWithDoors(map, rules, stopX).heard

  it('speaks gate-shut on the exact frame the gate closes, and echo-door only on the opening (never both)', () => {
    const { heard, door } = runWithDoors(ROOM, { plates: [{ col: 5, row: 4, tiles: 2 }] }, 9)
    const shutAt = heard.findIndex((e) => e.includes('gate-shut'))
    expect(shutAt).toBeGreaterThan(0)
    expect(door[shutAt], 'the gate is shut on the gate-shut frame itself').toBe(false)
    expect(door[shutAt - 1], 'the gate was open the frame before').toBe(true)
    expect(heard[shutAt], 'one sound for the closing gate').not.toContain('echo-door')
    expect(count(heard, 'gate-shut')).toBe(1)
    expect(count(heard, 'echo-door'), 'the opening click only').toBe(1)
    // no gate-shut while the gate opens and stands open
    expect(heard.slice(0, shutAt).some((e) => e.includes('gate-shut'))).toBe(false)
    // the opening is the echo-door frame, before the shut, on the frame the gate opens
    const openAt = heard.findIndex((e) => e.includes('echo-door'))
    expect(openAt).toBeLessThan(shutAt)
    expect(door[openAt], 'the gate is open on the echo-door frame').toBe(true)
  })

  it('a one-tile plate keeps the plain echo-door alone', () => {
    const heard = run(ROOM, { plates: [{ col: 5, row: 4, tiles: 1 }] }, 9)
    expect(count(heard, 'echo-door')).toBe(2)
    expect(count(heard, 'gate-shut')).toBe(0)
  })

  it('a declared gear-and-gate pair speaks gate-shut on the close too; an undeclared gear keeps echo-door', () => {
    const cued = run(GEAR_ROOM, { gateCues: [{ switchCol: 5, gateCol: 12 }] }, 9)
    expect(count(cued, 'gate-shut')).toBe(1)
    expect(count(cued, 'echo-door')).toBe(1)
    const shutAt = cued.findIndex((e) => e.includes('gate-shut'))
    expect(cued[shutAt]).not.toContain('echo-door')
    const plain = run(GEAR_ROOM, {}, 9)
    expect(count(plain, 'gate-shut')).toBe(0)
    expect(count(plain, 'echo-door')).toBe(2)
  })

  it('a new run starts silent on the shell\'s reused watcher: no gate-shut for the gate the old run left open', () => {
    // The shell keeps one watcher across a restart: the old run leaves its gate open, then a fresh sim
    // (fresh doors, closed) steps through the same watcher — nothing is heard for the old gate.
    const watcher = new SoundWatcher()
    const first = createSim(ROOM, NO_ASSISTS, { plates: [{ col: 5, row: 4, tiles: 2 }] })
    for (let i = 0; i < 30; i++) stepSim(first, IDLE)
    for (let i = 0; i < 200 && first.player.x < 4 * TILE; i++) {
      watcher.before(first, { ...IDLE, right: true })
      stepSim(first, { ...IDLE, right: true })
      watcher.after(first, { ...IDLE, right: true })
    }
    for (let i = 0; i < 60; i++) stepSim(first, IDLE)
    expect(first.switches.doors[0]!.open, 'the old run left its gate open').toBe(true)
    const heard = play(createSim(ROOM, NO_ASSISTS, { plates: [{ col: 5, row: 4, tiles: 2 }] }), 60, () => IDLE, watcher)
    expect(all(heard)).not.toContain('gate-shut')
    expect(all(heard)).not.toContain('echo-door')
  })
})
