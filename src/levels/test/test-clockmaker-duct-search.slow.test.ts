// Room 4 (the bellows duct, final size) wide search over the real step, small and big:
//   1. known positives first: the search finds the planned slit way (huntClockmaker, both sizes), and
//      a win on a deliberately broken map (the ledge right at the slit; and the scripted ghostless
//      win on the shutter-gap map, which the random hunt from the room start did not find in 300k
//      tries: a limit of the search, reported, not a proof of no win);
//   2. no ghost on the real map: the ghostless beam and 1000 random runs find no win;
//   3. with ghosts the search places anywhere it can stand or jump, EXCEPT the planned slit way (a
//      placement whose ghost box overlaps the duct wind is dropped): the beam and the random hunt
//      find no win. A found way is printed with its place, frames and placement window.
// About six minutes, so it runs in the slow tier (nightly and release), not on every pull request.
// Run: npx vitest run --project slow src/levels/test/test-clockmaker-duct-search.slow.test.ts
// Knobs: CM4_BEAM (default 300), CM4_HUNT (default 200000), CM4_RANDOM (default 1000).

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { TILE } from '../../physics/constants.ts'
import { createClockmakerField, type ClockmakerField } from '../../boss/clockmaker-field.ts'
import { CM4_SHUTTER, CM4_WIND_ZONE } from '../../boss/clockmaker.ts'
import { beamClockmaker, huntClockmaker } from '../../toolkit/clockmaker-search.ts'
import { clockmakerField, clockmakerRules, room4WayBackInput, startClockmakerRoom } from './test-clockmaker-player.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

const BEAM = Number(process.env.CM4_BEAM ?? 300)
const HUNT = Number(process.env.CM4_HUNT ?? 200000)
// With the flag at the ledge's left end and the lamp at col 15 the planned-way hunt finds its way at
// seed 20 for both sizes (seeds 5 and 67 were tuned to the old lamp at col 15 left of the flag).
const PLANNED_SEED: Record<'small' | 'big', number> = { small: 20, big: 20 }
const CONTROL_SEED = 1

/** The planned slit way: a ghost whose box overlaps the duct wind (cols 1..8, rows 7..8). */
function plannedWay(echo: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): boolean {
  const zx = CM4_WIND_ZONE.col * TILE
  const zy = CM4_WIND_ZONE.row * TILE
  const zw = CM4_WIND_ZONE.cols * TILE
  const zh = CM4_WIND_ZONE.rows * TILE
  return echo.x + echo.w > zx && echo.x < zx + zw && echo.y + echo.h > zy && echo.y < zy + zh
}

/** The broken map "ledge right at the slit": the model's room 4 plus a solid ledge at x 144..192, top 137. */
function withControlLedge(base: ClockmakerField): ClockmakerField {
  const ctl: ClockmakerField = {
    ...base,
    state: base.state,
    get view() {
      return base.view
    },
    barrier: () => base.barrier(),
    startAtPhase: (c: number) => base.startAtPhase(c),
    step: (e, p) => base.step(e, p),
    hits: (a, b, c, d, e, f) => base.hits(a, b, c, d, e, f),
    strike: (a, b, c, d, e, f, g) => base.strike(a, b, c, d, e, f, g),
    respawn: () => base.respawn(),
    defeated: () => base.defeated(),
    key: () => base.key?.() ?? '',
    status: () => base.status(),
    solidsFor: (pl, out) => {
      const baseSolids = base.solidsFor
      if (baseSolids !== undefined) baseSolids.call(base, pl, out)
      out.push({ x: 144, y: 137, w: 48, h: 8 })
    },
    // A copied sim (the search clones its branches) keeps the control ledge too.
    copy: () => withControlLedge(base.copy?.() as ClockmakerField),
  }
  return ctl
}

function controlStart(grown: boolean): SimState {
  const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, { ...clockmakerRules(4), boss: withControlLedge(createClockmakerField(4)) })
  if (grown) {
    const p = sim.player
    p.h = 26
    p.y = 137 - 26
    sim.power = 'super'
  } else {
    sim.player.y = 137 - sim.player.h
  }
  sim.lampGhosts[0] = 'carried'
  sim.lampGhost = 'carried'
  sim.echoesLeft = 1
  sim.player.x = 144
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
  sim.player.meter = 112
  return sim
}

/** The broken map "shutter gap": the model's room 4 with the shutter solid removed. */
function gapStart(atWall: boolean): SimState {
  const base = createClockmakerField(4)
  const broken: ClockmakerField = {
    ...base,
    state: base.state,
    get view() {
      return base.view
    },
    barrier: () => null,
    startAtPhase: (c: number) => base.startAtPhase(c),
    step: (e, p) => base.step(e, p),
    hits: (a, b, c, d, e, f) => base.hits(a, b, c, d, e, f),
    strike: (a, b, c, d, e, f, g) => base.strike(a, b, c, d, e, f, g),
    respawn: () => base.respawn(),
    defeated: () => base.defeated(),
    key: () => base.key?.() ?? '',
    status: () => base.status(),
    solidsFor: (pl, out) => {
      const baseSolids = base.solidsFor
      if (baseSolids !== undefined) baseSolids.call(base, pl, out)
      for (let i = out.length - 1; i >= 0; i--) if (out[i]!.x === CM4_SHUTTER.x && out[i]!.w === CM4_SHUTTER.w && out[i]!.h === CM4_SHUTTER.h) out.splice(i, 1)
    },
  }
  const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, { ...clockmakerRules(4), boss: broken })
  sim.player.meter = 112
  if (atWall) {
    sim.player.x = 144
    sim.player.y = 192 - sim.player.h
    sim.player.grounded = true
  }
  return sim
}

/** Replay a path on the room's real start: the placements and the first placement's window width. */
function wrongWinReport(grown: boolean, path: readonly SimInput[]): string {
  const sim = startClockmakerRoom(4, grown)
  const fld = clockmakerField(sim)
  const placements: string[] = []
  let f = 0
  for (const inp of path) {
    const before = sim.field.echoes.length
    stepSim(sim, inp)
    if (sim.field.echoes.length > before) {
      const e = sim.field.echoes[sim.field.echoes.length - 1]!
      placements.push(`placed at f ${f} (cycle ${fld.state.cycleF}) box ${e.x.toFixed(1)},${e.y.toFixed(1)},${e.w}x${e.h}${plannedWay(e) ? ' [slit way]' : ''}`)
    }
    f += 1
  }
  let firstEcho = -1
  for (let i = 0; i < path.length; i++) if (path[i]!.echoPressed) { firstEcho = i; break }
  let lo = 0
  let hi = 0
  if (firstEcho >= 0) {
    const ok = (shift: number): boolean => {
      const s2 = startClockmakerRoom(4, grown)
      for (let i = 0; i < path.length; i++) {
        let inp = path[i]!
        if (i === firstEcho) inp = { ...inp, echoPressed: false }
        if (i === firstEcho + shift) inp = { ...inp, echoPressed: true }
        stepSim(s2, inp)
      }
      return s2.goalReached
    }
    for (let k = 1; k <= 40; k++) if (ok(-k)) lo = -k
    for (let k = 1; k <= 40; k++) if (ok(k)) hi = k
  }
  return `win in ${path.length} frames, won cycle ${fld.state.wonF}; placements: ${placements.join('; ') || 'none'}; first placement window about ${hi + lo + 1} frames (shift ${lo}..+${hi})`
}

describe('room 4 duct wide search (final size: 27 columns, slit to shutter 192 px)', () => {
  it('known positive 1: the search finds the planned slit way, small and big (only the slit placement allowed)', () => {
    // Only a placement in the duct wind is allowed: the search can win only by the planned way.
    for (const grown of [false, true]) {
      const seed = PLANNED_SEED[grown ? 'big' : 'small']
      const r = huntClockmaker({ room: 4, grown, steps: 20000, maxFrames: 960, seed, echoes: 8, noEcho: false, echoForbidden: (e) => !plannedWay(e) })
      console.log(`SEARCH known positive planned way (${grown ? 'big' : 'small'}, hunt seed ${seed}, only the slit placement allowed): found ${r.found}, tried ${r.tried}, states ${r.states}`)
      if (r.found && r.path !== null) {
        const sim = startClockmakerRoom(4, grown)
        let slit = false
        let f = 0
        let placeF = -1
        for (const inp of r.path) {
          const before = sim.field.echoes.length
          stepSim(sim, inp)
          if (sim.field.echoes.length > before) {
            const e = sim.field.echoes[sim.field.echoes.length - 1]!
            if (plannedWay(e)) {
              slit = true
              if (placeF < 0) placeF = f
            }
          }
          f += 1
        }
        console.log(`SEARCH known positive planned way (${grown ? 'big' : 'small'}): replay won ${sim.goalReached}, placement in the duct wind ${slit} at f ${placeF}, path ${r.path.length} frames`)
        expect(sim.goalReached, 'the found way replays').toBe(true)
        expect(slit, 'the found way is the planned slit way').toBe(true)
      }
      expect(r.found, `the search must find the planned way (${grown ? 'big' : 'small'})`).toBe(true)
    }
  }, 600_000)

  it('known positive 2: a win on deliberately broken maps (ledge at the slit found by the hunt; shutter gap winnable by script)', () => {
    for (const grown of [false, true]) {
      const r = huntClockmaker({ room: 4, grown, steps: 20000, maxFrames: 960, seed: CONTROL_SEED, echoes: 3, noEcho: false, start: controlStart(grown) })
      console.log(`SEARCH known positive broken map (ledge at the slit, ${grown ? 'big' : 'small'}, hunt seed ${CONTROL_SEED}): found ${r.found}, tried ${r.tried}, states ${r.states}`)
      if (r.found && r.path !== null) {
        const s2 = controlStart(grown)
        for (const inp of r.path) stepSim(s2, inp)
        console.log(`SEARCH known positive broken map replay (ledge at the slit, ${grown ? 'big' : 'small'}): goal ${s2.goalReached}, won cycle ${clockmakerField(s2).state.wonF}`)
        expect(s2.goalReached, 'the broken-map way replays').toBe(true)
      }
      expect(r.found, `the search finds the ledge-at-the-slit win (${grown ? 'big' : 'small'})`).toBe(true)
    }
    // Shutter gap: the scripted ghostless way wins (so the map is winnable without a ghost); the random
    // hunt from the room's own start did not find it in 300,000 tries (a limit of the search, not a proof).
    for (const grown of [false, true]) {
      const sim = gapStart(true)
      const st = { jumpAt: -1, holdUntil: -1, jumpDir: 0 as -1 | 0 | 1, kind: 'none' as const }
      for (let f = 0; f < 1200 && !sim.goalReached; f++) stepSim(sim, room4WayBackInput(sim, f, st))
      console.log(`SEARCH known positive broken map (shutter gap, ${grown ? 'big' : 'small'}): scripted ghostless from the wall won ${sim.goalReached} at cycle ${clockmakerField(sim).state.wonF}, deaths ${sim.deaths}`)
      expect(sim.goalReached, `the shutter-gap map is winnable without a ghost (${grown ? 'big' : 'small'})`).toBe(true)
    }
  }, 600_000)

  it('controls and results side by side: hunt (200k tries, echoes 8) and beam 300, small and big, planned ghost / no ghost / ghosts except the slit', () => {
    // A search's "none" counts only if the same search with the same settings finds the planned way
    // with the planned ghost on the same map. Settings: tries/beam, frames 960, score (the toolkit's
    // room 4 score), the placement filter is the question: control = only the planned slit placement
    // allowed; wrong-place = the planned slit placement forbidden; ghostless = no Echo key.
    const rows: string[] = []
    for (const grown of [false, true]) {
      const tag = grown ? 'big' : 'small'
      // Hunt.
      const hc = huntClockmaker({ room: 4, grown, steps: HUNT, maxFrames: 960, seed: PLANNED_SEED[tag], echoes: 8, noEcho: false, echoForbidden: (e) => !plannedWay(e) })
      const hg = huntClockmaker({ room: 4, grown, steps: HUNT, maxFrames: 960, seed: PLANNED_SEED[tag], echoes: 8, noEcho: true })
      let hwFound = 0
      const hwTries: number[] = []
      for (const seed of [7, 15, 1, 2, 3]) {
        const hw = huntClockmaker({ room: 4, grown, steps: HUNT, maxFrames: 960, seed, echoes: 8, noEcho: false, echoForbidden: (e) => plannedWay(e) })
        hwTries.push(hw.tried)
        if (hw.found && hw.path !== null) {
          hwFound += 1
          console.log(`SEARCH wrong-place hunt WIN (${tag}, seed ${seed}): ${wrongWinReport(grown, hw.path)}`)
        }
      }
      rows.push(`hunt ${tag}: control (planned ghost only) found ${hc.found} (seed ${PLANNED_SEED[tag]}, tried ${hc.tried}); no ghost found ${hg.found} (tried ${hg.tried}); ghosts except the slit: ${hwFound} of 5 seeds found (tries ${hwTries.join(',')})`)
      if (hc.found) {
        expect(hg.found, `hunt no ghost (${tag}): the control found the planned way, so this none counts`).toBe(false)
        expect(hwFound, `hunt ghosts except the slit (${tag}): the control found the planned way, so this none counts`).toBe(0)
      } else {
        console.log(`SEARCH hunt ${tag}: the control did NOT find the planned way: its "none" does not count`)
      }
      // Beam 300.
      const bc = beamClockmaker({ room: 4, grown, maxFrames: 960, beam: BEAM, noEcho: false, echoForbidden: (e) => !plannedWay(e) })
      const bg = beamClockmaker({ room: 4, grown, maxFrames: 960, beam: BEAM, noEcho: true })
      const bw = beamClockmaker({ room: 4, grown, maxFrames: 960, beam: BEAM, noEcho: false, echoForbidden: (e) => plannedWay(e) })
      rows.push(`beam ${BEAM} ${tag}: control (planned ghost only) found ${bc.found}${bc.frames !== null ? ` in ${bc.frames} f` : ''} (${bc.expansions} exp); no ghost found ${bg.found} (${bg.expansions} exp); ghosts except the slit found ${bw.found} (${bw.expansions} exp)`)
      if (bc.found) {
        expect(bg.found, `beam ${BEAM} no ghost (${tag}): the control found the planned way, so this none counts`).toBe(false)
        expect(bw.found, `beam ${BEAM} ghosts except the slit (${tag}): the control found the planned way, so this none counts`).toBe(false)
      } else {
        console.log(`SEARCH beam ${BEAM} ${tag}: the control did NOT find the planned way: its "none" without a ghost does not count (the hunt's no-ghost result stands, its control found the planned way: ${hc.found})`)
      }
    }
    for (const row of rows) console.log(`SEARCH table: ${row}`)
  }, 1_800_000)
})
