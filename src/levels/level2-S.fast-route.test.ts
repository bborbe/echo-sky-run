import { describe, expect, it } from 'vitest'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { LEVEL_2_S_PROFILE, LEVEL_2_S_FAST_FRAMES, level2SFastRouteSprintAt, runLevel2SFastRoute } from './level2-S.route.ts'
import { LEVEL_2_S_AUTOPILOT_FRAMES } from './level2-S.times.ts'
import { SETPIECE_BEATS } from './setpiece.ts'

// 2-S's fast route, measured through the real `stepSim`. The route is a designed line, not "hold the
// sprint key": sprinting everywhere is measurably SLOWER here, because at sprint the Echo carries Pip
// past a landing before he can step off. The line sprints the two beats the beat table marks
// `sprint: true` and runs the other two.

describe('the 2-S fast route', () => {
  const route = runLevel2SFastRoute()

  it('clears the level with no deaths', () => {
    expect(route.died).toBe(false)
    expect(route.won).toBe(true)
    expect(route.deaths).toBe(0)
  })

  it('matches its pinned frame count', () => {
    expect(route.frames).toBe(LEVEL_2_S_FAST_FRAMES)
  })

  it('is faster than the casual clear the fun rubric measures', () => {
    expect(route.frames).toBeLessThan(LEVEL_2_S_AUTOPILOT_FRAMES)
  })

  it('sprints only inside the two sprint beats', () => {
    const sprintBeats = SETPIECE_BEATS.filter((beat) => beat.sprint)
    for (const beat of SETPIECE_BEATS) {
      const inside = beat.gapFrom
      expect(level2SFastRouteSprintAt(inside), `${beat.id} at its gap`).toBe(sprintBeats.includes(beat))
    }
  })

  it('beats a hold-sprint-everywhere run, which is the naive route', () => {
    // The claim the route module makes in prose, asserted: sprinting from the first frame overshoots
    // the landings and finishes later than the designed line.
    const everywhere = runAutopilot(LEVEL_2_S_PROFILE, { sprint: true, maxFrames: 12000, rules: { momentumEcho: true } })
    expect(everywhere.won).toBe(true)
    expect(route.frames).toBeLessThan(everywhere.frames)
  })
})
