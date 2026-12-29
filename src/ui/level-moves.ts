// What moves a level has, read from the level's own tiles rather than from a generic list. The
// controls card names only these, so a level without nets never tells a player to climb rigging, and
// a move the game does not have (the old `Spin jump` row) is named on no level at all.
//
// Pure and DOM-free: the card, the tests and the level table all read the same function.

import { isRigging, STEAM_TURTLE } from '../physics/tilemap.ts'
import { ACTIONS, DEFAULT_BINDINGS, keyName, type Bindings } from './bindings.ts'

/** A move a level can have. */
export type LevelMove = 'move' | 'jump' | 'climb' | 'run' | 'carry' | 'echo'

/** Every move a level can have, in the order the controls card lists them. */
export const LEVEL_MOVES: readonly LevelMove[] = ['move', 'jump', 'climb', 'run', 'carry', 'echo']

/** One controls-card row: the action and its key on the keyboard and on a pad. */
export interface MoveRow {
  readonly action: string
  readonly keys: string
  readonly pad: string
}

const ROWS: Readonly<Record<LevelMove, MoveRow>> = {
  move: { action: 'Move', keys: '← → / A D', pad: 'Left stick / D-pad' },
  jump: { action: 'Jump', keys: 'Space / K', pad: 'A' },
  climb: { action: 'Climb rigging', keys: '↑ ↓ / W S', pad: 'D-pad ↑ ↓ / stick' },
  run: { action: 'Run', keys: 'Shift / J', pad: 'LT' },
  // A carried shell only exists where the level places a Steam-Turtle: it is the one enemy that
  // becomes a shell (`toShell` in `src/game/enemies.ts`), so carry is the turtle's move alone.
  carry: { action: 'Run / carry', keys: 'Shift / J', pad: 'LT' },
  echo: { action: 'Echo', keys: 'C / I', pad: 'RT' },
}

/** The controls card's last row: the key that brings the card back, on every level. */
export const CONTROLS_ROW: MoveRow = { action: 'Controls', keys: 'H', pad: 'View / Back' }

/**
 * The moves a level's map gives it. Move, jump, run and echo are on every level; climbing needs a
 * rope net (`R` or a Hook-Gull on one, `Y`) and carrying needs a Steam-Turtle (`t`) to shell.
 */
export function movesOfLevel(rows: readonly string[]): readonly LevelMove[] {
  let climb = false
  let carry = false
  for (const row of rows) {
    for (const ch of row) {
      if (isRigging(ch)) climb = true
      if (ch === STEAM_TURTLE) carry = true
    }
  }
  return LEVEL_MOVES.filter((move) => (move === 'climb' ? climb : move === 'carry' ? carry : true))
}

/** True when one action's bindings are still the game's defaults, code for code. */
function actionIsDefault(bindings: Bindings, action: (typeof ACTIONS)[number]): boolean {
  const a = bindings[action]
  const b = DEFAULT_BINDINGS[action]
  return a.length === b.length && a.every((code, i) => code === b[i])
}

/** The actions whose keys a row shows. */
const ROW_ACTIONS: Readonly<Record<LevelMove, readonly (typeof ACTIONS)[number][]>> = {
  move: ['left', 'right'],
  jump: ['jump'],
  climb: ['up', 'down'],
  run: ['run'],
  carry: ['run'],
  echo: ['echo'],
}

const names = (codes: readonly string[]): string => [...new Set(codes.map(keyName))].join(' / ')

/**
 * A row's keyboard keys, from the bindings the player really has. A row whose own keys are still the
 * defaults keeps today's text exactly; only the row whose key was moved names the key really set,
 * once even when two codes share a name (ShiftLeft and ShiftRight are one SHIFT).
 */
export function moveRowKeys(move: LevelMove, bindings: Bindings): string {
  if (ROW_ACTIONS[move].every((action) => actionIsDefault(bindings, action))) return ROWS[move].keys
  switch (move) {
    case 'move':
      return `${names(bindings.left)} / ${names(bindings.right)}`
    case 'jump':
      return names(bindings.jump)
    case 'climb':
      return `${names(bindings.up)} / ${names(bindings.down)}`
    case 'run':
    case 'carry':
      return names(bindings.run)
    case 'echo':
      return names(bindings.echo)
  }
}

/** The controls row's keyboard key: today's H with the default binding, else the key really set. */
export function controlsRowKeys(bindings: Bindings): string {
  return actionIsDefault(bindings, 'controls') ? CONTROLS_ROW.keys : names(bindings.controls)
}

/**
 * The card rows for a set of moves, in order, ending with the controls key. Without `bindings` the
 * default labels are returned as they always were.
 */
export function moveRows(moves: readonly LevelMove[], bindings?: Bindings): readonly MoveRow[] {
  const rows: MoveRow[] = []
  for (const move of moves) {
    // A level with a shell names carry in the same row, so the plain Run row stands down.
    if (move === 'run' && moves.includes('carry')) continue
    rows.push(bindings === undefined ? ROWS[move] : { ...ROWS[move], keys: moveRowKeys(move, bindings) })
  }
  return [...rows, bindings === undefined ? CONTROLS_ROW : { ...CONTROLS_ROW, keys: controlsRowKeys(bindings) }]
}
