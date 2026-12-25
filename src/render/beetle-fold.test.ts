// The Royal Beetle's visible fold: drawn shaking for a few frames when the sim folds it (spiked ->
// walk), and ONLY where the level opts in (5-4's `beetleFold`). Shipped 5-1 and 5-2 draw the walk
// picture the moment the sim folds, exactly as on master.

import { beforeAll, describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../game/assists.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META as META_51, LEVEL_ROWS as ROWS_51 } from '../levels/level5-1.level.ts'
import { LEVEL_META as META_54, LEVEL_ROWS as ROWS_54 } from '../levels/test/test-5-4.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { BEETLE_FOLD_SHOW_F, BeetleFold } from './beetle-fold.ts'
import { Juice } from './juice.ts'
import { WorldPainter, type WorldState } from './world.ts'

describe('BeetleFold: the visible fold of a folded Royal Beetle', () => {
  it('is off unless the level opts in: spiked -> walk draws walk, never shake', () => {
    const fold = new BeetleFold()
    const beetle = {}
    expect(fold.look(beetle, 'spiked', 10, false)).toBe('spiked')
    expect(fold.look(beetle, 'walk', 11, false)).toBe('walk')
    expect(fold.look(beetle, 'walk', 12, false)).toBe('walk')
  })

  it('with the cue on: shakes for BEETLE_FOLD_SHOW_F frames after spiked -> walk, then walks', () => {
    const fold = new BeetleFold()
    const beetle = {}
    expect(fold.look(beetle, 'spiked', 100, true)).toBe('spiked')
    expect(fold.look(beetle, 'walk', 101, true)).toBe('shake')
    for (let f = 102; f < 101 + BEETLE_FOLD_SHOW_F; f++) expect(fold.look(beetle, 'walk', f, true), `frame ${f}`).toBe('shake')
    expect(fold.look(beetle, 'walk', 101 + BEETLE_FOLD_SHOW_F, true)).toBe('walk')
    expect(fold.look(beetle, 'walk', 102 + BEETLE_FOLD_SHOW_F, true)).toBe('walk')
  })

  it('walks normally, and folds again on a second spiked -> walk', () => {
    const fold = new BeetleFold()
    const a = {}
    expect(fold.look(a, 'walk', 0, true)).toBe('walk')
    expect(fold.look(a, 'walk', 1, true)).toBe('walk')
    expect(fold.look(a, 'spiked', 2, true)).toBe('spiked')
    expect(fold.look(a, 'spiked', 3, true)).toBe('spiked')
    expect(fold.look(a, 'walk', 4, true)).toBe('shake')
    expect(fold.look(a, 'walk', 4 + BEETLE_FOLD_SHOW_F, true)).toBe('walk')
    // Another beetle keeps its own history.
    const b = {}
    expect(fold.look(b, 'walk', 4, true)).toBe('walk')
    expect(fold.look(a, 'spiked', 30, true)).toBe('spiked')
    expect(fold.look(a, 'walk', 31, true)).toBe('shake')
  })
})

const ctx = (): CanvasRenderingContext2D =>
  new Proxy(
    {
      createImageData: (w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x: number, _y: number, w: number, h: number): unknown => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      createLinearGradient: (): unknown => ({ addColorStop: (): void => {} }),
      createRadialGradient: (): unknown => ({ addColorStop: (): void => {} }),
    },
    { get: (o, key) => (key in o ? (o as Record<string | symbol, unknown>)[key] : (): void => {}) },
  ) as unknown as CanvasRenderingContext2D

function stateOf(sim: SimState, extra: Partial<WorldState>): WorldState {
  return {
    map: sim.map,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: [],
    enemies: sim.enemies.enemies,
    mushrooms: [],
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    frames: 0,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
    echoRooms: sim.rules.echoRooms,
    echoRoom: 0,
    ...extra,
  }
}

describe('the painter draws the fold only where the level opts in', () => {
  beforeAll(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx() }),
    }
  })

  it('test-5-4 (plain look, beetleFold on): the folded beetle draws the shake picture, then the walk picture', () => {
    const rules = flagRules(META_54 as never)
    const sim = createSim(parseLevel(ROWS_54), NO_ASSISTS, rules)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!
    expect(beetle).toBeDefined()
    const names: string[] = []
    const painter = new WorldPainter(INK)
    const raw = painter as unknown as { frame: (n: string, i: number, f?: number) => HTMLCanvasElement }
    const orig = raw.frame.bind(painter)
    raw.frame = (n: string, i: number, f?: number): HTMLCanvasElement => {
      names.push(n)
      return orig(n, i, f)
    }
    const base = stateOf(sim, { beetleFold: true, enemies: [beetle] })
    beetle.royalState = 'spiked'
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 10 })
    beetle.royalState = 'walk'
    names.length = 0
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 11 })
    expect(names, 'frame 11: the shake picture').toContain('royal-beetle-shake')
    expect(names).not.toContain('royal-beetle-walk')
    names.length = 0
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 11 + BEETLE_FOLD_SHOW_F })
    expect(names, 'fold over: the walk picture').toContain('royal-beetle-walk')
    expect(names).not.toContain('royal-beetle-shake')
  })

  it('without the opt-in (beetleFold absent): the folded beetle draws the walk picture at once', () => {
    const rules = flagRules(META_54 as never)
    const sim = createSim(parseLevel(ROWS_54), NO_ASSISTS, rules)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!
    const names: string[] = []
    const painter = new WorldPainter(INK)
    const raw = painter as unknown as { frame: (n: string, i: number, f?: number) => HTMLCanvasElement }
    const orig = raw.frame.bind(painter)
    raw.frame = (n: string, i: number, f?: number): HTMLCanvasElement => {
      names.push(n)
      return orig(n, i, f)
    }
    const base = stateOf(sim, { enemies: [beetle] })
    beetle.royalState = 'spiked'
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 10 })
    beetle.royalState = 'walk'
    names.length = 0
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 11 })
    expect(names, 'no cue: walk at once').toContain('royal-beetle-walk')
    expect(names).not.toContain('royal-beetle-shake')
  })

  it('shipped 5-1 (Crown look): the folded beetle is drawn walking, never shaking', () => {
    const rules = flagRules(META_51 as never)
    const sim = createSim(parseLevel(ROWS_51), NO_ASSISTS, rules)
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')!
    expect(beetle, '5-1 has a Royal Beetle').toBeDefined()
    const states: string[] = []
    const painter = new WorldPainter(INK, META_51.artKit)
    const crown = (painter as unknown as { crown: { guards: { drawBeetle: (...a: unknown[]) => void } } | null }).crown
    expect(crown, '5-1 uses the Crown look').not.toBeNull()
    const orig = crown!.guards.drawBeetle.bind(crown!.guards)
    crown!.guards.drawBeetle = (...a: unknown[]): void => {
      states.push(String(a[3]))
      orig(...a)
    }
    const base = stateOf(sim, { enemies: [beetle] })
    beetle.royalState = 'spiked'
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 10 })
    beetle.royalState = 'walk'
    states.length = 0
    painter.draw(ctx(), 398, beetle.x - 190, beetle.y - 120, { ...base, frames: 11 })
    expect(states, '5-1 draws the walk picture at once').toEqual(['walk'])
  })
})
