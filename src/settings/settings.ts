/**
 * The whole stored settings object: volumes, game speed, the assists, reduced motion and the key
 * bindings — one value under the settings key the build has carried since G1
 * (`echo-sky-run.settings.v1`), read and written in one place.
 *
 * Deliberately not in the save: a save migration never has to know about settings, and a settings
 * change never bumps the save schema. Volumes keep their own module because the slider maths and the
 * volume defaults are pure on their own; this module composes them into the one value.
 *
 * Pure and DOM-free — the storage is passed in, so the tolerant parse is a unit test.
 */
import { DEFAULT_VOLUMES, SETTINGS_KEY, snapVolume, type Volumes } from '../audio/settings.ts'
import { NO_ASSISTS, type Assists } from '../game/assists.ts'
import { DEFAULT_BINDINGS, sanitizeBindings, type Bindings } from '../ui/bindings.ts'

/** The game speeds the settings screen offers, slowest first. */
export type SpeedPercent = 70 | 80 | 90 | 100

/** The speeds, in the order the settings row steps through them. */
export const SPEEDS: readonly SpeedPercent[] = [70, 80, 90, 100]

/** Full speed: the build's behaviour before the setting existed. */
export const DEFAULT_SPEED: SpeedPercent = 100

export interface Settings {
  readonly volumes: Volumes
  readonly speed: SpeedPercent
  readonly assists: Assists
  readonly reducedMotion: boolean
  readonly bindings: Bindings
}

/** The safe defaults: today's game, with every assist off and no motion reduction. */
export function defaultSettings(): Settings {
  return {
    volumes: DEFAULT_VOLUMES,
    speed: DEFAULT_SPEED,
    assists: NO_ASSISTS,
    reducedMotion: false,
    bindings: DEFAULT_BINDINGS,
  }
}

function readVolumes(source: Record<string, unknown>): Volumes {
  return {
    music: typeof source.music === 'number' ? snapVolume(source.music) : DEFAULT_VOLUMES.music,
    effects: typeof source.effects === 'number' ? snapVolume(source.effects) : DEFAULT_VOLUMES.effects,
  }
}

function readSpeed(raw: unknown): SpeedPercent {
  return SPEEDS.includes(raw as SpeedPercent) ? (raw as SpeedPercent) : DEFAULT_SPEED
}

function readAssists(raw: unknown): Assists {
  if (typeof raw !== 'object' || raw === null) return NO_ASSISTS
  const source = raw as Record<string, unknown>
  return {
    invincible: source.invincible === true,
    longEcho: source.longEcho === true,
    recharge: source.recharge === true,
    skip: source.skip === true,
  }
}

/**
 * The stored settings, field by field, or the defaults. Every field falls back on its own, so a
 * partial or malformed payload degrades to a playable game rather than a broken one — the tolerant
 * shape the volume store already used, extended to the whole object.
 */
export function loadSettings(storage: Pick<Storage, 'getItem'> | null): Settings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY)
    if (raw == null) return defaultSettings()
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return defaultSettings()
    const source = parsed as Record<string, unknown>
    return {
      volumes: readVolumes(source),
      speed: readSpeed(source.speed),
      assists: readAssists(source.assists),
      reducedMotion: source.reducedMotion === true,
      bindings: sanitizeBindings(source.bindings),
    }
  } catch {
    return defaultSettings()
  }
}

/** Write the whole settings object. Storage being unavailable is not an error: the game still runs. */
export function saveSettings(storage: Pick<Storage, 'setItem'> | null, settings: Settings): void {
  try {
    storage?.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        music: settings.volumes.music,
        effects: settings.volumes.effects,
        speed: settings.speed,
        assists: settings.assists,
        reducedMotion: settings.reducedMotion,
        bindings: settings.bindings,
      }),
    )
  } catch {
    // Storage unavailable: the settings still apply for this session, they just are not remembered.
  }
}
