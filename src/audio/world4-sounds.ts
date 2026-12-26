/**
 * What is heard of World 4's machines and 4-4's storm, read off the simulation after one fixed step:
 * the saw's warning before its blade comes out, a belt starting to carry, a fan starting to blow, an
 * updraft starting to lift, a Spark-Eel's warning before its shock, and the thunder of 4-4's storm.
 *
 * Pure and DOM-free. Each cue reads the same clocks the rule and the picture read (`sawState`,
 * `fanDirection`, `eelPhase`, `inStorm`), so what is heard cannot disagree with what moves or what
 * is drawn. One voice per frame, as the pistons' row: a pair of in-step fans or blades speaks once.
 * A machine's cue carries about a screen's reach on both axes — a saw or a fan a screen above or
 * below Pip is silent — and never restarts while its own recipe is still playing.
 */
import type { Echo } from '../echo/echo.ts'
import { CONVEYOR_PULL_PX, FAN_CLOCK, eelPhase, fanDirection, sawState, type FanClock, type ForceZone } from '../game/forces.ts'
import type { SimState } from '../game/sim.ts'
import type { TempestKit } from '../levels/art-kit.ts'
import { EPS, PLAYER_W } from '../physics/constants.ts'
import { VIEW_H } from '../render/camera.ts'
import { inStorm } from '../render/tempest-storm.ts'
import { EVENT_RECIPE, RECIPES, type SoundEvent } from './recipes.ts'
import { soundLength } from './synth.ts'

/** How far a machine's cue carries sideways, in px: about the edge of the picture, as a piston's. */
export const MACHINE_EARSHOT_PX = 240
/** How far it carries up and down, in px: half the picture's height above or below Pip's middle. */
export const MACHINE_EARSHOT_Y_PX = VIEW_H / 2

type Player = SimState['player']

/** True when a machine's zone lies within earshot of Pip: about a screen's reach on both axes. */
function near(px: number, py: number, z: ForceZone): boolean {
  return (
    px >= z.x - MACHINE_EARSHOT_PX &&
    px <= z.x + z.w + MACHINE_EARSHOT_PX &&
    py >= z.y - MACHINE_EARSHOT_Y_PX &&
    py <= z.y + z.h + MACHINE_EARSHOT_Y_PX
  )
}

/** A machine sound's own length in frames, rounded up: the least gap before it may sound again. */
export function ownLengthF(event: SoundEvent): number {
  return Math.ceil(soundLength(RECIPES[EVENT_RECIPE[event]]) * 60)
}

/**
 * True when a belt is carrying something this frame: Pip standing on its top (the sim's own on-belt
 * rule), or an Echo resting on it or hanging in its pull, four tiles above it at most.
 */
function beltCarries(z: ForceZone, p: Player, echoes: readonly Echo[]): boolean {
  if (p.grounded && Math.abs(p.y + p.h - z.y) <= 0.01 && p.x + PLAYER_W > z.x + EPS && p.x < z.x + z.w - EPS) return true
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    const gap = z.y - (e.y + e.h)
    if (gap < -EPS || gap > CONVEYOR_PULL_PX + EPS) continue
    if (e.x + e.w <= z.x + EPS || e.x >= z.x + z.w - EPS) continue
    return true
  }
  return false
}

/** True when an updraft is lifting something this frame: Pip in the air inside it, or an Echo inside it. */
function updraftLifts(z: ForceZone, p: Player, echoes: readonly Echo[]): boolean {
  if (!p.grounded && !p.climb && p.y + p.h > z.y + EPS && p.y < z.y + z.h - EPS && p.x + PLAYER_W > z.x + EPS && p.x < z.x + z.w - EPS) return true
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    if (e.x + e.w > z.x + EPS && e.x < z.x + z.w - EPS && e.y + e.h > z.y + EPS && e.y < z.y + z.h - EPS) return true
  }
  return false
}

/** The sounds of one step, remembered across steps so each plays on the frame its machine acts. */
export class World4Sounds {
  private frame = -1
  /** A belt was carrying something, an updraft was lifting something, and Pip was in the storm's stretch on the step before. */
  private belt = false
  private updraft = false
  private storm = false
  /** The last frame each sound played on: a machine's cue never restarts while its own recipe still sounds. */
  private readonly last: Partial<Record<SoundEvent, number>> = {}

  /** The sounds one step raised, pushed onto `out`. Call it right after `stepSim`, with the level's own kit. */
  step(sim: SimState, kit: TempestKit, out: SoundEvent[]): void {
    if (sim.frames <= this.frame) {
      // A new run (or a restart): nothing is being carried, lifted or lit yet.
      this.belt = false
      this.updraft = false
      this.storm = false
      for (const key of Object.keys(this.last) as SoundEvent[]) delete this.last[key]
    }
    this.frame = sim.frames
    const p = sim.player
    const px = p.x + PLAYER_W / 2
    const py = p.y + p.h / 2
    const zones = sim.forceZones
    const clock: FanClock = sim.boss?.fanClock ?? FAN_CLOCK

    let sawWarns = false
    let fanBlows = false
    let eelWarns = false
    let beltNow = false
    let updraftNow = false
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]
      if (!near(px, py, z)) continue
      switch (z.kind) {
        case 'saw-blade':
          // The first frame of the blade's 45-frame warning: 45 frames (0.75 s) before it is out.
          if (sawState(sim.frames, z.phase) === 'warning' && sawState(sim.frames - 1, z.phase) !== 'warning') sawWarns = true
          break
        case 'fan':
          // The first frame of a blowing stretch: the fan's air starts moving.
          if (fanDirection(sim.frames, z.dir, clock) !== 0 && fanDirection(sim.frames - 1, z.dir, clock) === 0) fanBlows = true
          break
        case 'spark-eel':
          // The first frame of its announcement: 45 frames before the shock.
          if (eelPhase(sim.frames) === 'announcement' && eelPhase(sim.frames - 1) !== 'announcement') eelWarns = true
          break
        case 'conveyor':
          if (beltCarries(z, p, sim.field.echoes)) beltNow = true
          break
        case 'updraft':
          if (updraftLifts(z, p, sim.field.echoes)) updraftNow = true
          break
      }
    }
    if (sawWarns && this.maySound('saw-warn', sim.frames)) out.push('saw-warn')
    if (fanBlows && this.maySound('fan-blow', sim.frames)) out.push('fan-blow')
    if (eelWarns && this.maySound('eel-warn', sim.frames)) out.push('eel-warn')
    if (beltNow && !this.belt && this.maySound('belt-run', sim.frames)) out.push('belt-run')
    if (updraftNow && !this.updraft && this.maySound('updraft-rise', sim.frames)) out.push('updraft-rise')
    this.belt = beltNow
    this.updraft = updraftNow

    // 4-4's storm: the first frame Pip is in the storm's stretch, where the picture lights the works.
    const inside = inStorm(kit, p.x)
    if (inside && !this.storm && this.maySound('thunder', sim.frames)) out.push('thunder')
    this.storm = inside
  }

  /** True when a sound may play on this frame: its previous instance is over, or it never played. */
  private maySound(event: SoundEvent, frame: number): boolean {
    const last = this.last[event]
    if (last !== undefined && frame - last < ownLengthF(event)) return false
    this.last[event] = frame
    return true
  }
}
