/**
 * The death recorder: the buffer shape, the default-off contract, and one death captured through the
 * real fixed step so the payload is proven against the death site rather than against a stub.
 *
 * The discriminating assertion is the position: a count-only recorder, or one that reads `sim.player`
 * after the step, reports the respawn point instead of the spot Pip fell from. The map below has no
 * floor, so the death is deterministic and the two positions are far apart.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import {
  createDeathRecorder,
  DEATH_RECORD_FORMAT,
  DEATH_RECORD_VERSION,
  type DeathEvent,
} from './death-record.ts'

const IDLE: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** No floor under the spawn: Pip falls out of the map on the first few steps, every run. */
const NO_FLOOR_ROWS: readonly string[] = [
  '##########',
  '#F.......#',
  '#........#',
  '#........#',
  '#S.......#',
  '#........#',
]

describe('createDeathRecorder', () => {
  it('allocates nothing when recording is off', () => {
    expect(createDeathRecorder(false)).toBeNull()
  })

  it('serialises the recorded events under a tagged, versioned payload', () => {
    const recorder = createDeathRecorder(true)
    expect(recorder).not.toBeNull()
    if (recorder === null) return

    const event: DeathEvent = { level: '1-2', x: 64, y: 88, cause: 'pit', frame: 12 }
    recorder.record(event)

    const payload = JSON.parse(recorder.serialise()) as {
      format: string
      version: number
      events: DeathEvent[]
    }
    expect(payload.format).toBe(DEATH_RECORD_FORMAT)
    expect(payload.version).toBe(DEATH_RECORD_VERSION)
    expect(payload.events).toEqual([event])
  })
})

describe('a death through the real fixed step', () => {
  it('records the death site, its level and its cause — not the respawn point', () => {
    const map = parseLevel(NO_FLOOR_ROWS)
    const sim = createSim(map)
    const recorder = createDeathRecorder(true)
    if (recorder === null) throw new Error('recorder must exist when enabled')

    const spawnX = sim.player.x
    const spawnY = sim.player.y
    let recorded = false

    for (let frame = 0; frame < 240 && !recorded; frame++) {
      // The same capture `main.ts` does: the box *before* the step, because `stepSim` mutates the
      // player in place and `respawnPlayer` has already moved him by the time it returns.
      const before = sim.player
      const deathBox = { x: before.x, y: before.y, w: PLAYER_W, h: before.h }
      const deathsBefore = sim.deaths

      stepSim(sim, IDLE)

      if (sim.deaths > deathsBefore) {
        recorder.record({
          level: '1-1',
          x: deathBox.x,
          y: deathBox.y,
          cause: sim.lastDeath ?? 'hazard',
          frame: sim.frames,
        })
        recorded = true
      }
    }

    expect(recorded, 'Pip must fall out of a floorless map within 240 frames').toBe(true)
    expect(recorder.events).toHaveLength(1)

    const [death] = recorder.events
    expect(death.level).toBe('1-1')
    expect(death.cause).toBe('pit')
    // He fell: the recorded spot is far below the spawn, and it is not the origin a stub would emit.
    expect(death.y).toBeGreaterThan(spawnY + TILE)
    expect(death.x).toBeGreaterThan(0)
    expect(death.x).toBeCloseTo(spawnX, 5)
    // And it is not the respawn point `respawnPlayer` left him at.
    expect(death.y).not.toBeCloseTo(sim.player.y, 1)
  })
})
