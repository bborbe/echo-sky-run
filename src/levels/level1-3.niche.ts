/**
 * The 1-3 secret-niche probe: the scripted no-Echo instrument behind criterion 1 (Echo necessity) for
 * 1-3, shared by `level1-3.niche.test.ts` and the level rater (`src/toolkit/rate.ts`).
 *
 * The niche's ledge sits seven tiles above the run-out floor — past a plain jump's ~4.2-tile peak —
 * so only an Echo placed mid-air reaches it. R1 (Echo allowed) contains a niche column at the ledge
 * band; R2 (the Echo key never pressed) contains none. The reachability solver cannot answer this —
 * the windmill prop makes the level unsupported — so a scripted simulation is the instrument.
 */

import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { LEVEL_1_3_NICHE, LEVEL_META, LEVEL_ROWS } from './level1-3.level.ts'
import { profileRules } from './level-rules.ts'

const NICHE = LEVEL_1_3_NICHE
/** The run-out floor: the niche's ledge is documented as seven tiles above it. */
export const RUN_OUT_FLOOR_ROW = NICHE.ledgeRow + 7
/** The row band a player occupies standing on the niche's ledge. */
const LEDGE_ROW_BAND: readonly [number, number] = [NICHE.ledgeRow - 1, NICHE.ledgeRow]
/** Start far enough left of the niche mouth to build a run-up on the flat run-out. */
const START_COL = NICHE.firstCol - 8

/** A player standing on the run-out floor, ready to run right and jump. */
function runOutStart() {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, profileRules(LEVEL_META))
  const p = sim.player
  p.h = 14
  p.x = START_COL * TILE + 2
  p.y = RUN_OUT_FLOOR_ROW * TILE - 14
  p.vx = 0
  p.vy = 0
  p.grounded = true
  p.coyote = 6
  p.jumpBuffer = 0
  return sim
}

/**
 * The columns the scripted player can occupy at the niche's ledge band. For every jump frame `t`
 * and Echo-press offset `e`, the player runs right, jumps at `t` holding jump, and presses Echo at
 * `t + e` — landing on the Echo and jumping again carries the second arc onto the ledge.
 */
export function reachableNicheColumns(echoEnabled: boolean): Set<number> {
  const cols = new Set<number>()
  for (let t = 0; t <= 120; t += 2) {
    for (let e = 0; e <= 48; e += 2) {
      const sim = runOutStart()
      for (let f = 0; f < 240; f++) {
        const rising = f >= t && f - t <= 60
        const input: SimInput = {
          left: false,
          right: true,
          jump: rising,
          jumpPressed: f === t,
          sprint: false,
          echoPressed: echoEnabled && f === t + e,
        }
        stepSim(sim, input)
        const p = sim.player
        const botRow = Math.floor((p.y + p.h - 1) / TILE)
        if (botRow >= LEDGE_ROW_BAND[0] && botRow <= LEDGE_ROW_BAND[1]) {
          cols.add(Math.floor((p.x + 6) / TILE))
        }
        if (sim.deaths > 0) break
      }
    }
  }
  return cols
}


/** Whether a set of columns reaches into the niche. */
export function inNiche(cols: ReadonlySet<number>): boolean {
  return [...cols].some((c) => c >= NICHE.firstCol && c <= NICHE.lastCol)
}
