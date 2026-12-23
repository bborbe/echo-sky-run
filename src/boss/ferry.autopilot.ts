// A scripted player for the Ferrier: the fight's own "can it be finished" test. It drives the real
// `stepSim` on the room of 2-B, so a win here is a win in the game.
//
// Round 1: ride the container to her deck and jump on the lamp. Round 2: run off the pier, leave a
// slow Echo, ride it over the lifted load and jump on the lamp. Round 3: the same with the run key
// held for a fast Echo, which catches her as she casts off.

import { FERRY_LAMP_PX, ferryLampLit, ferryPhase } from './ferry.ts'
import type { FerryField } from './ferry-field.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { CARGO_INDEX, FERRIER_ROOM } from '../levels/level2-B.level.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** The state a player of the whole room keeps between two frames. */
interface Player {
  launch: number
  hopped: boolean
  /** He has seen the crate or the barrel go by and runs for the boiler. */
  go: boolean
}

/**
 * A careful player of the whole room, one input per call: he waits at the stern until what is thrown has gone
 * by, then runs and jumps on the lamp. In round 2 he leaves his Echo without the run key, in round 3 with it.
 */
export function carefulPlayer(sim: SimState): () => SimInput {
  const ferry = sim.cargo.cargo[CARGO_INDEX.ferry]
  const box = sim.cargo.cargo[CARGO_INDEX.container]
  const fight = sim.boss as FerryField
  const m: Player = { launch: -1, hopped: false, go: false }
  let tries = 0
  const towards = (off: number): Partial<SimInput> => ({ right: off > 2, left: off < -2 })
  return () => {
    // A death and a finished round both put him at a flag, to start afresh.
    if (sim.deaths + fight.state.round !== tries) {
      tries = sim.deaths + fight.state.round
      Object.assign(m, { launch: -1, hopped: false, go: false })
    }
    const p = sim.player
    const round = fight.state.round
    const deck = p.x - ferry.x
    const act = (i: Partial<SimInput>): SimInput => ({ ...IDLE, ...i })
    if (sim.cargoRiding === CARGO_INDEX.ferry) {
      m.launch = -1
      const phase = ferryPhase(fight.state)
      if (!m.go) {
        // In the chase he goes once the lamp is lit: after one whole attack, at the end of its danger.
        m.go = round === 2 ? ferryLampLit(fight.state) : phase === 'wreck' || (phase === 'rest' && fight.state.attackF > 0)
        return act(m.go ? { right: true } : towards(24 - deck - p.vx * 12))
      }
      return act({ right: true, jump: deck > 100, jumpPressed: deck > 100 })
    }
    if (m.go) return act({ ...towards(FERRY_LAMP_PX - 6 - deck - (p.vx - (ferry.x - ferry.prevX)) * 4), jump: p.vy < 0 })
    if (round === 0) {
      if (sim.cargoRiding !== CARGO_INDEX.container) return act({ right: true })
      // He stands in the container's middle until it lies at her stern.
      return act(box.callState === 2 ? { right: true } : towards(box.x + 42 - p.x - p.vx * 10))
    }
    if (ferry.passing || fight.state.flightF >= 0) return act({})
    const edge = ((round === 1 ? FERRIER_ROOM.pierB[1] : FERRIER_ROOM.pierC[1]) + 1) * TILE
    const sprint = round === 2
    if (m.launch < 0) {
      if (!p.grounded || p.x + PLAYER_W < edge) return act({ right: true, sprint })
      m.launch = sim.frames
      return act({ right: true, sprint, jump: true, jumpPressed: true })
    }
    const t = sim.frames - m.launch
    if (t < 30) return act({ right: true, sprint, jump: t < 26 })
    if (t === 30) return act({ right: true, sprint, echoPressed: true })
    const echo = sim.field.echoes.at(-1)
    if (!m.hopped && echo !== undefined) {
      if (p.grounded && ferry.x - p.x < 24) {
        m.hopped = true
        return act({ right: true, sprint, jump: true, jumpPressed: true })
      }
      // On the Echo he lets go of the keys: it grips, and he rides.
      return p.grounded ? act({ sprint }) : act(towards(echo.x + 10 - p.x + ((echo.vx ?? 0) - p.vx) * 8))
    }
    return act(towards(30 - deck - (p.vx - (ferry.x - ferry.prevX)) * 6))
  }
}
