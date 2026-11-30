import { describe, expect, it } from 'vitest'
import { DEFAULT_VOLUMES, SETTINGS_KEY } from '../audio/settings.ts'
import { DEFAULT_BINDINGS } from '../ui/bindings.ts'
import { defaultSettings, loadSettings, saveSettings, SPEEDS, type Settings } from './settings.ts'

/** A Storage stand-in backed by a map. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

const CHANGED: Settings = {
  volumes: { music: 0.2, effects: 1 },
  speed: 70,
  assists: { invincible: true, longEcho: true, recharge: true, skip: true },
  reducedMotion: true,
  bindings: { ...DEFAULT_BINDINGS, echo: ['KeyQ'] },
}

describe('the settings defaults', () => {
  it('are the safe ones: assists off, reduced motion off, full speed, today’s bindings', () => {
    const defaults = defaultSettings()
    expect(defaults.speed).toBe(100)
    expect(defaults.assists).toEqual({ invincible: false, longEcho: false, recharge: false, skip: false })
    expect(defaults.reducedMotion).toBe(false)
    expect(defaults.bindings).toEqual(DEFAULT_BINDINGS)
    expect(defaults.volumes).toEqual(DEFAULT_VOLUMES)
  })

  it('loads the defaults from empty or absent storage', () => {
    expect(loadSettings(memoryStorage())).toEqual(defaultSettings())
    expect(loadSettings(null)).toEqual(defaultSettings())
  })
})

describe('the settings round-trip', () => {
  it('saves a fully changed object and loads it back field by field', () => {
    const storage = memoryStorage()
    saveSettings(storage, CHANGED)
    expect(loadSettings(storage)).toEqual(CHANGED)
  })

  it('writes under the settings key, never the save key', () => {
    const storage = memoryStorage({ 'echo-sky-run.v1': '{"bestSeconds":42}' })
    saveSettings(storage, CHANGED)
    expect(storage.data.has(SETTINGS_KEY)).toBe(true)
    expect(storage.data.get('echo-sky-run.v1')).toBe('{"bestSeconds":42}')
  })
})

describe('the tolerant parse', () => {
  it('falls back per field for an empty object', () => {
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: '{}' }))).toEqual(defaultSettings())
  })

  it('falls back for a truncated string', () => {
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: '{"speed":' }))).toEqual(defaultSettings())
  })

  it('ignores an unknown extra field', () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ speed: 80, nonsense: 'x' }) })
    const loaded = loadSettings(storage)
    expect(loaded.speed).toBe(80)
    expect(loaded.assists).toEqual(defaultSettings().assists)
  })

  it('keeps the good fields when one is malformed', () => {
    const storage = memoryStorage({
      [SETTINGS_KEY]: JSON.stringify({
        music: 0.3,
        effects: 'loud',
        speed: 85,
        reducedMotion: true,
        assists: { invincible: true, longEcho: 'yes' },
      }),
    })
    const loaded = loadSettings(storage)
    expect(loaded.volumes).toEqual({ music: 0.3, effects: DEFAULT_VOLUMES.effects })
    expect(loaded.speed).toBe(100)
    expect(loaded.reducedMotion).toBe(true)
    expect(loaded.assists).toEqual({ invincible: true, longEcho: false, recharge: false, skip: false })
  })

  it('survives storage that throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    }
    expect(loadSettings(throwing)).toEqual(defaultSettings())
    expect(() => saveSettings(throwing, CHANGED)).not.toThrow()
  })
})

describe('the speed row', () => {
  it('offers exactly 70, 80, 90 and 100 percent', () => {
    expect(SPEEDS).toEqual([70, 80, 90, 100])
  })

  it('rejects a stored speed that is not one of them', () => {
    const storage = memoryStorage({ [SETTINGS_KEY]: JSON.stringify({ speed: 55 }) })
    expect(loadSettings(storage).speed).toBe(100)
  })
})
