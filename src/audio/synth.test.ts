import { describe, expect, it } from 'vitest'
import { renderSound, type Voice } from './synth.ts'

const RATE = 8000
/** A steady tone of one second, so that any swell in it comes from the tremolo. */
const TONE: Voice = { at: 0, wave: 'sine', freq: 400, dur: 1, gain: 1, attack: 0.001, release: 0.001 }

/** The loudest sample within a hundredth of a second around `t`: four waves of the tone. */
function loudness(samples: Float32Array, t: number): number {
  let max = 0
  for (let i = Math.round((t - 0.005) * RATE); i < Math.round((t + 0.005) * RATE); i++) max = Math.max(max, Math.abs(samples[i]))
  return max
}

describe('the tremolo', () => {
  it('dips by its depth halfway through each swell and is back at full loudness after it', () => {
    const plain = renderSound([TONE], RATE)
    const swelling = renderSound([{ ...TONE, tremoloRate: 4, tremoloDepth: 0.5 }], RATE)
    const share = (t: number): number => loudness(swelling, t) / loudness(plain, t)
    // Four swells a second: the first dip at an eighth, the first return at a quarter.
    expect(share(0.125)).toBeCloseTo(0.5, 1)
    expect(share(0.25)).toBeCloseTo(1, 1)
    expect(share(0.375)).toBeCloseTo(0.5, 1)
  })

  it('leaves a voice that has none as it was, sample for sample', () => {
    expect(renderSound([{ ...TONE, tremoloRate: 0, tremoloDepth: 0.5 }], RATE)).toEqual(renderSound([TONE], RATE))
    expect(renderSound([{ ...TONE, tremoloRate: 4, tremoloDepth: 0 }], RATE)).toEqual(renderSound([TONE], RATE))
  })
})
