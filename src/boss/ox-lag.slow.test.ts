// The Stormwright's attack judged by a cue-driven player: a player that knows no beat schedule and
// reacts only to what the picture shows — round 1's heads-up (the fist-closing marker), the shadow
// band (`slam === 'windup'` with its place) and round 3's strip outline (`strip === 'warn'`). It sees
// the room `eye` frames late and its reaction takes `react` frames in all from a cue's first frame,
// pressing jump only while the blow is still ahead. The grids prove the fight is fair to such a
// player; the very slow player proves the heads-up is what saves him; the old move still loses round 3.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { OX_CUE_JUMP_FROM_F, OX_CUE_JUMP_TO_F, OX_CUE_LEAD, OX_CUE_HOP_FROM_F, OX_CUE_HOP_TO_F, playOxCue } from './ox-player.ts'

const PLACES = { 1: [40, 100, 240, 344], 2: [64, 100, 240, 300], 3: [40, 100, 240, 344] } as const
const MOMENTS = [0, 40, 80, 120, 160, 200, 240, 280] as const
const AIRS = [14, 22] as const
const ROWS = [[24, 6], [27, 12], [39, 6], [39, 12]] as const

describe('the cue-driven player: the grids', () => {
  it('wins rounds 1, 2 and 3 and the whole fight in 64 of 64 runs per row, without a death, at (24, 6), (27, 12), (39, 6) and (39, 12)', () => {
    // Each row is 64 runs per round and per fight: four start places x eight wait lengths at the spawn
    // (the clock moments 0..280, walked to the home place with the cue dodge) x two cast heights (h 14,
    // limit 4000 f / 9000 f for the fight). The runs are one per combination, not every place sampled
    // at every boss phase. Rerun 2026-12-24 after the cue-only route (the wind-age count and the
    // lever, no clock read) and the late-arrival answer; won / deaths>0 per row:
    //   (24, 6):  round 1 64/64 0 · round 2 64/64 0 · round 3 64/64 0 · fight 64/64 0
    //   (27, 12): round 1 64/64 0 · round 2 64/64 0 · round 3 64/64 0 · fight 64/64 0
    //   (39, 6):  round 1 64/64 0 · round 2 64/64 0 · round 3 64/64 0 · fight 64/64 0
    //   (39, 12): round 1 64/64 0 · round 2 64/64 0 · round 3 64/64 0 · fight 64/64 0
    for (const [react, eye] of ROWS) {
      for (const round of [1, 2, 3] as const) {
        let won = 0
        let dead = 0
        let n = 0
        for (const x of PLACES[round]) {
          for (const clock of MOMENTS) {
            for (const air of AIRS) {
              n += 1
              const r = playOxCue({ round, react, eye, x, h: 14, clock, air, seed: 4242 + n, limit: 4000 })
              if (r.won) won += 1
              if (r.deaths > 0) dead += 1
            }
          }
        }
        expect(n).toBe(64)
        expect(won, `round ${round} (${react}, ${eye}) won`).toBe(64)
        expect(dead, `round ${round} (${react}, ${eye}) deaths`).toBe(0)
      }
      let won = 0
      let dead = 0
      let n = 0
      for (const x of PLACES[1]) {
        for (const clock of MOMENTS) {
          for (const air of AIRS) {
            n += 1
            const r = playOxCue({ round: 1, fight: true, react, eye, x, h: 14, clock, air, seed: 4242 + n, limit: 9000 })
            if (r.won) won += 1
            if (r.deaths > 0) dead += 1
          }
        }
      }
      expect(n).toBe(64)
      expect(won, `fight (${react}, ${eye}) won`).toBe(64)
      expect(dead, `fight (${react}, ${eye}) deaths`).toBe(0)
    }
  }, 600000)
})

describe('the very slow player is saved by the heads-up', () => {
  it('react 57 f, eye 12 f, round 1, jittered: 150 of 150 survive the floor beats, 0 of 150 without the heads-up, and 142 of 150 win the round', () => {
    // Standing at the spawn the floor beats blow at 354, 654 and 954. Round 1's heads-up shows 84 f
    // before the blow: a reaction jittered around 57 f (triangular, ±10.5; the room seen 12 f late)
    // presses jump 16.5..37.5 f before the blow, which clears the band (a press 2..41 f before the
    // blow clears it). Without the heads-up the shadow band's 44 f leave the press after the blow:
    // every seed dies at the first blow (354). The route's win count is a measurement of this route
    // at this reaction: 142 of 150 (rerun 2026-12-24 after the cue-only route).
    let survived = 0
    let survivedNoCue = 0
    let won = 0
    const presses = new Set<number>()
    for (let i = 1; i <= 150; i++) {
      const seed = i * 7919
      let press = -1
      if (playOxCue({ round: 1, still: true, react: 57, eye: 12, jitter: true, seed, limit: 1000, trace: (n, _s, keys) => { if (press < 0 && keys.press) press = n } }).won) survived += 1
      if (press >= 0) presses.add(press)
      if (playOxCue({ round: 1, still: true, react: 57, eye: 12, jitter: true, seed, limit: 1000, headsUp: false }).won) survivedNoCue += 1
      if (playOxCue({ round: 1, react: 57, eye: 12, jitter: true, seed, limit: 3600 }).won) won += 1
    }
    expect(survived).toBe(150)
    expect(survivedNoCue).toBe(0)
    expect(won).toBe(142)
    // The stationary control is jittered too: the press lands 2..41 f before the first blow (354), at
    // more than one tick across the seeds (without the jitter all 150 would press on the same tick).
    expect(presses.size).toBeGreaterThan(1)
    for (const p of presses) {
      expect(p).toBeGreaterThanOrEqual(354 - OX_CUE_JUMP_FROM_F)
      expect(p).toBeLessThanOrEqual(354 - OX_CUE_JUMP_TO_F)
    }
  }, 300000)
})

describe('round 3: the new move wins, round 1’s move loses', () => {
  it('the old move wins 0 of 150 per row, the new move all 150 without a death, at (24, 6), (27, 12), (39, 6) and (39, 12)', () => {
    // Recorded 2026-12-24 (the cue-driven player, fixed reaction per row, 150 seeds for the route's
    // jitter; rerun after the cue-only route): old move 0/150 at every row (deaths 25, 55, 81, 101);
    // new move 150/150, deaths 0, at every row.
    for (const [react, eye] of ROWS) {
      for (const move of ['old', 'new'] as const) {
        let won = 0
        let dead = 0
        for (let i = 1; i <= 150; i++) {
          const r = playOxCue({ round: 3, move, react, eye, seed: i * 7919, limit: 3600 })
          if (r.won) won += 1
          if (r.deaths > 0) dead += 1
        }
        const label = `${move} move (${react}, ${eye})`
        if (move === 'old') expect(won, label).toBe(0)
        else {
          expect(won, label).toBe(150)
          expect(dead, label).toBe(0)
        }
      }
    }
  }, 300000)
})

describe('the full cue-driven player reads only the delayed view', () => {
  it('playOxCue never reads the round\'s clock or the beat table: no `.frames` access, no OX_BEAT, no oxNextBlow', () => {
    // The route's cast and steering decisions come from what the delayed view shows (the wind, the
    // lever, the Echo's place and motion, what the ox is doing) and the player's own tick count since
    // it saw the wind change. Reading the round's clock (`view.frames`) or the beat table would be
    // the invisible schedule again, so the source of `playOxCue` is checked for both.
    const path = fileURLToPath(new URL('./ox-player.ts', import.meta.url))
    const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
    const found: string[] = []
    const visit = (node: ts.Node): void => {
      const at = `${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
      if (ts.isPropertyAccessExpression(node) && node.name.text === 'frames') found.push(`.frames at line ${at}`)
      if (ts.isIdentifier(node) && (node.text === 'OX_BEAT' || node.text === 'oxNextBlow')) found.push(`${node.text} at line ${at}`)
      node.forEachChild(visit)
    }
    const walk = (node: ts.Node): void => {
      if (ts.isFunctionDeclaration(node) && node.name?.text === 'playOxCue' && node.body !== undefined) node.body.forEachChild(visit)
      node.forEachChild(walk)
    }
    walk(source)
    expect(found).toEqual([])
  })
})

describe('the cue-driven dodge is cue-timed, never early', () => {
  it('round 3: the hop comes react - eye frames after the strip outline first shows in the seen view, and only while the blow is ahead', () => {
    // The picture's own telegraph lengths: the outline stands OX_CUE_LEAD.strip frames before the blow.
    expect(OX_CUE_LEAD).toEqual({ headsUp: 84, band: 44, strip: 43 })
    expect(OX_CUE_HOP_TO_F).toBeLessThan(OX_CUE_HOP_FROM_F)
    for (const [react, eye] of ROWS) {
      let outlineAt = -1
      let hopAt = -1
      let hopSeen = ''
      playOxCue({
        round: 3, react, eye, x: 40, h: 14, clock: 0, air: 14, seed: 4242, limit: 400,
        trace: (n, seen, keys) => {
          if (outlineAt < 0 && seen.strip === 'warn') outlineAt = n
          if (hopAt < 0 && keys.press && outlineAt >= 0) {
            hopAt = n
            hopSeen = seen.strip
          }
        },
      })
      expect(outlineAt, `(${react}, ${eye}) outline`).toBeGreaterThan(0)
      expect(hopAt, `(${react}, ${eye}) hop`).toBeGreaterThan(outlineAt)
      // The reaction is react frames in all from the cue's first frame; the seen view already lags eye.
      expect(hopAt - outlineAt, `(${react}, ${eye}) delay`).toBe(Math.max(0, react - eye))
      // The blow was still ahead when the hop was pressed (the outline still shown, never the blow).
      expect(hopSeen, `(${react}, ${eye}) seen`).toBe('warn')
    }
  })

  it('round 1: the floor jump is never earlier than react - eye frames after the heads-up; a slow player answers the heads-up itself', () => {
    expect(OX_CUE_JUMP_TO_F).toBeLessThan(OX_CUE_JUMP_FROM_F)
    for (const react of [24, 39, 57]) {
      const eye = 12
      let markerAt = -1
      let jumpAt = -1
      let jumpSeen = ''
      playOxCue({
        round: 1, react, eye, x: 40, h: 14, clock: 0, air: 14, seed: 4242, limit: 500,
        trace: (n, seen, keys) => {
          if (markerAt < 0 && seen.headsUp) markerAt = n
          if (jumpAt < 0 && keys.press && markerAt >= 0) {
            jumpAt = n
            jumpSeen = seen.slam
          }
        },
      })
      expect(markerAt, `react ${react} marker`).toBeGreaterThan(0)
      expect(jumpAt, `react ${react} jump`).toBeGreaterThan(markerAt)
      expect(jumpAt - markerAt, `react ${react} delay`).toBeGreaterThanOrEqual(Math.max(0, react - eye))
      expect(jumpSeen, `react ${react} seen`).not.toBe('blow')
      // A 57 f reactor cannot answer the shadow band (44 f): he answers the heads-up itself, at the
      // reaction and no earlier. The faster rows leave the heads-up for the band (its jump would be
      // too early to clear the blow) and answer the band at their reaction.
      if (react === 57) expect(jumpAt - markerAt).toBe(react - eye)
    }
  })
})
