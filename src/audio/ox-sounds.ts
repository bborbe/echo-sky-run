/**
 * What is heard of the Stormwright's fight, read off his view before and after one step. Pure. The haul of
 * round 3 is the sign that the wind turns under Pip, so nothing else of his is as loud, and his usual swing
 * keeps quiet while it sounds.
 */
import { OX_BLOW_F, OX_HALF_F, OX_HITS_TO_WIN, OX_LEVER_F, type OxView } from '../boss/ox.ts'
import { OX_ENDING, OX_ENDING_SKIP_F, OX_ENTRANCE } from '../boss/ox-show.ts'
import { OX_EVENTS, type SoundEvent } from './recipes.ts'

/** What the shell asks of the audio engine for the ox's transitions: play one event, or silence a set. */
export interface OxAudio {
  play(event: SoundEvent): void
  stopEvents(events: readonly SoundEvent[]): void
}

/**
 * A key skips his ending: his still-sounding effects (a yawn cut short) and queued ones are silenced
 * first, then the cue of the frame the skip lands on plays — the snore.
 */
export function skipOxEnding(audio: OxAudio, cue: SoundEvent | null | undefined): void {
  audio.stopEvents(OX_EVENTS)
  if (cue !== null && cue !== undefined) audio.play(cue)
}

/**
 * What restarting from the ox's own room silences: his own sounds, and the two fist sounds his fight
 * reuses (`fists-fist-up`, `fists-slam`). The Baron plays the same two, so a restart from any other
 * room leaves them alone.
 */
const OX_ROOM_EVENTS: readonly SoundEvent[] = [...OX_EVENTS, 'fists-fist-up', 'fists-slam']

/**
 * A run restarts (R, RETRY, a new level): his still-sounding effects (a haul, a slam) and queued ones
 * are silenced; nothing of his plays until the next event of the fresh room. Restarting from the ox's
 * own room also silences the two fist sounds his fight reuses, active and queued.
 */
export function restartOxRoom(audio: OxAudio, fromOxRoom = false): void {
  audio.stopEvents(fromOxRoom ? OX_ROOM_EVENTS : OX_EVENTS)
}

/**
 * The blow that killed Pip: the respawn keeps the impact one step in the view (its band or strip),
 * so the heavy blow still sounds once on the step he dies. Nothing else of his sounds on a death step.
 */
export function oxDeathSounds(was: OxView, now: OxView, out: SoundEvent[]): void {
  if (now.slam === 'blow' && was.slam !== 'blow') out.push('fists-slam')
  else if (now.strip === 'blow' && was.strip !== 'blow') out.push('fists-slam')
}

/** The pause before round 3, in its own frames, as `ox-draw.ts` draws it: he spits, and he takes hold. */
export const OX_SPIT_F = 44
export const OX_GRIP_F = 70

const landed = (view: OxView): number => view.roundsWon * OX_HITS_TO_WIN + view.hits

/** The sounds of one step in which nobody died. */
export function oxSounds(was: OxView, now: OxView, out: SoundEvent[]): void {
  if (landed(now) > landed(was)) out.push('ox-hit')
  if (now.clangs > was.clangs) out.push('ox-clang')
  if (now.defeated) return
  // Round 2: the belts pick up the other way; the blades warn, come out, and go in.
  if (now.beltsOut && !was.beltsOut) out.push('ox-belts')
  if (now.blade !== was.blade) {
    if (now.blade === 'warning') out.push('ox-blade-warn')
    else if (now.blade === 'out') out.push('ox-blade-out')
    else if (now.blade === 'in' && was.blade === 'out') out.push('ox-blade-in')
  }
  if (now.pausing && now.roundsWon === 2) {
    if (now.pause === OX_SPIT_F) out.push('ox-spit')
    if (now.pause === OX_GRIP_F) out.push('ox-grip')
  }
  if (now.wind !== was.wind) out.push(now.wind === 0 ? 'ox-fans-down' : 'ox-fans-up')
  if (now.looking && !was.looking) out.push('ox-stare')
  if (now.pull === 0) out.push('ox-haul')
  // The aimed fist slam: the fist winds up as the shadow band and the raised fist appear, and lands
  // with a heavy blow as the shock band shows — once per blow. Round 3's steam: the stare is its
  // wind-up, and the strip's bright blow is the same heavy blow.
  if (now.slam === 'windup' && was.slam !== 'windup') out.push('fists-fist-up')
  if (now.slam === 'blow' && was.slam !== 'blow') out.push('fists-slam')
  if (now.strip === 'blow' && was.strip !== 'blow') out.push('fists-slam')
  // The clock's own swing: a creak as the lever leaves its place, a clunk as it arrives.
  const t = now.frames % OX_HALF_F
  const holds = !(now.pausing && now.roundsWon === 2) && !now.looking && now.pull < 0
  if (holds && t === OX_LEVER_F) out.push('ox-creak')
  if (holds && t === OX_BLOW_F) out.push('ox-clunk')
}

/** When each sound of his entrance starts: he snores, one eye opens, he hauls, the fans pick up. */
const ENTRANCE_CUES: Readonly<Record<number, SoundEvent | undefined>> = {
  2: 'ox-snore',
  [OX_ENTRANCE.peek]: 'ox-wake',
  [OX_ENTRANCE.haul[0]]: 'ox-haul',
  [OX_ENTRANCE.wind[0]]: 'ox-fans-up',
}

/** The sound this frame of his entrance begins with, null on a frame without one. */
export function oxEntranceCue(entranceF: number): SoundEvent | null {
  return ENTRANCE_CUES[entranceF] ?? null
}

/** When each sound of his ending starts. A key takes the ending to `OX_ENDING_SKIP_F`, where he already sleeps. */
const ENDING_CUES: Readonly<Record<number, SoundEvent | undefined>> = {
  2: 'ox-rundown',
  [OX_ENDING.snap[0]]: 'ox-snap',
  [OX_ENDING.lampsOut[0]]: 'ox-lamps-out',
  [OX_ENDING.lampsOut[1] + 10]: 'ox-morning',
  [OX_ENDING.yawn[0]]: 'ox-yawn',
  [OX_ENDING_SKIP_F]: 'ox-snore',
}

/** The sound this frame of his ending begins with, null on a frame without one. */
export function oxEndingCue(endingF: number): SoundEvent | null {
  return ENDING_CUES[endingF] ?? null
}
