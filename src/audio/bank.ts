/**
 * The rendered sounds: every effect recipe and the music loop as sample buffers. Pure, so the render
 * worker builds it off the main thread and a test can build it in node.
 */
import { renderLooseSpringsMusic } from './crown-score.ts'
import { renderDepartureMusic } from './departure-score.ts'
import { RECIPE_IDS, RECIPES, type RecipeId } from './recipes.ts'
import {
  MUSIC_SAMPLE_RATE,
  renderBossMusic,
  renderEndingMusic,
  renderHeavyLiftingMusic,
  renderMusic,
  renderPrismMusic,
  renderThunderShiftMusic,
  renderWorld2Music,
  type MusicTrack,
} from './score.ts'
import { renderFerrierChaseMusic, renderFerrierMusic } from './ferrier-score.ts'
import { renderStormwrightMusic } from './stormwright-score.ts'
import { renderSound } from './synth.ts'
import { renderThirteenthMusic, THIRTEENTH_VARIANTS } from './thirteenth-score.ts'

export const EFFECT_SAMPLE_RATE = 32000

export interface EffectBank {
  readonly sampleRate: number
  readonly effects: Record<RecipeId, Float32Array>
}

export interface MusicBank {
  readonly sampleRate: number
  /** World 1's loop, played on every level but the Baron's arena. */
  readonly music: Float32Array
  /** The Clockwork Baron's own theme, played on 1-B. */
  readonly boss: Float32Array
  /** The ending theme, played on the ending screen after the Clockwork Baron's last hit. */
  readonly ending: Float32Array
}

/** A track outside the music bank: rendered and delivered on its own, only when a level asks for it. */
export type ExtraMusicTrack = Exclude<MusicTrack, 'world-1' | 'boss' | 'ending'>

/**
 * Every on-demand track and the function that renders it, at `MUSIC_SAMPLE_RATE`. The render worker and
 * the engine's main-thread fallback both read this table, so a further track is one entry here.
 */
export const EXTRA_TRACKS: Readonly<Record<ExtraMusicTrack, () => Float32Array>> = {
  'world-2': () => renderWorld2Music(),
  'heavy-lifting': () => renderHeavyLiftingMusic(),
  'last-departure': () => renderDepartureMusic(),
  'world-3': () => renderPrismMusic(),
  ferrier: () => renderFerrierMusic(),
  'ferrier-chase': () => renderFerrierChaseMusic(),
  'world-4': () => renderThunderShiftMusic(),
  stormwright: () => renderStormwrightMusic(),
  'world-5': () => renderLooseSpringsMusic(),
  'thirteenth-hour-a': () => renderThirteenthMusic(THIRTEENTH_VARIANTS.a),
  'thirteenth-hour-b': () => renderThirteenthMusic(THIRTEENTH_VARIANTS.b),
  'thirteenth-hour-c': () => renderThirteenthMusic(THIRTEENTH_VARIANTS.c),
}

export function isExtraTrack(track: MusicTrack): track is ExtraMusicTrack {
  return Object.hasOwn(EXTRA_TRACKS, track)
}

export function renderEffects(sampleRate = EFFECT_SAMPLE_RATE): EffectBank {
  const effects = {} as Record<RecipeId, Float32Array>
  for (const id of RECIPE_IDS) effects[id] = renderSound(RECIPES[id], sampleRate)
  return { sampleRate, effects }
}

export function renderMusicBank(sampleRate = MUSIC_SAMPLE_RATE): MusicBank {
  return {
    sampleRate,
    music: renderMusic(sampleRate),
    boss: renderBossMusic(sampleRate),
    ending: renderEndingMusic(sampleRate),
  }
}
