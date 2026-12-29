import { describe, expect, it } from 'vitest'
import { findLevel, LEVEL_CATALOGUE, tileGroups, type LevelEntry } from './catalogue.ts'
import { MAP_NODE_IDS, completeLevel, layoutMap, mapNodes, levelHasSecretExit, RELIC_SLOTS, unlockSecretLevel } from './map.ts'
import { bonusWorldUnlocked, isLevelCleared, levelCompletion, recordFoundExit, secretExitFound, tileGroupsWithCompletion, worldCleared, worldCompletion } from './completion.ts'
import { freshSave, isSkipped, isUnlocked, loadSave, markSkipped, recordSecretExit, SAVE_KEY, SAVE_VERSION, storeSave, type Save } from '../save/save.ts'
import { RELIC_COIN } from '../physics/tilemap.ts'
import { relicsKey } from './revisions.ts'
import { BONUS_WORLD_SET } from './world-paths.ts'
import { canActivate } from '../ui/screens.ts'

/** Relic Coins a level's own rows place — counted straight off the tile strings, not via the map helper. */
function placedCoins(level: LevelEntry): number {
  return level.rows.join('').split(RELIC_COIN).length - 1
}

/** A save holding every Relic Coin the shipped levels place — the coin half of a 100 % save. */
function allCoins(levels: readonly LevelEntry[] = LEVEL_CATALOGUE): Record<string, number> {
  const relics: Record<string, number> = {}
  for (const level of levels) {
    const coins = placedCoins(level)
    if (coins > 0) relics[relicsKey(level.id)] = coins
  }
  return relics
}

/** A Storage stand-in backed by a map — the same shape `save.test.ts` uses. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

/** A save that has collected everything in `levels`: every placed coin, every secret exit. */
function completeSave(levels: readonly LevelEntry[] = LEVEL_CATALOGUE): Save {
  const secretExits: Record<string, number> = {}
  for (const level of levels) {
    if (levelHasSecretExit(level)) secretExits[level.id] = 1
  }
  return { ...freshSave(), relics: allCoins(levels), secretExits, unlockedLevels: levels.map((level) => level.id) }
}

/** A synthetic level in a set the catalogue does not carry — SC4's new world. It places two Relic Coins. */
const SYNTHETIC: LevelEntry = {
  id: '9-1',
  name: 'Synthetic Ridge',
  set: 'WORLD 9',
  role: 'intro',
  hero: { x: 0, y: 0 },
  rows: ['#c.c#', '#.S.#', '#####'],
}

/** A save where every id is cleared through the real completion handler. */
function clearAll(ids: readonly string[] = MAP_NODE_IDS): Save {
  let save = freshSave()
  for (const id of ids) save = completeLevel(save, id, 10)
  return save
}

describe('the world-completion predicate', () => {
  it('is false on a fresh save and true once every world-1 level is cleared through the handler', () => {
    expect(worldCleared(freshSave())).toBe(false)
    expect(worldCleared(clearAll())).toBe(true)
  })

  it('turns off when exactly one level is missing', () => {
    // The two-sided case: clearing 1-4 alone must not show the marker.
    expect(worldCleared(completeLevel(freshSave(), '1-4', 10))).toBe(false)
    // Every level but the Baron also falls short.
    const withoutBaron = MAP_NODE_IDS.filter((id) => id !== '1-B').reduce(
      (save, id) => completeLevel(save, id, 10),
      freshSave(),
    )
    expect(worldCleared(withoutBaron)).toBe(false)
  })

  it('treats a skipped level as cleared, with no best time recorded', () => {
    let save = freshSave()
    for (const id of MAP_NODE_IDS) {
      if (id === '1-3') continue
      save = completeLevel(save, id, 10)
    }
    expect(worldCleared(save)).toBe(false)
    expect(isLevelCleared(save, '1-3')).toBe(false)

    save = markSkipped(save, '1-3')
    expect(isSkipped(save, '1-3')).toBe(true)
    expect(worldCleared(save)).toBe(true)
  })

  it('keeps a level cleared on its old layout cleared after a rebuild', () => {
    // Every other level done, and 1-1 only on the layout it had before: the world stays complete.
    const others = clearAll(MAP_NODE_IDS.filter((id) => id !== '1-1'))
    expect(worldCleared(others)).toBe(false)
    const veteran = loadSave(
      memoryStorage({ [SAVE_KEY]: JSON.stringify({ ...others, bestSeconds: 7.4, bestTimes: { ...others.bestTimes, '1-1': 7.4 } }) }),
    )
    expect(isLevelCleared(veteran, '1-1')).toBe(true)
    expect(worldCleared(veteran)).toBe(true)
    const cleared = (save: Save) => worldCompletion(save).find((world) => world.set === 'WORLD 1')!.levels.found
    expect(cleared(veteran)).toBe(cleared(others) + 1)
    // Clearing the new layout too does not count the level twice.
    expect(cleared(completeLevel(veteran, '1-1', 25))).toBe(cleared(veteran))
  })

  it('reads a synthetic seventh world-1 level: the marker turns off until it is cleared, with no predicate edit', () => {
    const seven = [...MAP_NODE_IDS, '1-X']
    const save = clearAll()
    // Six cleared, but the set now has seven: the marker is off.
    expect(worldCleared(save, seven)).toBe(false)
    // Clearing the seventh through the same handler turns it on.
    expect(worldCleared(completeLevel(save, '1-X', 10), seven)).toBe(true)
  })

  it('reads the map node set by default, so the marker and the map agree', () => {
    expect(MAP_NODE_IDS).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
  })
})

describe('the map reads the Baron-defeated flag', () => {
  it('marks only the Baron node as defeated once the flag is set', () => {
    const nodes = mapNodes(() => true)
    const box = { x: 0, y: 0, w: 320, h: 200 }
    const before = layoutMap(nodes, {}, box)
    expect(before.nodes.find((node) => node.id === '1-B')?.meta).not.toBe('BARON DEFEATED')

    const after = layoutMap(nodes, { baronDefeated: true }, box)
    expect(after.nodes.find((node) => node.id === '1-B')?.meta).toBe('BARON DEFEATED')
    for (const node of after.nodes) {
      if (node.id !== '1-B') expect(node.meta, node.id).not.toBe('BARON DEFEATED')
    }
  })
})

describe('levelCompletion', () => {
  it('counts a level’s coins against the ones it places and reads its own secret exit', () => {
    const withCoins = LEVEL_CATALOGUE.find((level) => placedCoins(level) > 0)!
    const save = { ...freshSave(), relics: { [relicsKey(withCoins.id)]: placedCoins(withCoins) + 5 } }
    expect(levelCompletion(save, withCoins)).toEqual({
      relics: { found: placedCoins(withCoins), total: placedCoins(withCoins) },
      secretExit: null,
    })
    // A fractional stored count rounds down once, so the tile and the world total agree.
    const fractional: Save = { ...freshSave(), relics: { [relicsKey(withCoins.id)]: 1.9 } }
    expect(levelCompletion(fractional, withCoins).relics).toEqual({ found: 1, total: placedCoins(withCoins) })
    expect(worldCompletion(fractional).find((world) => world.set === withCoins.set)!.relics.found).toBe(1)

    const exit = LEVEL_CATALOGUE.find(levelHasSecretExit)!
    expect(levelCompletion(freshSave(), exit).secretExit).toBe(false)
    expect(levelCompletion(recordSecretExit(freshSave(), exit.id), exit).secretExit).toBe(true)
    const plain = LEVEL_CATALOGUE.find((level) => !levelHasSecretExit(level))!
    expect(levelCompletion(freshSave(), plain).secretExit).toBeNull()
  })
})

describe('worldCompletion', () => {
  it('reports one entry per catalogue set, with Relic Coins and secret exits totalled', () => {
    const worlds = worldCompletion(freshSave())
    // The bonus world is the reward for 100 %, never a world with a total: its set is left out.
    const sets = [...new Set(LEVEL_CATALOGUE.filter((level) => level.set !== BONUS_WORLD_SET).map((level) => level.set))]
    expect(worlds.map((world) => world.set)).toEqual(sets)
    expect(worlds.some((world) => world.set === BONUS_WORLD_SET)).toBe(false)

    for (const world of worlds) {
      const levels = LEVEL_CATALOGUE.filter((level) => level.set === world.set)
      expect(world.relics.total, world.set).toBe(levels.reduce((n, level) => n + placedCoins(level), 0))
      expect(world.relics.found, world.set).toBe(0)
      expect(world.secretExits.total, world.set).toBe(levels.filter(levelHasSecretExit).length)
      expect(world.secretExits.found, world.set).toBe(0)
      expect(world.levels.total, world.set).toBe(levels.length)
    }
  })

  it('counts each world’s Relic Coins from the coins its shipped level maps really place', () => {
    const worlds = worldCompletion(freshSave())
    const expected = new Map<string, number>()
    for (const level of LEVEL_CATALOGUE) {
      expected.set(level.set, (expected.get(level.set) ?? 0) + placedCoins(level))
    }
    for (const world of worlds) {
      expect(world.relics.total, world.set).toBe(expected.get(world.set))
    }
    const total = worlds.reduce((n, world) => n + world.relics.total, 0)
    expect(total).toBe(LEVEL_CATALOGUE.reduce((n, level) => n + placedCoins(level), 0))
    expect(total).toBeGreaterThan(0)
    expect(worlds.find((world) => world.set === 'WORLD 1')!.relics.total).toBe(0)
  })

  it('adds nothing for a level without coins, whatever the save claims', () => {
    const save: Save = { ...freshSave(), relics: { '1-1': RELIC_SLOTS, '1-3': RELIC_SLOTS } }
    const world1 = worldCompletion(save).find((world) => world.set === 'WORLD 1')!
    expect(world1.relics).toEqual({ found: 0, total: 0 })
  })

  it('counts a recorded secret exit as found', () => {
    const level = LEVEL_CATALOGUE.find(levelHasSecretExit)
    expect(level, 'the catalogue ships at least one level with a secret switch').toBeDefined()
    const worlds = worldCompletion(recordSecretExit(freshSave(), level!.id))
    expect(worlds.find((w) => w.set === level!.set)!.secretExits.found).toBe(1)
  })

  it('derives the denominator from the catalogue, so a new set adds a world and moves the total', () => {
    const before = worldCompletion(freshSave(), LEVEL_CATALOGUE)
    const after = worldCompletion(freshSave(), [...LEVEL_CATALOGUE, SYNTHETIC])

    // The world count moves N → N+1.
    expect(after.length).toBe(before.length + 1)
    // The coin denominator moves by the coins the new level's map places.
    const total = (worlds: ReturnType<typeof worldCompletion>) => worlds.reduce((n, w) => n + w.relics.total, 0)
    expect(total(after)).toBe(total(before) + placedCoins(SYNTHETIC))
    expect(after.find((world) => world.set === 'WORLD 9')?.relics.total).toBe(placedCoins(SYNTHETIC))
  })
})

describe('secretExitFound', () => {
  it('reads a recorded exit, and reads an unlocked secret level as the same event', () => {
    const level = LEVEL_CATALOGUE.find(levelHasSecretExit)!
    const secretLevel = LEVEL_CATALOGUE.find((l) => l.set === level.set && l.role === 'secret')!

    // Direct evidence: the record.
    expect(secretExitFound(recordSecretExit(freshSave(), level.id), level)).toBe(true)
    // Older-save evidence: the secret level is unlocked, so the switch was necessarily touched.
    expect(secretExitFound({ ...freshSave(), unlockedLevels: [secretLevel.id] }, level)).toBe(true)
    // Neither: not found.
    expect(secretExitFound(freshSave(), level)).toBe(false)
  })

  it('keeps 1-3’s exit and 1-4’s apart, although either opens 1-S', () => {
    const three = LEVEL_CATALOGUE.find((level) => level.id === '1-3')!
    const four = LEVEL_CATALOGUE.find((level) => level.id === '1-4')!
    expect(LEVEL_CATALOGUE.filter(levelHasSecretExit).map((level) => level.id)).toEqual(['1-3', '1-4'])
    const found = (save: Save): boolean[] => [secretExitFound(save, three), secretExitFound(save, four)]
    const count = (save: Save): unknown => worldCompletion(save).find((world) => world.set === 'WORLD 1')!.secretExits
    const touch = (save: Save, id: string): Save => unlockSecretLevel(recordFoundExit(save, id))
    const fresh: Save = { ...freshSave(), relics: allCoins() }
    expect([found(fresh), count(fresh)]).toEqual([[false, false], { found: 0, total: 2 }])
    for (const [id, one] of [['1-3', [true, false]], ['1-4', [false, true]]] as const) {
      const save = touch(fresh, id)
      expect(save.unlockedLevels).toContain('1-S')
      expect([found(save), count(save), bonusWorldUnlocked(save)]).toEqual([one, { found: 1, total: 2 }, false])
      expect(touch(save, id), 'a second touch changes nothing').toBe(save)
    }
    const both = touch(touch(fresh, '1-4'), '1-3')
    expect([found(both), count(both), bonusWorldUnlocked(both)]).toEqual([[true, true], { found: 2, total: 2 }, true])
    // A save from before the record: 1-S open, by 1-3's switch, the only one then. It keeps that find.
    const veteran: Save = { ...fresh, secretExits: undefined, unlockedLevels: ['1-1', '1-2', '1-3', '1-S'] }
    expect(found(veteran)).toEqual([true, false])
    expect(found(touch(veteran, '1-4'))).toEqual([true, true])
  })

  it('is never true for a level that holds no switch, whatever its unlock state', () => {
    const plain = LEVEL_CATALOGUE.find((level) => !levelHasSecretExit(level))!
    expect(secretExitFound({ ...freshSave(), unlockedLevels: LEVEL_CATALOGUE.map((l) => l.id) }, plain)).toBe(false)
  })

  it('does not read an untracked save as having found the exit', () => {
    // `isUnlocked` answers "may this be started", and an untracked save (no list at all) says yes to
    // everything. Routing the fallback through it would report a legacy payload as 100 % on load.
    const level = LEVEL_CATALOGUE.find(levelHasSecretExit)!
    const untracked: Save = { ...freshSave(), unlockedLevels: undefined }
    expect(secretExitFound(untracked, level)).toBe(false)
    expect(bonusWorldUnlocked({ ...completeSave(), secretExits: {}, unlockedLevels: undefined })).toBe(false)
  })
})

describe('bonusWorldUnlocked', () => {
  it('unlocks with every placed Relic Coin and every secret exit found', () => {
    expect(bonusWorldUnlocked(completeSave())).toBe(true)
  })

  it('stays locked when one Relic Coin is missing', () => {
    const save = completeSave()
    const withCoins = LEVEL_CATALOGUE.find((level) => placedCoins(level) > 0)!
    const short: Save = { ...save, relics: { ...save.relics, [relicsKey(withCoins.id)]: placedCoins(withCoins) - 1 } }
    const worlds = worldCompletion(short)
    const total = worlds.reduce((n, world) => n + world.relics.total, 0)
    const found = worlds.reduce((n, world) => n + world.relics.found, 0)
    expect([found, total]).toEqual([total - 1, total])
    expect(bonusWorldUnlocked(short)).toBe(false)
  })

  it('stays locked when one secret exit is missing', () => {
    const save = completeSave()
    const withExit = LEVEL_CATALOGUE.find(levelHasSecretExit)!
    const short: Save = {
      ...save,
      secretExits: Object.fromEntries(Object.entries(save.secretExits ?? {}).filter(([id]) => id !== withExit.id)),
    }
    expect(secretExitFound(short, withExit)).toBe(false)
    expect(bonusWorldUnlocked(short)).toBe(false)
  })

  it('stays locked when the secret exits are missing', () => {
    const save = completeSave()
    const withExit = LEVEL_CATALOGUE.find(levelHasSecretExit)!
    // Drop the record AND the secret level's unlock, so neither evidence path can fire.
    const short: Save = {
      ...save,
      secretExits: {},
      unlockedLevels: (save.unlockedLevels ?? []).filter((id) => id !== '1-S'),
    }
    expect(secretExitFound(short, withExit)).toBe(false)
    expect(bonusWorldUnlocked(short)).toBe(false)
  })

  it('refuses vacuous truth on an empty catalogue', () => {
    expect(bonusWorldUnlocked(completeSave(), [])).toBe(false)
  })
})

describe('the unlock persists', () => {
  it('survives a write/read cycle through the real save API', () => {
    const storage = memoryStorage()
    storeSave(storage, completeSave())
    expect(bonusWorldUnlocked(loadSave(storage))).toBe(true)
  })

  // SC4: an old save with 1-S already open shows the tile at once, and saving it again loses nothing.
  it('shows the 1-S tile for an old save where it is already open, and re-saving keeps every field', () => {
    // A v4 payload, written before the secret-exit record existed: 1-S open by the switch, with its
    // coins, times, skip and Baron flag as that build stored them. Its own version, not this build's.
    const v4 = JSON.stringify({
      version: 4,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2', '1-3', '1-S'],
      relics: { '1-1': 2, '1-3': 3 },
      bestTimes: { '1-1': 42.3, '1-3': 51.1 },
      skipped: ['1-2'],
      baronDefeated: true,
    })
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: v4 }))
    // The old save's own fields survive the load: nothing the v4 payload held is lost on the way in.
    expect(loaded.version).toBe(SAVE_VERSION)
    expect(loaded.bestSeconds).toBe(42.3)
    expect(loaded.unlockedLevels).toEqual(['1-1', '1-2', '1-3', '1-S'])
    expect(loaded.relics).toEqual({ '1-1': 2, '1-3': 3 })
    expect(loaded.bestTimes).toEqual({ '1-1': 42.3, '1-3': 51.1 })
    expect(loaded.skipped).toEqual(['1-2'])
    expect(loaded.baronDefeated).toBe(true)
    // 1-S already open: its tile shows at once, marked as a secret.
    const world1 = tileGroups((id) => isUnlocked(loaded, id)).find((group) => group.set === 'WORLD 1')
    expect(world1?.items.map((item) => item.level)).toContain('1-S')
    expect(world1?.items.find((item) => item.level === '1-S')?.secret).toBe(true)
    // Writing the loaded save back and reading it again keeps every field.
    const storage = memoryStorage()
    storeSave(storage, loaded)
    expect(loadSave(storage)).toEqual(loaded)
  })

  it('keeps the exit a v4 payload had found, and unlocks with 1-4’s, which that player cannot have found yet', () => {
    // A save written before the secret-exit record existed: coins and the 1-S unlock, no record.
    const relics: Record<string, number> = {}
    for (const level of LEVEL_CATALOGUE) relics[relicsKey(level.id)] = RELIC_SLOTS
    const v4 = JSON.stringify({
      version: 4,
      bestSeconds: 42.3,
      unlockedLevels: LEVEL_CATALOGUE.map((level) => level.id),
      relics,
      bestTimes: {},
      skipped: [],
      baronDefeated: true,
    })
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: v4 }))
    expect(loaded.version).toBe(SAVE_VERSION)
    expect(loaded.secretExits).toEqual({})
    // The older save keeps its Relic Coins, and they count against the coins the maps really place.
    expect(loaded.relics).toEqual(relics)
    const worlds = worldCompletion(loaded)
    expect(worlds.every((world) => world.relics.found === world.relics.total)).toBe(true)
    expect(worlds.reduce((n, world) => n + world.relics.found, 0)).toBeGreaterThan(0)
    // It met 100 % when 1-3 had the only switch. That find still counts; the new switch in 1-4 is still to come.
    expect(worlds.find((world) => world.set === 'WORLD 1')!.secretExits).toEqual({ found: 1, total: 2 })
    expect(bonusWorldUnlocked(loaded)).toBe(false)
    expect(bonusWorldUnlocked(recordFoundExit(loaded, '1-4'))).toBe(true)
  })
})

describe('the bonus world stays out of the 100 % that opens it', () => {
  it('unlocks on a complete save of Worlds 1 to 5 with no bonus level played, and stays unlocked after one is', () => {
    const complete = completeSave()
    expect(bonusWorldUnlocked(complete)).toBe(true)
    // The same save with bonus levels played: a clear recorded on B-1 and B-2, the levels unlocked.
    const played = completeLevel(completeLevel(complete, 'B-1', 60), 'B-2', 62)
    expect(isUnlocked(played, 'B-1')).toBe(true)
    expect(bonusWorldUnlocked(played)).toBe(true)
    // Every world's total is byte-identical before and after: the bonus set is in no total at all.
    expect(worldCompletion(played)).toEqual(worldCompletion(complete))
    expect(worldCompletion(played).some((world) => world.set === BONUS_WORLD_SET)).toBe(false)
  })

  it('never lets a coin or a secret exit inside a bonus level move the gate that opens it', () => {
    const bonusWithCoin: LevelEntry = {
      id: 'B-9',
      name: 'Synthetic Bell',
      set: BONUS_WORLD_SET,
      role: 'intro',
      hero: { x: 0, y: 0 },
      rows: ['#cX#', '#S.#', '####'],
    }
    const levels = [...LEVEL_CATALOGUE, bonusWithCoin]
    const save = { ...completeSave(), unlockedLevels: undefined }
    // The bonus level's coin and secret switch are not collected, and the gate is still open.
    expect(bonusWorldUnlocked(save, levels)).toBe(true)
    expect(worldCompletion(save, levels).some((world) => world.set === BONUS_WORLD_SET)).toBe(false)
    // One coin short in World 5 keeps it shut, bonus level or not.
    const short: Save = { ...save, relics: { ...save.relics, [relicsKey('5-4')]: placedCoins(findLevel('5-4')!) - 1 } }
    expect(bonusWorldUnlocked(short, levels)).toBe(false)
  })
})

describe('the level selection’s bonus group is gated on the unlock', () => {
  it('is absent before the unlock and appended last after it, with four tiles and no total', () => {
    const before = tileGroupsWithCompletion(freshSave(), () => true)
    expect(before.some((group) => group.set === BONUS_WORLD_SET)).toBe(false)
    expect(before.map((group) => group.set)).toEqual(['WORLD 1', 'WORLD 2', 'WORLD 3', 'WORLD 4', 'WORLD 5'])

    const after = tileGroupsWithCompletion(completeSave(), () => true)
    const last = after[after.length - 1]
    expect(last.set).toBe(BONUS_WORLD_SET)
    expect(last.look).toBe('thirteenth-hour')
    expect(last.completion).toBeUndefined()
    expect(last.items.map((item) => item.label)).toEqual(['B-1', 'B-2', 'B-3', 'B-4'])
    expect(last.items.map((item) => item.locked === true)).toEqual([false, false, false, false])
    expect(last.items.map((item) => item.unbuilt === true)).toEqual([false, false, false, false])
    // All four bonus levels are built and can start: none is refused by the one activation gate every input uses.
    expect(last.items.filter((item) => canActivate(item)).map((item) => item.label)).toEqual(['B-1', 'B-2', 'B-3', 'B-4'])
    // Worlds 1 to 5 are the same rows as before, only the scroll grew by one.
    expect(after.slice(0, 5).map((group) => group.set)).toEqual(before.map((group) => group.set))
  })
})
