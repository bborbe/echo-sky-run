// The closing warning of the Echo gates: how far a gate's leaf has crept into its doorway in the last second of the
// Echo that holds it. Shared by every look that draws the warning — the Meadow's machinery (world.ts) and the
// Tempest Works' gates (tempest-machines.ts) — so the gate, the Crown's gates and the plain doors ask one function.

import { ECHO_BLINK_F } from '../echo/echo.ts'
import { overlaps } from '../game/enemies.ts'
import { ghostPresses, switchOf, switchPressed, type Door } from '../game/switches.ts'
import { PLAYER_W } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import type { WorldState } from './world.ts'

/** How far a leaf has crept back into the doorway by the end of its Echo's blink. Super Pip still fits. */
export const GATE_CREEP_PX = 15

/**
 * One shared box for the renderer's "is a switch pressed" read. `PlayerState` carries no width, so
 * the box is built the way the sim builds it; it is filled per call and never retained.
 */
const PRESS_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

export function pressBox(player: PlayerState): typeof PRESS_BOX {
  PRESS_BOX.x = player.x
  PRESS_BOX.y = player.y
  PRESS_BOX.h = player.h
  return PRESS_BOX
}

/** A gate as a kit draws it: every Echo door that touches another is one leaf in one frame. */
export interface SluiceGate {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly doors: readonly Door[]
}

/** The doors of a level, joined into gates: side by side or one above the other, they lift as one. */
export function sluiceGates(doors: readonly Door[]): readonly SluiceGate[] {
  const left = [...doors]
  const gates: SluiceGate[] = []
  while (left.length > 0) {
    const group = left.splice(0, 1)
    for (let grew = true; grew; ) {
      grew = false
      for (let i = left.length - 1; i >= 0; i--) {
        const d = left[i]
        if (!group.some((g) => d.x <= g.x + g.w && d.x + d.w >= g.x && d.y <= g.y + g.h && d.y + d.h >= g.y)) continue
        group.push(...left.splice(i, 1))
        grew = true
      }
    }
    const x = Math.min(...group.map((d) => d.x))
    const y = Math.min(...group.map((d) => d.y))
    const w = Math.max(...group.map((d) => d.x + d.w)) - x
    const h = Math.max(...group.map((d) => d.y + d.h)) - y
    gates.push({ x, y, w, h, doors: group })
  }
  return gates
}

/**
 * True when a latching door would stay open if the gear were let go right now: the same condition
 * `stepSwitches` sets and clears its latch with — already latched, or Pip past the door's right edge
 * with nothing pressing, so the latch is set the moment the Echo fades (`!pressed && player.x >= door.x + door.w`).
 */
function staysLatched(door: Door, player: { readonly x: number }): boolean {
  return door.latches && (door.latched || player.x >= door.x + door.w)
}

/**
 * How many px of its leaf hang in a gate's doorway. Shut, all of it. Held by an Echo it is up, and
 * through the Echo's blink it creeps down, so the last second is seen at the gate as well as on the
 * ghost. The doorway stays free until the door itself shuts.
 *
 * Only while a living Echo is what holds the gate: the gear is asked with the room's own rule
 * (`echoRooms`, as the door, the lit gear and the sounds ask it), and there is no warning when
 * something else holds the gate on its own — Pip on the gear or in the doorway, a slime or a beetle
 * on the gear, a slime-only plate, a latch (or a latching door Pip is already past) — or when another
 * Echo that lives longer keeps it up.
 */
export function gateHangs(
  state: Pick<WorldState, 'switches' | 'player' | 'echoes' | 'enemies' | 'echoRooms'>,
  gate: SluiceGate,
  toe: number,
): number {
  const door = gate.doors[0]
  if (!gate.doors.some((d) => d.open)) return gate.h
  const sw = switchOf(state.switches, door)
  if (sw === null || sw.slimeOnly === true || staysLatched(door, state.player)) return toe
  const player = pressBox(state.player)
  if (overlaps(player, sw) || gate.doors.some((d) => overlaps(player, d))) return toe
  const wholeGhost = state.echoRooms !== undefined
  if (switchPressed(sw, player, [], state.enemies, wholeGhost)) return toe
  let life = 0
  // Whichever ghost holds the gear by the door's own rule, by its body too: no gate shuts without its warning.
  for (const echo of state.echoes) if (ghostPresses(sw, echo, wholeGhost)) life = Math.max(life, echo.life)
  if (life === 0 || life >= ECHO_BLINK_F) return toe
  return toe + Math.round((GATE_CREEP_PX - toe) * (1 - life / ECHO_BLINK_F))
}

/** A level's gates, grouped once per door list (the lists never change), as the Meadow machinery keeps them. */
const gateGroups = new WeakMap<readonly Door[], readonly SluiceGate[]>()
function groupsOf(doors: readonly Door[]): readonly SluiceGate[] {
  let groups = gateGroups.get(doors)
  if (groups === undefined) {
    groups = sluiceGates(doors)
    gateGroups.set(doors, groups)
  }
  return groups
}

/**
 * How far a gate's leaf has crept into its doorway right now, for the looks that do not run the
 * Meadow's machinery (the Crown of Hours, the plain rooms and Tempest Works): 0 while no Echo is in
 * its last second.
 */
export function gateCreep(state: Pick<WorldState, 'switches' | 'player' | 'echoes' | 'enemies' | 'echoRooms'>, door: Door): number {
  if (!door.open) return 0
  const gate = groupsOf(state.switches.doors).find((g) => g.doors.includes(door))
  if (gate === undefined) return 0
  return gateHangs(state, gate, 0)
}
