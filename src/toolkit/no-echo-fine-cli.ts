/**
 * The by-hand fine no-Echo search for B-2 "The Sleeping Fountain": one step and size per run, inputs
 * of 1, 2 and 6 frames with the sprint meter kept full (more than the game allows, so it can only
 * find more ways). Run it one at a time and store the printed line in
 * src/levels/test/test-b-2-no-echo-fine.ts (the fast test test-b-2-no-echo-fine.test.ts compares the
 * level's checksum with the stored one):
 *
 *   npm run no-echo-fine -- 3 small
 *   npm run no-echo-fine -- 3 super
 *   npm run no-echo-fine -- back 157.2 super     (step 6 from the water back to the bank)
 *
 * Step 6 Super alone takes about 17 minutes on the laptop (1.9M states); the nightly runs the
 * coarser 6-frame search instead (`holds=6`).
 */

import { PLAYER_W, TILE } from '../physics/constants.ts'
import { stepSim } from '../game/sim.ts'
import { mk } from '../levels/test/test-b-2-route.ts'
import { FINE_HOLDS, fineChecksum } from '../levels/test/test-b-2-no-echo-fine.ts'
import { LEVEL_META, LEVEL_ROWS } from '../levels/test/test-b-2.level.ts'
import { flagRules } from '../levels/level-rules.ts'
import { noEchoWorld, searchNoEcho, startsAtFlag } from './no-echo-ways.ts'

const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const args = process.argv.slice(2)
const mode = args[0]
const isSize = (s: string | undefined): s is 'small' | 'super' => s === 'small' || s === 'super'
const ok = mode === 'back' ? isSize(args[2]) && Number.isFinite(Number(args[1])) : /^[1-7]$/.test(mode ?? '') && isSize(args[1])
if (!ok) {
  console.error('usage: npm run no-echo-fine -- <1..7> <small|super>   or   npm run no-echo-fine -- back <col> <small|super>')
  process.exit(2)
}
const holdsArg = process.env.FINE_HOLDS === '6' ? [6] : FINE_HOLDS

function report(key: string, r: ReturnType<typeof searchNoEcho>): void {
  const verdict = r.found ? 'found a way' : r.exhausted && r.unfinished === null ? 'frontier empty, nothing found' : `unfinished ${r.unfinished}`
  console.log(
    JSON.stringify({
      key,
      states: r.states,
      found: r.found,
      exhausted: r.exhausted,
      unfinished: r.unfinished,
      verdict,
      holds: holdsArg.join(', '),
      seconds: Number(r.seconds.toFixed(1)),
      checksum: fineChecksum(LEVEL_ROWS, LEVEL_META),
    }),
  )
}

if (mode === 'back') {
  const col = Number(args[1])
  const sizeArg = args[2] as 'small' | 'super'
  const isBig = sizeArg === 'super'
  const s = mk(147, isBig) as any
  s.field.airCharges = 0
  s.player.x = col * TILE
  s.player.y = 224 - s.player.h
  s.player.meter = 112
  for (let i = 0; i < 2; i++) stepSim(s, IDLE)
  const r = searchNoEcho({
    starts: [s],
    target: (z) => z.player.grounded && Math.abs(z.player.y + z.player.h - 14 * TILE) < 0.1 && z.player.x + PLAYER_W <= 153 * TILE && (!isBig || z.power === 'super'),
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: holdsArg,
    maxStates: 2_000_000,
    maxMs: 25 * 60_000,
    maxFrames: 400,
  })
  report(`back col ${col} ${sizeArg}`, r)
} else {
  const room = Number(mode) - 1
  const big = args[1] === 'super'
  const w = noEchoWorld(LEVEL_ROWS, flagRules(LEVEL_META as never), [])
  const next = w.starts[room + 1]
  const target = next === undefined ? (s: any) => s.goalReached : (s: any) => s.respawn.x >= next * TILE
  const r = searchNoEcho({
    starts: startsAtFlag(w, room, big),
    target,
    keyEnemies: () => false,
    keyMeter: false,
    fullMeter: true,
    holdFrames: holdsArg,
    maxStates: 2_000_000,
    maxMs: 25 * 60_000,
    maxFrames: 400,
  })
  report(`step ${room + 1} ${big ? 'Super' : 'small'}`, r)
}
