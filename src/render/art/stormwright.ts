// The Stormwright: World 4's boss sprite. One held pose for now — the storm-rig hull with its vane
// on top; the world 4 art task owns the boss's full animation set.

import type { Keys, Mask } from './mask.ts'

export const STORMWRIGHT_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  h: 'brassLight',
  d: 'brassDark',
  s: 'steel',
  S: 'steelLight',
  e: 'steelDeep',
  c: 'cream',
}

/** The hull: a brass storm-rig with a steel vane on its crown. 24×24, one held pose. */
export const STORMWRIGHT_HULL: Mask = [
  '........................',
  '..........oSSo..........',
  '..........oSSo..........',
  '........ooSSSSoo........',
  '.......oSShhhSSeo.......',
  '......oShhhhhhhhSso.....',
  '.....oShhbbbbbbhhSso....',
  '....oShhbbbbbbbbbhSso...',
  '....oSbbbbccccbbbbSso...',
  '....oSbbbcccccbbbbSso...',
  '....oSbbbbccccbbbbSso...',
  '....oSbbbbbbbbbbbbSso...',
  '....oSSbbbbbbbbbbSSso...',
  '.....oSShhbbbbhhSSo.....',
  '......oSSShhhhSSSo......',
  '.......oSSSSSSSSo.......',
  '........oSSSSSSo........',
  '.........oSSSSo.........',
  '..........oSSo..........',
  '..........oSSo..........',
  '..........oSSo..........',
  '..........oSSo..........',
  '..........oSSo..........',
  '..........oooo..........',
]
