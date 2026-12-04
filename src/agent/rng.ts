/**
 * A small seeded PRNG for the trainer. The whole point of the agent work is that a run is
 * reproducible from a seed, so nothing on the training path may read `Math.random` or a clock.
 *
 * `mulberry32` is a 32-bit generator: tiny, fast, and good enough for Gaussian noise in evolution
 * strategies. `gaussian` is Box–Muller with a cached spare, so each call draws at most two uniforms.
 */
export interface Rng {
  /** A uniform value in [0, 1). */
  next(): number
  /** A standard normal sample. */
  gaussian(): number
  /** A uniform integer in [0, n). */
  int(n: number): number
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0
  const next = (): number => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  let spare: number | null = null
  const gaussian = (): number => {
    if (spare !== null) {
      const value = spare
      spare = null
      return value
    }
    // Rejection-sample inside the unit disc, so the log is never of 0 and the pair is uniform.
    let u = 0
    let v = 0
    let s = 0
    do {
      u = next() * 2 - 1
      v = next() * 2 - 1
      s = u * u + v * v
    } while (s === 0 || s >= 1)
    const m = Math.sqrt((-2 * Math.log(s)) / s)
    spare = v * m
    return u * m
  }

  return {
    next,
    gaussian,
    int: (n: number) => Math.floor(next() * n),
  }
}
