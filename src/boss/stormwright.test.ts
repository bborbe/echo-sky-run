import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  STORMWRIGHT_ATTACKS,
  STORMWRIGHT_HP_PER_PHASE,
  STORMWRIGHT_HITS_TOTAL,
  STORMWRIGHT_PHASES,
  STORMWRIGHT_PLATFORM_W,
  STORMWRIGHT_PLATFORM_X,
  STORMWRIGHT_TELEGRAPH_MIN_F,
  applyStormwrightHit,
  createStormwrightHazardField,
  createStormwrightState,
  stormwrightAttackEvents,
  stormwrightDefeated,
  stormwrightHazards,
  stormwrightPhase,
  stepStormwright,
  type StormwrightAttackId,
  type StormwrightForce,
  type StormwrightState,
} from './stormwright.ts'

// The Stormwright, from the game description § 4 ("Boss: The Stormwright (World 4)"). Two properties
// are asserted here, and they are the ones the task's SC3–SC4 name: every attack spawns the force
// its spec row names, and the telegraph floor is read from the state machine rather than the table.

const SPEC_PATH = resolve(import.meta.dirname, '../../spec/world-4-boss.md')

interface SpecRow {
  readonly id: StormwrightAttackId
  readonly force: StormwrightForce
  readonly telegraph: number
}

/** Parse the attack table in the repo's spec mirror: `| \`id\` | force | telegraph |`. */
function parseSpecTable(): SpecRow[] {
  const text = readFileSync(SPEC_PATH, 'utf8')
  const rows: SpecRow[] = []
  for (const line of text.split('\n')) {
    const m = /^\|\s*`([a-z-]+)`\s*\|\s*([a-z-]+)\s*\|\s*(\d+)\s*\|$/.exec(line.trim())
    if (m !== null) rows.push({ id: m[1] as StormwrightAttackId, force: m[2] as StormwrightForce, telegraph: Number(m[3]) })
  }
  return rows
}

/** Step a whole fight, landing a hit only once every attack of the phase has fired. */
function runFullFight(): StormwrightState {
  const state = createStormwrightState()
  const fired = new Set<string>()
  for (let f = 0; f < 50000 && !stormwrightDefeated(state); f += 1) {
    stepStormwright(state)
    for (const event of stormwrightAttackEvents(state)) fired.add(event.id)
    const phase = stormwrightPhase(state)
    if (phase === null) break
    if (phase.attacks.every((id) => fired.has(id)) && state.invulnFrames === 0) applyStormwrightHit(state)
  }
  return state
}

describe('the Stormwright attack table', () => {
  it('agrees with the spec mirror: per row, the force and the telegraph length', () => {
    const rows = parseSpecTable()
    expect(rows.length).toBe(4)
    for (const row of rows) {
      const attack = STORMWRIGHT_ATTACKS.find((entry) => entry.id === row.id)
      expect(attack, `${row.id} must be in STORMWRIGHT_ATTACKS`).toBeDefined()
      expect(attack?.force, `${row.id} force`).toBe(row.force)
      expect(attack?.windupFrames, `${row.id} windup`).toBe(row.telegraph)
    }
  })

  it('names at least two distinct forces across the table', () => {
    expect(new Set(STORMWRIGHT_ATTACKS.map((attack) => attack.force)).size).toBeGreaterThanOrEqual(2)
  })

  it('has three phases and six hits in total, two per phase', () => {
    expect(STORMWRIGHT_PHASES.length).toBe(3)
    expect(STORMWRIGHT_HITS_TOTAL).toBe(STORMWRIGHT_HP_PER_PHASE * STORMWRIGHT_PHASES.length)
    expect(STORMWRIGHT_HITS_TOTAL).toBe(6)
  })

  it('gives every attack a telegraph at or above the floor, with the floor pinned to 18', () => {
    expect(STORMWRIGHT_TELEGRAPH_MIN_F).toBe(18)
    for (const attack of STORMWRIGHT_ATTACKS) {
      expect(attack.windupFrames, `${attack.id} windup`).toBeGreaterThanOrEqual(STORMWRIGHT_TELEGRAPH_MIN_F)
    }
  })
})

describe('the measured telegraph and the spawned force', () => {
  it('measures every attack as the frames between telegraph-start and hitbox-active, equal to its windup', () => {
    const state = runFullFight()
    const events = stormwrightAttackEvents(state)
    expect(events.length).toBeGreaterThan(0)
    for (const event of events) {
      const measured = event.hitboxActive - event.telegraphStart
      expect(measured, `${event.id} measured telegraph`).toBeGreaterThanOrEqual(STORMWRIGHT_TELEGRAPH_MIN_F)
      const declared = STORMWRIGHT_ATTACKS.find((entry) => entry.id === event.id)
      expect(measured).toBe(declared?.windupFrames)
    }
    const ids = new Set(events.map((event) => event.id))
    expect(ids.size).toBe(4)
  })

  it('spawns the force the table names on every active frame of every attack', () => {
    const state = createStormwrightState()
    const field = createStormwrightHazardField()
    const seen = new Map<StormwrightAttackId, Set<StormwrightForce>>()
    const fired = new Set<string>()
    for (let f = 0; f < 50000 && !stormwrightDefeated(state); f += 1) {
      stepStormwright(state)
      for (const event of stormwrightAttackEvents(state)) fired.add(event.id)
      const currentId = stormwrightPhase(state)?.attacks[state.attackIndex]
      const attack = STORMWRIGHT_ATTACKS.find((entry) => entry.id === currentId)
      if (attack !== undefined) {
        const count = stormwrightHazards(state, field)
        if (count > 0) {
          const kinds = seen.get(attack.id) ?? new Set<StormwrightForce>()
          for (let i = 0; i < count; i += 1) kinds.add(field.hazards[i].kind)
          seen.set(attack.id, kinds)
        }
      }
      const phase = stormwrightPhase(state)
      if (phase === null) break
      if (phase.attacks.every((id) => fired.has(id)) && state.invulnFrames === 0) applyStormwrightHit(state)
    }
    for (const attack of STORMWRIGHT_ATTACKS) {
      const kinds = seen.get(attack.id)
      expect(kinds, `${attack.id} must spawn a hazard`).toBeDefined()
      expect([...(kinds ?? [])], `${attack.id} spawned force`).toEqual([attack.force])
    }
  })

  it('closes an in-flight event when a hit advances the phase during its windup', () => {
    const state = createStormwrightState()
    stepStormwright(state)
    expect(state.eventCount).toBe(1)
    expect(state.events[0].hitboxActive).toBe(-1)
    applyStormwrightHit(state)
    state.invulnFrames = 0
    applyStormwrightHit(state)
    const events = stormwrightAttackEvents(state)
    expect(events.length).toBe(1)
    expect(events[0].hitboxActive).toBeGreaterThanOrEqual(events[0].telegraphStart)
  })

  it('spawns every attack hazard on the centre platform, where the player fights', () => {
    const field = createStormwrightHazardField()
    for (const phase of STORMWRIGHT_PHASES) {
      phase.attacks.forEach((id, index) => {
        const state = createStormwrightState()
        state.phaseIndex = STORMWRIGHT_PHASES.indexOf(phase)
        state.attackIndex = index
        const attack = STORMWRIGHT_ATTACKS.find((entry) => entry.id === id)
        expect(attack, id).toBeDefined()
        state.attackFrame = (attack?.windupFrames ?? 0) + 1
        const count = stormwrightHazards(state, field)
        expect(count, `${id} hazards`).toBeGreaterThan(0)
        for (let i = 0; i < count; i += 1) {
          const h = field.hazards[i]
          expect(h.x, `${id} hazard left edge`).toBeGreaterThanOrEqual(STORMWRIGHT_PLATFORM_X)
          expect(h.x + h.w, `${id} hazard right edge`).toBeLessThanOrEqual(STORMWRIGHT_PLATFORM_X + STORMWRIGHT_PLATFORM_W)
        }
      })
    }
  })
})
