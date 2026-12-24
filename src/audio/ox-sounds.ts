/**
 * What is heard of the Stormwright's fight, read off his view before and after one step. Pure. The haul of
 * round 3 is the sign that the wind turns under Pip, so nothing else of his is as loud, and his usual swing
 * keeps quiet while it sounds.
 */
import { OX_BLOW_F, OX_HALF_F, OX_HITS_TO_WIN, OX_LEVER_F, type OxView } from '../boss/ox.ts'
import type { SoundEvent } from './recipes.ts'

const landed = (view: OxView): number => view.roundsWon * OX_HITS_TO_WIN + view.hits

/** The sounds of one step in which nobody died. */
export function oxSounds(was: OxView, now: OxView, out: SoundEvent[]): void {
  if (landed(now) > landed(was)) out.push('ox-hit')
  if (now.clangs > was.clangs) out.push('ox-clang')
  if (now.defeated) return
  if (now.looking && !was.looking) out.push('ox-stare')
  if (now.pull === 0) out.push('ox-haul')
  // The clock's own swing: a creak as the lever leaves its place, a clunk as it arrives.
  const t = now.frames % OX_HALF_F
  const holds = !(now.pausing && now.roundsWon === 2) && !now.looking && now.pull < 0
  if (holds && t === OX_LEVER_F) out.push('ox-creak')
  if (holds && t === OX_BLOW_F) out.push('ox-clunk')
}
