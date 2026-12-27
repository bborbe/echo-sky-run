import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { EEL_ANNOUNCE_F, EEL_CALM_F, FAN_CLOCK, SAW_PERIOD_F, SAW_WARN_F, eelPhase, fanDirection, sawState } from '../game/forces.ts'
import { HarbourWatch } from '../game/harbour-watch.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { artKitFor, type HarbourKit, type TempestKit } from '../levels/art-kit.ts'
import { LEVEL_ROWS as ROWS_4_1 } from '../levels/level4-1.level.ts'
import { LEVEL_ROWS as ROWS_4_3 } from '../levels/level4-3.level.ts'
import { LEVEL_ROWS as ROWS_4_4 } from '../levels/level4-4.level.ts'
import { LEVEL_ROWS as ROWS_2_4, FLAG, PRACTICE, DOCK_ROW } from '../levels/level2-4.level.ts'
import { GROUND as GROUND_4_1 } from '../levels/test/test-4-1.level.ts'
import { CORRIDOR as CORRIDOR_4_3 } from '../levels/test/test-4-3.level.ts'
import { FLOOD, FLOOR as FLOOR_4_4, GALLERY, RIM } from '../levels/test/test-4-4.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TEMPEST_PAINT as P, paletteFor } from '../render/art/palette.ts'
import type { Ctx } from '../render/scene-brush.ts'
import { TempestArt } from '../render/tempest-draw.ts'
import { STORM_GAP_F, stormGlow } from '../render/tempest-storm.ts'
import { roomSoundsOf, SoundWatcher } from './events.ts'
import type { SoundEvent } from './recipes.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** A level's sim and its watcher, with the level's own look so its machines speak. */
function room(rows: readonly string[], level: string): { sim: SimState; watcher: SoundWatcher } {
  const sim = createSim(parseLevel(rows), undefined, simRulesFor(level))
  const watcher = new SoundWatcher()
  watcher.room = roomSoundsOf(artKitFor(level))
  return { sim, watcher }
}

/** Stand Pip at a spot, as the debug spawn URL does. */
function stand(sim: SimState, col: number, row: number): void {
  sim.player.x = col * TILE
  sim.player.y = row * TILE - sim.player.h
}

/** Drive the sim through the watcher for `steps` fixed steps and collect what each step raised. */
function play(sim: SimState, watcher: SoundWatcher, steps: number, script: (step: number, sim: SimState) => SimInput = () => IDLE): SoundEvent[][] {
  const heard: SoundEvent[][] = []
  for (let i = 0; i < steps; i++) {
    const input = script(i, sim)
    watcher.before(sim, input)
    stepSim(sim, input)
    heard.push([...watcher.after(sim, input)])
  }
  return heard
}

/** The frame of every occurrence of `e`, one entry per occurrence: two of them on one frame count twice. */
const framesWith = (heard: SoundEvent[][], e: SoundEvent): number[] => heard.flatMap((events, i) => events.flatMap((x) => (x === e ? [i + 1] : [])))
const count = (heard: SoundEvent[][], e: SoundEvent): number => framesWith(heard, e).length

interface Dab {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: string
  readonly alpha: number
}

/** 4-4's Tempest Works picture, drawn frame by frame as the renderer does: the rectangles painted on each call. */
function painter(kit: TempestKit): { draw: (frame: number, pipX: number, pipY: number) => Dab[]; reset: () => void } {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1, fillRect: () => {}, createRadialGradient: () => ({ addColorStop: () => {} }), createLinearGradient: () => ({ addColorStop: () => {} }) }
      return { width: 0, height: 0, getContext: () => new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}), set: (o, k, v) => Reflect.set(o, k, v) }) }
    },
  }
  const art = new TempestArt(kit, paletteFor('4-4'))
  const map = parseLevel(ROWS_4_4)
  return {
    draw: (frame: number, pipX: number, pipY: number): Dab[] => {
      const rects: Dab[] = []
      const target: Record<string, unknown> = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect: (x: number, y: number, w: number, h: number): void => void rects.push({ x, y, w, h, ink: String(target.fillStyle), alpha: Number(target.globalAlpha) }),
        stroke: () => {},
        createRadialGradient: () => ({ addColorStop: () => {} }),
        createLinearGradient: () => ({ addColorStop: () => {} }),
      }
      const ctx = new Proxy(target, { get: (o, k) => (k in o ? o[k as string] : (): void => {}), set: (o, k, v) => Reflect.set(o, k, v) }) as unknown as Ctx
      art.draw(ctx, map, map.cols * TILE, 0, frame, false, undefined, undefined, pipX, pipY, 0)
      return rects
    },
    reset: () => art.resetStorm(),
  }
}

describe('World 4 machines speak when they act', () => {
  it('hears the saw warning 45 frames before the blade is out, and only within earshot', () => {
    // 4-3's corridor saw, from the floor beside it.
    const { sim, watcher } = room(ROWS_4_3, '4-3')
    stand(sim, 40, CORRIDOR_4_3)
    const heard = play(sim, watcher, SAW_PERIOD_F + 10)
    const at = framesWith(heard, 'saw-warn')
    expect(at).toEqual([SAW_PERIOD_F - SAW_WARN_F])
    const frame = at[0]!
    // The sound starts on the warning's first frame, and the blade is out SAW_WARN_F frames later.
    expect(sawState(frame)).toBe('warning')
    expect(sawState(frame - 1)).toBe('in')
    expect(sawState(frame + SAW_WARN_F)).toBe('out')
    expect(sawState(frame + SAW_WARN_F - 1)).not.toBe('out')
    // Far from the blade (the spawn, more than a screen away) it is silent.
    const far = room(ROWS_4_3, '4-3')
    expect(count(play(far.sim, far.watcher, SAW_PERIOD_F + 10), 'saw-warn')).toBe(0)
  })

  it('hears the Spark-Eel warning on the first frame of its announcement, 45 frames before the shock', () => {
    // 4-4's stream eel, heard from the gallery beside it.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 84, GALLERY)
    const heard = play(sim, watcher, 240)
    expect(framesWith(heard, 'eel-warn')).toEqual([EEL_CALM_F])
    expect(eelPhase(EEL_CALM_F)).toBe('announcement')
    expect(eelPhase(EEL_CALM_F - 1)).toBe('calm')
    expect(eelPhase(EEL_CALM_F + EEL_ANNOUNCE_F)).toBe('shock')
    // The spawn is far from the eel: nothing to hear.
    const far = room(ROWS_4_4, '4-4')
    expect(count(play(far.sim, far.watcher, 240), 'eel-warn')).toBe(0)
  })

  it('hears the fan on the first frame of each blow, once per frame, and only within earshot', () => {
    // 4-1's hall fan, from the hall floor beneath it.
    const { sim, watcher } = room(ROWS_4_1, '4-1')
    stand(sim, 70, GROUND_4_1)
    const heard = play(sim, watcher, 200)
    expect(framesWith(heard, 'fan-blow')).toEqual([FAN_CLOCK.blowF + FAN_CLOCK.stillF])
    expect(fanDirection(120, 1, FAN_CLOCK)).not.toBe(0)
    expect(fanDirection(119, 1, FAN_CLOCK)).toBe(0)
    const far = room(ROWS_4_1, '4-1')
    expect(count(play(far.sim, far.watcher, 200), 'fan-blow')).toBe(0)
  })

  it('hears the belt when it first carries Pip, once per ride', () => {
    // 4-4's step-2 belt, from the belt's own top.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 25, FLOOR_4_4)
    const x0 = sim.player.x
    const heard = play(sim, watcher, 30)
    expect(framesWith(heard, 'belt-run')).toEqual([1])
    // The belt carried him left: the machine was acting on the frame the sound began.
    expect(sim.player.x).toBeLessThan(x0 - 20)
    // Standing on the floor beside the belt is silent.
    const off = room(ROWS_4_4, '4-4')
    expect(count(play(off.sim, off.watcher, 30), 'belt-run')).toBe(0)
  })

  it('hears the updraft when it first lifts Pip, and not while he stands under it', () => {
    // 4-1's low updraft: Pip in the air inside the shaft.
    const { sim, watcher } = room(ROWS_4_1, '4-1')
    sim.player.x = 11 * TILE
    sim.player.y = (GROUND_4_1 - 6) * TILE
    expect(sim.player.grounded).toBe(false)
    const heard = play(sim, watcher, 2)
    expect(framesWith(heard, 'updraft-rise')).toEqual([1])
    // Grounded under the same shaft the updraft lifts nothing, so it is silent.
    const under = room(ROWS_4_1, '4-1')
    stand(under.sim, 11, GROUND_4_1)
    expect(count(play(under.sim, under.watcher, 10), 'updraft-rise')).toBe(0)
  })

  it('hears the thunder on the frame the picture begins a new lightning, and only then', () => {
    // 4-4's rim: walk right into the flood's stretch, back out, and in again after the two-second pause.
    // The picture (TempestArt) and the watcher both run `stepStorm`, so a flash and its thunder start together.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    const kit = artKitFor('4-4') as TempestKit
    const art = painter(kit)
    stand(sim, 116, RIM)
    const thunder: number[] = []
    const lightning: number[] = []
    for (let i = 0; i < 300; i++) {
      const input: SimInput = { ...IDLE, right: i < 45 || i >= 165, left: i >= 45 && i < 165 }
      watcher.before(sim, input)
      stepSim(sim, input)
      for (const e of watcher.after(sim, input)) if (e === 'thunder') thunder.push(sim.frames)
      // The picture starts a storm on the frame its wash is drawn at the storm's first age.
      const wash = art.draw(sim.frames, sim.player.x, sim.player.y).find((d) => d.ink === P.waterLit && d.w > 500)
      if (wash !== undefined && Math.abs(wash.alpha - 0.5 * stormGlow(0)) < 1e-9) lightning.push(sim.frames)
    }
    expect(lightning.length).toBeGreaterThanOrEqual(2)
    expect(thunder).toEqual(lightning)
  })

  it('starts no second flash and no second thunder while the two-second pause runs', () => {
    // A quick bounce across the edge: the picture starts no second flash inside the pause (STORM_GAP_F),
    // so there is no second thunder either.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    const kit = artKitFor('4-4') as TempestKit
    const art = painter(kit)
    sim.player.x = FLOOD.from * TILE - 1
    sim.player.y = RIM * TILE - sim.player.h
    const thunder: number[] = []
    const lightning: number[] = []
    for (let i = 0; i < 60; i++) {
      const input: SimInput = { ...IDLE, right: i < 3 || i >= 16, left: i >= 3 && i < 16 }
      watcher.before(sim, input)
      stepSim(sim, input)
      for (const e of watcher.after(sim, input)) if (e === 'thunder') thunder.push(sim.frames)
      const wash = art.draw(sim.frames, sim.player.x, sim.player.y).find((d) => d.ink === P.waterLit && d.w > 500)
      if (wash !== undefined && Math.abs(wash.alpha - 0.5 * stormGlow(0)) < 1e-9) lightning.push(sim.frames)
    }
    expect(lightning).toHaveLength(1)
    expect(thunder).toEqual(lightning)
  })

  it('thunders on frame 1 of a new run that starts inside the storm’s stretch', () => {
    // The first run walks into the stretch and thunders; then a new run starts with Pip already inside
    // it. The shell resets the watcher with the picture (resetGame → renderer.resetRun → sounds.reset),
    // so the new run's flash starts on frame 1 rather than being held back by the old run's clock.
    const first = room(ROWS_4_4, '4-4')
    stand(first.sim, 116, RIM)
    const heard = play(first.sim, first.watcher, 80, () => ({ ...IDLE, right: true }))
    expect(framesWith(heard, 'thunder')).toHaveLength(1)
    const second = createSim(parseLevel(ROWS_4_4), undefined, simRulesFor('4-4'))
    second.player.x = (FLOOD.from + 2) * TILE
    second.player.y = RIM * TILE - second.player.h
    first.watcher.reset()
    const again = play(second, first.watcher, 2)
    expect(framesWith(again, 'thunder')).toEqual([1])
  })

  it('starts no new thunder for a flash cut by going under the flood; a new one only after the pause', () => {
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 116, RIM)
    const heard = play(sim, watcher, 80, () => ({ ...IDLE, right: true }))
    const first = framesWith(heard, 'thunder')
    expect(first).toHaveLength(1)
    const started = first[0]!
    // Carried back under the flood, inside the lightning's columns: the flash is cut.
    sim.player.x = (FLOOD.from + 2) * TILE
    sim.player.y = 19 * TILE
    const under = play(sim, watcher, 10)
    expect(framesWith(under, 'thunder')).toEqual([])
    // Back above the surface inside the stretch, still inside the two-second pause: no new flash.
    sim.player.x = (FLOOD.from + 2) * TILE
    sim.player.y = RIM * TILE - sim.player.h
    const back = play(sim, watcher, 20)
    expect(framesWith(back, 'thunder')).toEqual([])
    // Held there past the pause (STORM_GAP_F from the first start): a new lightning and its thunder.
    const restFrom = 80 + 10 + 20
    const rest = play(sim, watcher, 140)
    expect(framesWith(rest, 'thunder').map((f) => f + restFrom)).toEqual([started + STORM_GAP_F])
  })

  it('does not hear a machine a screen above or below Pip, though it is within sideways reach', () => {
    // 4-4's step-3 shaft foot (row 33): the fan in the chimney (rows 16-22) and the ledge's saw (col 48,
    // row 19) are inside the sideways reach, but both stand about a screen above the picture.
    const { sim, watcher } = room(ROWS_4_4, '4-4')
    stand(sim, 35, 33)
    const heard = play(sim, watcher, 200)
    expect(count(heard, 'fan-blow')).toBe(0)
    expect(count(heard, 'saw-warn')).toBe(0)
  })

  it('never restarts a machine sound while its own recipe still plays: a quick hop on the belt is one hum', () => {
    // 4-4's step-2 belt: belt-run is 0.584 s (36 frames). Hopping off and back onto the belt inside those
    // 36 frames does not restart the hum; the same hop landing after 36 frames does.
    const quick = room(ROWS_4_4, '4-4')
    stand(quick.sim, 25, FLOOR_4_4)
    // Jump on frame 3, let go after 6 frames: back on the belt at frame 35, 34 frames after the hum began.
    const short = play(quick.sim, quick.watcher, 80, (i) => ({ ...IDLE, jump: i >= 2 && i < 8, jumpPressed: i === 2 }))
    expect(framesWith(short, 'belt-run')).toEqual([1])
    expect(framesWith(short, 'land')).toEqual([35])
    // The control: held to frame 22 he lands at frame 46, 45 frames after the hum began: it hums again.
    const long = room(ROWS_4_4, '4-4')
    stand(long.sim, 25, FLOOR_4_4)
    const again = play(long.sim, long.watcher, 80, (i) => ({ ...IDLE, jump: i >= 2 && i < 22, jumpPressed: i === 2 }))
    expect(framesWith(again, 'belt-run')).toEqual([1, 46])
  })

  it('hears the belt on the first carry at its last pixel, where the carry takes Pip off the belt', () => {
    // 4-3's opening belt runs right. Pip lands on its last pixel: the belt's own 1 px carry takes him onto
    // the floor beside it in that same step, so the watcher reads the belt from the x before the step too.
    const { sim, watcher } = room(ROWS_4_3, '4-3')
    const belt = sim.forceZones.find((z) => z.kind === 'conveyor')!
    sim.player.x = belt.x + belt.w - 0.5
    sim.player.y = belt.y - sim.player.h - 20
    const heard = play(sim, watcher, 20)
    const at = framesWith(heard, 'belt-run')
    expect(at).toHaveLength(1)
    // The belt carried him onto the floor beside it in that step.
    expect(sim.player.x).toBeGreaterThan(belt.x + belt.w)
    expect(framesWith(heard, 'land')).toEqual(at)
  })

  it('hears an Echo reaching a belt only with its own wider right end at the belt’s left end', () => {
    // The Echo is 32 px wide, Pip 12: an Echo blown onto the belt's left end by the fan overlaps it by
    // 2 px — more than Pip's width reaches, less than the Echo's. Its prevX is still off the belt.
    const map = parseLevel([
      '..........',
      '..........',
      '.E........',
      'S.........',
      '..>>>>...F',
      '##########',
    ])
    const sim = createSim(map, undefined, simRulesFor('4-4'))
    const watcher = new SoundWatcher()
    watcher.room = roomSoundsOf(artKitFor('4-4'))
    const belt = sim.forceZones.find((z) => z.kind === 'conveyor')!
    sim.field.echoes.push({ x: belt.x - ECHO_W, y: belt.y - 32, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const heard = play(sim, watcher, 1)
    const echo = sim.field.echoes[0]!
    // The Echo overlaps the belt's left end by its own width, not by Pip's, and its prevX is still off it.
    expect(echo.x + echo.w).toBeGreaterThan(belt.x)
    expect(echo.x + PLAYER_W).toBeLessThan(belt.x)
    expect(echo.prevX! + echo.w).toBeLessThanOrEqual(belt.x + 1)
    expect(framesWith(heard, 'belt-run')).toEqual([1])
  })
})

describe('2-4’s ships’ whistle is heard', () => {
  it('blows on the frame the tender gets ready, again 150 and 300 frames later, and as she casts off', () => {
    const sim = createSim(parseLevel(ROWS_2_4), undefined, simRulesFor('2-4'))
    const kit = artKitFor('2-4')
    expect(kit?.name).toBe('brasswater-harbour')
    const watch = new HarbourWatch(kit as HarbourKit, sim)
    // On the dock at the tender's mark, within the picture: she gets ready on frame 1 (age 0).
    const mark = PRACTICE.dockEnd + 1
    sim.player.x = 1980
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    const whistles: number[] = []
    for (let i = 0; i < 400; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      if (watch.whistled) whistles.push(sim.frames)
    }
    expect(whistles).toEqual([1, 151, 301])
    // Cast-off: Pip over the last whole column; she sails on the next step and whistles on that frame.
    sim.player.x = mark * TILE + 2
    let sailedAt = -1
    let whistledAt = -1
    for (let i = 0; i < 30 && sailedAt < 0; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      if (sim.cargo.cargo.some((c) => c.spec.look === 'ship' && c.sailed > 0)) {
        sailedAt = sim.frames
        whistledAt = watch.whistled ? sim.frames : -1
      }
    }
    expect(sailedAt).toBeGreaterThan(400)
    expect(whistledAt).toBe(sailedAt)
    // A harbour watch with no ships never whistles.
    const flat = createSim(parseLevel(ROWS_2_4), undefined, simRulesFor('2-4'))
    const quiet = new HarbourWatch({}, flat)
    for (let i = 0; i < 20; i++) {
      stepSim(flat, IDLE)
      quiet.step(flat)
      expect(quiet.whistled).toBe(false)
    }
    expect(PLAYER_W).toBeGreaterThan(0)
  })

  it('stays silent for a ship far behind the picture: a death at the mole’s flag, no whistle', () => {
    const sim = createSim(parseLevel(ROWS_2_4), undefined, simRulesFor('2-4'))
    const watch = new HarbourWatch(artKitFor('2-4') as HarbourKit, sim)
    // The tender is already sailing when he dies: Pip at her mark, over the last whole column.
    const mark = PRACTICE.dockEnd + 1
    sim.player.x = mark * TILE + 2
    sim.player.y = DOCK_ROW * TILE - sim.player.h
    let sailing = false
    for (let i = 0; i < 10 && !sailing; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      sailing = sim.cargo.cargo.some((c) => c.spec.look === 'ship' && c.sailed > 0)
    }
    expect(sailing).toBe(true)
    // The mole's flag is the last checkpoint, far past the tender's berth and her mark.
    sim.respawn = { x: FLAG.mole * TILE, y: DOCK_ROW * TILE - sim.player.h }
    // A pit death: below the map, through the real rule; he comes back at the mole's flag.
    sim.player.y = sim.map.rows * TILE + 16
    stepSim(sim, IDLE)
    watch.step(sim)
    expect(sim.deaths).toBe(1)
    expect(sim.player.x).toBe(FLAG.mole * TILE)
    // Silent on the death step itself, and while the tender sails again from her berth behind him.
    expect(watch.whistled).toBe(false)
    for (let i = 0; i < 120; i++) {
      stepSim(sim, IDLE)
      watch.step(sim)
      expect(watch.whistled, `frame ${sim.frames}`).toBe(false)
    }
    expect(sim.cargo.cargo.some((c) => c.spec.look === 'ship' && c.sailed > 0)).toBe(true)
  })
})
