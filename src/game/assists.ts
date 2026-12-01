/**
 * The assist settings, as one value the simulation and the echo rules read. Pure and DOM-free: the
 * settings store builds it, the shell passes it in, and nothing under `src/physics/` or `src/echo/`
 * ever reads storage.
 *
 * Every assist defaults off. A player who never opens the settings screen plays the build exactly as
 * it shipped, which is what the defaults test pins.
 */
export interface Assists {
  /** No damage from any hazard: the damage path is short-circuited. */
  readonly invincible: boolean
  /** The Echo lives 360 f instead of 240. */
  readonly longEcho: boolean
  /** The mid-air charge refills on Echo-platform ground too, not only on tiles. */
  readonly recharge: boolean
  /** The pause menu offers a row that skips the current level. */
  readonly skip: boolean
}

/** Every assist off — the safe default. */
export const NO_ASSISTS: Assists = { invincible: false, longEcho: false, recharge: false, skip: false }

/** The assist fields, in the order the settings screen lists them. */
export const ASSIST_KEYS: readonly (keyof Assists)[] = ['invincible', 'longEcho', 'recharge', 'skip']

/** True when any assist is on — the shell shows the assist badge from this. */
export function anyAssist(assists: Assists): boolean {
  return ASSIST_KEYS.some((key) => assists[key])
}
