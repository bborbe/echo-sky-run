// The glow seed: a well treasure of its own, never a Relic Coin. It is drawn in the mint light of the
// crystal caves — a teardrop seed with a sprout, white-hot core and cyan glass — so it stands apart
// from the gold diamond of a coin in shape, in colour and in greyscale. The same mask is the picture
// on the lock of the gate it opens, and on the board at the sign.

import type { Keys, Mask } from './mask.ts'

export const GLOW_SEED_KEYS: Keys = {
  o: 'outline',
  l: 'leaf',
  L: 'leafDark',
  c: 'glowCyan',
  C: 'echo',
  r: 'echoRim',
  w: 'white',
  d: 'echoDeep',
}

/** A sprouting glow seed, 16×16, centred on the treasure's cell. `outlined` closes its rim. */
export const GLOW_SEED: Mask = [
  '................',
  '.........oo.oo..',
  '........olLoLlo.',
  '........ollloLo.',
  '.........oLllo..',
  '.......ooolllo..',
  '.....ooCcccllo..',
  '....oCwwrCcco...',
  '...oCwwrCCccdo..',
  '..oCwwrrCCccddo.',
  '..oCwrrCCcccddo.',
  '..oCrrCCCcccddo.',
  '..oCCCCCccccddo.',
  '...oCcccccdddo..',
  '....oCccddddo...',
  '.....ooooooo....',
]
