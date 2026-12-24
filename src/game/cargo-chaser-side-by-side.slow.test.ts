// Levels without a Royal Chaser behave exactly as before the chaser-called lift (5-2 step 2b): the
// three shipped levels with called platforms, driven 900 frames of seeded keys each and keyed every
// 30 frames with the solver's state key, give the same digests they gave on b425b067 before the
// change. The golden replay tests of 2-2 and 2-4 pin the same runs frame-exact.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { stateKey } from '../toolkit/reachability.ts'
import { LEVEL_META as M22, LEVEL_ROWS as R22 } from '../levels/level2-2.level.ts'
import { LEVEL_META as M24, LEVEL_ROWS as R24 } from '../levels/level2-4.level.ts'
import { LEVEL_ROWS as R2B } from '../levels/level2-B.level.ts'
import { profileRules } from '../levels/level-rules.ts'
import { simRulesFor } from '../levels/sim-rules.ts'

function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
function hash(str: string): string {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}
function run(rows: readonly string[], rules: never, seed: number, frames: number): string {
  const sim = createSim(parseLevel(rows), undefined, rules)
  const rnd = seeded(seed)
  let dir = 0
  let jumpHold = 0
  let acc = ''
  for (let f = 0; f < frames; f++) {
    if (rnd() < 0.2) dir = rnd() < 0.45 ? 1 : rnd() < 0.6 ? -1 : 0
    let pressed = false
    if (jumpHold > 0) jumpHold -= 1
    else if (sim.player.grounded && rnd() < 0.06) {
      pressed = true
      jumpHold = 8 + Math.floor(rnd() * 8)
    }
    const input: SimInput = { left: dir < 0, right: dir > 0, jump: jumpHold > 0, jumpPressed: pressed, sprint: rnd() < 0.4, echoPressed: rnd() < 0.02 }
    stepSim(sim, input)
    if (f % 30 === 0) acc += stateKey(sim)
  }
  return `${hash(acc)}:${sim.frames}:${sim.player.x}:${sim.player.y}:${sim.cargo.cargo.map((c) => `${c.x},${c.y},${c.callState}`).join('|')}`
}

describe('called-platform levels without a Chaser run exactly as before', () => {
  it('2-2, 2-4 and 2-B give the digests measured on b425b067', () => {
    expect(run(R22, profileRules(M22) as never, 11, 900)).toBe('ab014c79:900:244.125:458.625:208,496,2|600,512,0|857,592,0|1760,384,0|1872,592,0|2400,592,0|2568,352,0')
    expect(run(R24, profileRules(M24) as never, 22, 900)).toBe('e28ab08c:900:193.71875:372.25:832,240,0|1056,416,0|2216,416,0|3648,416,0|4216,416,0')
    expect(run(R2B, simRulesFor('2-B') as never, 33, 900)).toBe('a054b4fb:900:220.15625:286.5625:320,320,0|608,320,0|1424,224,0')
  })
})
