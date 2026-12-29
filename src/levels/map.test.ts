import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { canActivate } from '../ui/screens.ts'
import { bestTimeFor, bestTimesFor, freshSave, isUnlocked, loadSave, recordLevelBest, recordRelics, recordSectionBests, relicsFor, SAVE_KEY, SAVE_VERSION, storeSave } from '../save/save.ts'
import { timesKey } from './revisions.ts'
import {
  areaForLevel,
  BONUS_AREA,
  BONUS_NODE_IDS,
  BONUS_PATH,
  BONUS_WORLD_SET,
  builtPathLevels,
  completeLevel,
  continueLevel,
  formatMapTime,
  layoutMap,
  MAP_AREAS,
  MAP_LEVEL_COUNT,
  MAP_NODE_IDS,
  mapItems,
  mapLabel,
  mapNodeMeta,
  mapNodes,
  nextLevel,
  nextLevelId,
  openEarnedWorlds,
  openedBy,
  relicGlyphs,
  SECRET_LEVEL_ID,
  unlockSecretLevel,
  WORLD1_AREA,
  WORLD1_PATH,
  WORLD2_AREA,
  WORLD2_NODE_IDS,
  WORLD2_PATH,
  WORLD3_AREA,
  WORLD3_NODE_IDS,
  WORLD3_PATH,
  WORLD4_AREA,
  WORLD4_NODE_IDS,
  WORLD4_PATH,
  WORLD5_AREA,
  WORLD5_NODE_IDS,
  WORLD5_PATH,
} from './map.ts'

/** A Storage stand-in backed by a map — the browser's localStorage, without a browser. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

/** A save whose unlock list is exactly `ids`, so the map reads a real lock state. */
function saveWith(ids: readonly string[]) {
  return { ...freshSave(), unlockedLevels: ids }
}

describe('the overworld map', () => {
  it('walks World 1 in play order, with the secret branch off the end of the path', () => {
    expect(WORLD1_PATH).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B'])
    expect(SECRET_LEVEL_ID).toBe('1-S')
    expect(MAP_NODE_IDS).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
  })

  it('opens 1-1 and locks the rest, including the secret node, on a fresh save', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(['1-1']), id))
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['1-1', 'open'],
      ['1-2', 'locked'],
      ['1-3', 'locked'],
      ['1-4', 'locked'],
      ['1-B', 'locked'],
      ['1-S', 'locked'],
    ])
  })

  it('shows every unlocked level as playable, now that the secret level ships a module too', () => {
    // 1-3 and 1-S both ship a level module, so unlocking either makes it playable.
    const nodes = mapNodes((id) => isUnlocked(saveWith(['1-1', '1-2', '1-3', '1-S']), id))
    expect(nodes.find((n) => n.id === '1-2')?.state).toBe('open')
    expect(nodes.find((n) => n.id === '1-3')?.state).toBe('open')
    expect(nodes.find((n) => n.id === '1-4')?.state).toBe('locked')
    expect(nodes.find((n) => n.id === '1-S')?.state).toBe('open')
  })

  it('never opens a node whose level module does not exist', () => {
    // Every shipped node has a module now, so drive the unbuilt state through the predicate: a save
    // that lists every node still leaves an unbuilt one unstartable.
    const nodes = mapNodes((id) => isUnlocked(saveWith(MAP_NODE_IDS), id), () => false)
    expect(nodes.find((n) => n.id === '1-1')?.state).toBe('unbuilt')
    expect(nodes.find((n) => n.id === '1-S')?.state).toBe('unbuilt')
    expect(canActivate(mapItems(nodes).find((item) => item.level === '1-S'))).toBe(false)
  })

  it('refuses activation of a locked node, and allows an open one', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(['1-1', '1-2', '1-3', '1-S']), id))
    const items = mapItems(nodes)
    const byId = (id: string) => items.find((item) => item.level === id)
    expect(canActivate(byId('1-1'))).toBe(true)
    expect(canActivate(byId('1-2'))).toBe(true) // built and unlocked
    expect(canActivate(byId('1-3'))).toBe(true) // built and unlocked
    expect(canActivate(byId('1-4'))).toBe(false) // locked
    expect(canActivate(byId('1-S'))).toBe(true) // built and unlocked by the secret switch
  })

  it('labels a locked node and an unbuilt node differently', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(['1-1', '1-2', '1-3', '1-S']), id))
    const byId = (id: string) => nodes.find((n) => n.id === id)!
    expect(mapLabel(byId('1-1'))).toBe('')
    expect(mapLabel(byId('1-2'))).toBe('')
    expect(mapLabel(byId('1-3'))).toBe('')
    expect(mapLabel(byId('1-4'))).toBe('LOCKED')
    expect(mapLabel(byId('1-S'))).toBe('')
    // No shipped node is unbuilt now, so the placeholder label is driven through the predicate.
    expect(mapLabel(mapNodes(() => true, () => false).find((n) => n.id === '1-S')!)).toBe('NOT BUILT YET')
  })

  it('knows which path levels are actually built', () => {
    // 1-1 to 1-4 all ship a level module now.
    expect(builtPathLevels()).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B'])
    expect(MAP_LEVEL_COUNT).toBeGreaterThanOrEqual(1)
  })

  it('reads Relic Coins and best times off the save for a node', () => {
    const save = { ...saveWith(['1-1']), relics: { '1-1': 2 }, bestTimes: { [timesKey('1-1')]: 42.3 } }
    expect(relicsFor(save, '1-1')).toBe(2)
    expect(bestTimeFor(save, '1-1')).toBe(42.3)
    expect(relicsFor(save, '1-2')).toBe(0)
    expect(bestTimeFor(save, '1-2')).toBeNull()
  })
})

describe('the map node labels', () => {
  it('walks to the next node and stops at the end of the path', () => {
    expect(nextLevelId('1-1')).toBe('1-2')
    expect(nextLevelId('1-3')).toBe('1-4')
    expect(nextLevelId('1-4')).toBe('1-B')
    expect(nextLevelId('1-B')).toBeNull()
    expect(nextLevelId('9-9')).toBeNull()
    // The secret level is a branch, not a step: nothing walks onto it and it walks nowhere.
    expect(nextLevelId('1-S')).toBeNull()
  })

  it('draws Relic Coins as three slots, filled from the left', () => {
    expect(relicGlyphs(0)).toBe('◇◇◇')
    expect(relicGlyphs(1)).toBe('◆◇◇')
    expect(relicGlyphs(2)).toBe('◆◆◇')
    expect(relicGlyphs(3)).toBe('◆◆◆')
    // A count outside the slots is clamped rather than drawing a fourth or a negative slot.
    expect(relicGlyphs(9)).toBe('◆◆◆')
    expect(relicGlyphs(-1)).toBe('◇◇◇')
  })

  it('formats a map time the way the mockup shows it', () => {
    expect(formatMapTime(42.3)).toBe('42.3 s')
    expect(formatMapTime(31)).toBe('31.0 s')
    expect(formatMapTime(62.3)).toBe('1:02.3 s')
  })
})

/**
 * The results screen's CONTINUE row: which level it starts, and the save's own unlock rule applied to
 * it. The successor comes from the built catalogue, not from the map's node list — 1-4 is on the path
 * with no module yet, and offering it would start a level that cannot load.
 */
describe('the level CONTINUE offers after a clear', () => {
  const unlockedIn = (ids: readonly string[]) => {
    const save = saveWith(ids)
    return (id: string) => isUnlocked(save, id)
  }

  it('walks to the next built level and stops where the catalogue does', () => {
    expect(nextLevel('1-1')).toBe('1-2')
    expect(nextLevel('1-2')).toBe('1-3')
    expect(nextLevel('1-3')).toBe('1-4')
    expect(nextLevel('1-4')).toBe('1-B')
    expect(nextLevel('1-B')).toBeUndefined()
    // The secret level is a branch off 1-3, not the step after it.
    expect(nextLevel('1-S')).toBeUndefined()
    expect(nextLevel('9-9')).toBeUndefined()
  })

  it('continues into the immediate successor only, never a level further along', () => {
    expect(continueLevel('1-1', unlockedIn(['1-1', '1-2', '1-3']))).toBe('1-2')
    // 1-3 open while 1-2 is locked: the row offers nothing rather than skipping ahead to 1-3.
    expect(continueLevel('1-1', unlockedIn(['1-1', '1-3']))).toBeUndefined()
  })

  it('refuses a successor the save has not unlocked', () => {
    expect(continueLevel('1-1', unlockedIn(['1-1']))).toBeUndefined()
    expect(continueLevel('1-2', unlockedIn(['1-1', '1-2']))).toBeUndefined()
  })

  it('offers nothing after the last catalogue level, whatever the save holds', () => {
    expect(continueLevel('1-4', () => true)).toBe('1-B')
    expect(continueLevel('5-B', () => true)).toBeUndefined()
  })

  it('leads from a world boss into the first level of the next world', () => {
    expect(continueLevel('1-B', unlockedIn(['1-B', '2-1']))).toBe('2-1')
    expect(continueLevel('2-B', unlockedIn(['2-B', '3-1']))).toBe('3-1')
    expect(continueLevel('3-B', unlockedIn(['3-B', '4-1']))).toBe('4-1')
    expect(continueLevel('4-B', unlockedIn(['4-B', '5-1']))).toBe('5-1')
  })

  it('offers no CONTINUE from a world boss whose next world is not open in the save', () => {
    expect(continueLevel('1-B', unlockedIn(['1-B']))).toBeUndefined()
    expect(continueLevel('2-B', unlockedIn(['2-B']))).toBeUndefined()
    expect(continueLevel('3-B', unlockedIn(['3-B']))).toBeUndefined()
    expect(continueLevel('4-B', unlockedIn(['4-B']))).toBeUndefined()
    // The Clockmaker ends the game: nothing follows him, however much the save holds.
    expect(continueLevel('5-B', () => true)).toBeUndefined()
  })

  it('is never blocked on an untracked save: every level is open there', () => {
    const untracked = { ...freshSave(), unlockedLevels: undefined }
    expect(continueLevel('1-1', (id) => isUnlocked(untracked, id))).toBe('1-2')
  })

  it('agrees with the completion path: clearing a level unlocks exactly the node it continues into', () => {
    const cleared = completeLevel(saveWith(['1-1']), '1-1', 12.5)
    expect(isUnlocked(cleared, '1-2')).toBe(true)
    expect(continueLevel('1-1', (id) => isUnlocked(cleared, id))).toBe('1-2')
  })
})

describe('the map against two seeded saves', () => {
  // The pinned fixture: state A has two coins and a 42.3 s best, state B one coin and 31.0 s. A
  // renderer that ignores the save draws the same line for both, so these two cannot both pass.
  const STATE_A = { ...freshSave(), unlockedLevels: ['1-1'], relics: { '1-1': 2 }, bestTimes: { '1-1': 42.3 } }
  const STATE_B = { ...freshSave(), unlockedLevels: ['1-1'], relics: { '1-1': 1 }, bestTimes: { '1-1': 31.0 } }

  const layoutFor = (save: typeof STATE_A) =>
    layoutMap(mapNodes((id) => isUnlocked(save, id)), { relics: save.relics, bestTimes: save.bestTimes }, {
      x: 0,
      y: 0,
      w: 224,
      h: 160,
    })

  it('labels the node from state A with its best time — and no coin marks, since 1-1 places no coins', () => {
    const node = layoutFor(STATE_A).nodes.find((n) => n.id === '1-1')
    expect(node?.meta).toBe('42.3 s')
  })

  it('labels the node from state B differently, so a save-blind renderer fails', () => {
    const node = layoutFor(STATE_B).nodes.find((n) => n.id === '1-1')
    expect(node?.meta).toBe('31.0 s')
  })

  it('joins the linear path and hangs the secret branch off 1-3, never off 1-4', () => {
    const layout = layoutFor(STATE_A)
    expect(layout.nodes.map((n) => n.id)).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
    // An explicit list, not a length: a 1-S drawn as the continuation of 1-4 would still be one
    // connector per node, and only this list catches it.
    expect(layout.connectors.map((c) => `${c.from}>${c.to}`)).toEqual([
      '1-1>1-2',
      '1-2>1-3',
      '1-3>1-4',
      '1-4>1-B',
      '1-3>1-S',
    ])
  })

  it('draws a locked node and an open node with their own reasons, not a time', () => {
    const save = { ...STATE_A, unlockedLevels: ['1-1', '1-2', '1-3', '1-S'] }
    const layout = layoutFor(save)
    expect(layout.nodes.find((n) => n.id === '1-3')?.meta).toBe('--')
    // 1-S ships a module now, so it reads as an open level with no time rather than a placeholder.
    expect(layout.nodes.find((n) => n.id === '1-S')?.meta).toBe('--')
    expect(layout.nodes.find((n) => n.id === '1-4')?.meta).toBe('LOCKED')
  })

  it('shows a level with no recorded time as coins and a dash where it places coins, and a bare dash where it places none', () => {
    // The default `placed` is the three slots (a caller that does not know the level's map).
    expect(mapNodeMeta({ id: '1-1', state: 'open' }, 0, null)).toBe('◇◇◇ · --')
    // A level without coins shows its time slot alone.
    expect(mapNodeMeta({ id: '1-1', state: 'open' }, 0, null, false, null, 0)).toBe('--')
    expect(mapNodeMeta({ id: '1-1', state: 'open' }, 0, 42.3, false, null, 0)).toBe('42.3 s')
    // A level with coins shows its slots, clamped to the coins it places.
    expect(mapNodeMeta({ id: '2-1', state: 'open' }, 2, null, false, null, 3)).toBe('◆◆◇ · --')
    expect(mapNodeMeta({ id: '2-1', state: 'open' }, 9, 42.3, false, null, 3)).toBe('◆◆◆ · 42.3 s')
  })

  it('draws the coin slots only under a level that places coins, as the tiles do', () => {
    // A save claiming coins on a level that places none (1-1 has no Relic Coins in its map) shows no
    // slots; a level that places them (2-1) does. No empty slots a 100 % player could read as missing.
    const world1 = layoutMap(mapNodes(() => true), { relics: { '1-1': 2 }, bestTimes: { '1-1': 42.3 } }, { x: 0, y: 0, w: 224, h: 160 })
    expect(world1.nodes.find((n) => n.id === '1-1')?.meta).toBe('42.3 s')
    expect(world1.nodes.every((n) => !/[◇◆]/.test(n.meta))).toBe(true)
    const world2 = layoutMap(mapNodes(() => true, () => true, WORLD2_AREA), { relics: { '2-1': 2 } }, { x: 0, y: 0, w: 240, h: 160 }, WORLD2_AREA)
    expect(world2.nodes.find((n) => n.id === '2-1')?.meta).toBe('◆◆◇ · --')
    // 2-B is the world 2 boss and places no coins: no slots under it either.
    expect(world2.nodes.find((n) => n.id === '2-B')?.meta).toBe('--')
    // The bonus levels place no Relic Coins (the circular-gate trap): no coin slots under B-1 or B-2.
    const bonus = layoutMap(mapNodes(() => true, undefined, BONUS_AREA), { relics: { 'B-1': 3 } }, { x: 0, y: 0, w: 224, h: 145 }, BONUS_AREA)
    expect(bonus.nodes.find((n) => n.id === 'B-1')?.meta).toBe('--')
    expect(bonus.nodes.find((n) => n.id === 'B-2')?.meta).toBe('--')
  })

  it('marks a secret exit as found, hidden, or absent', () => {
    // Found: the open door after the time.
    expect(mapNodeMeta({ id: '1-3', state: 'open' }, 2, 42.3, false, true)).toBe('◆◆◇ · 42.3 s ◫')
    // Not yet found: the shut door, so the map still tells the player one is there.
    expect(mapNodeMeta({ id: '1-3', state: 'open' }, 2, 42.3, false, false)).toBe('◆◆◇ · 42.3 s ▯')
    // No secret exit on the level: the line is byte-identical to the pre-marker shape.
    expect(mapNodeMeta({ id: '1-1', state: 'open' }, 2, 42.3, false, null)).toBe('◆◆◇ · 42.3 s')
    expect(mapNodeMeta({ id: '1-1', state: 'open' }, 2, 42.3)).toBe('◆◆◇ · 42.3 s')
    // A level without coins keeps the door after its time, with no slots.
    expect(mapNodeMeta({ id: '1-3', state: 'open' }, 0, 42.3, false, true, 0)).toBe('42.3 s ◫')
  })

  it('draws the marker only on the node whose level carries a secret exit', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(['1-1', '1-2', '1-3', '1-S']), id))
    const layout = layoutMap(nodes, { relics: {}, bestTimes: {} }, { x: 0, y: 0, w: 224, h: 160 }, undefined, (id) =>
      id === '1-3' ? false : null,
    )
    expect(layout.nodes.find((n) => n.id === '1-3')?.meta).toBe('-- ▯')
    expect(layout.nodes.find((n) => n.id === '1-1')?.meta).toBe('--')
  })
})

describe('a level cleared from a link is open on the map without a reload', () => {
  it('opens 2-1 itself when it is cleared from a link that started it locked', () => {
    // Fresh save: only 1-1 is open, yet ?level=2-1 starts the level directly.
    const before = freshSave()
    expect(isUnlocked(before, '2-1')).toBe(false)

    const after = completeLevel(before, '2-1', 12.5)
    expect(bestTimeFor(after, '2-1')).toBe(12.5)
    expect(isUnlocked(after, '2-1')).toBe(true)
    expect(isUnlocked(after, '2-2')).toBe(true)
  })

  it('leaves a level outside every world path to its own unlock, so 1-S is still the secret switch’s', () => {
    const after = completeLevel(freshSave(), '1-S', 12.5)
    expect(isUnlocked(after, '1-S')).toBe(false)
  })
})

describe('clearing a level unlocks the next one through the completion path', () => {
  it('writes the unlock, the best time and the coins to the real key, and a reload reads them back', () => {
    const storage = memoryStorage()
    // The pre-run save: 1-1 open, two Relic Coins already collected on it, nothing else unlocked.
    const seeded = { ...freshSave(), unlockedLevels: ['1-1'], relics: { '1-1': 2 } }
    storeSave(storage, seeded)

    // The completion path the game itself calls when the flag is reached.
    storeSave(storage, completeLevel(seeded, '1-1', 42.3))

    // A fresh storage instance reading the real key — what a reload does.
    const raw = JSON.parse(storage.data.get(SAVE_KEY) ?? '{}')
    expect(raw.unlockedLevels).toContain('1-1')
    expect(raw.unlockedLevels).toContain('1-2')
    expect(raw.relics).toEqual({ '1-1': 2 })
    expect(raw.bestTimes[timesKey('1-1')]).toBe(42.3)

    const reloaded = loadSave(memoryStorage(Object.fromEntries(storage.data)))
    expect(reloaded.unlockedLevels).toContain('1-2')
    expect(relicsFor(reloaded, '1-1')).toBe(2)
    expect(bestTimeFor(reloaded, '1-1')).toBe(42.3)
  })

  it('draws no time on a rebuilt level until its new layout is cleared', () => {
    const old = { ...saveWith(['1-1', '1-2']), bestSeconds: 7.4, bestTimes: { '1-1': 7.4 } }
    const meta = (save: typeof old) =>
      layoutMap(mapNodes((id) => isUnlocked(save, id)), { bestTimes: bestTimesFor(save, MAP_NODE_IDS) }, { x: 0, y: 0, w: 224, h: 160 })
        .nodes.find((n) => n.id === '1-1')?.meta
    expect(meta(old)).toBe('--')
    expect(meta({ ...old, ...completeLevel(old, '1-1', 25) } as typeof old)).toBe('25.0 s')
  })

  it('refuses a locked node, while an open one is activatable', () => {
    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })
    let writes = 0
    const spy = {
      getItem: (k: string) => storage.getItem(k),
      setItem: (k: string, v: string) => {
        writes += 1
        storage.setItem(k, v)
      },
    }
    const save = loadSave(spy)
    const items = mapItems(mapNodes((id) => isUnlocked(save, id)))
    const open = items.find((item) => item.level === '1-1')
    const locked = items.find((item) => item.level === '1-3')

    // Positive control: a write through this spy is visible, so a zero below means something.
    storeSave(spy, recordLevelBest(save, '1-1', 10))
    expect(writes).toBe(1)

    // The refusal is the decision the shell's confirm gates on before it can write anything.
    expect(canActivate(open)).toBe(true)
    expect(canActivate(locked)).toBe(false)
    // The store is byte-identical after the refused row is read — nothing was written for it.
    const before = spy.getItem(SAVE_KEY)
    if (locked !== undefined && canActivate(locked)) storeSave(spy, freshSave())
    expect(writes).toBe(1)
    expect(spy.getItem(SAVE_KEY)).toBe(before)
  })
})

describe('a finished run records its Relic Coins on the completion path', () => {
  // A flat fixture with two Relic Coins between spawn and goal.
  const TWO_COINS = [
    '................',
    '................',
    '................',
    '................',
    '.S..c.c....F....',
    '################',
  ]
  // The same fixture with a single coin, for the replay that collects fewer.
  const ONE_COIN = [
    '................',
    '................',
    '................',
    '................',
    '.S..c......F....',
    '################',
  ]

  /** Walk the fixture to the flag through the real step; returns the sim the run finished on. */
  function walkToFlag(rows: readonly string[]) {
    const sim = createSim(parseLevel(rows))
    let frames = 0
    while (!sim.goalReached && frames < 600) {
      stepSim(sim, WALK_RIGHT)
      frames += 1
    }
    return { sim, frames }
  }

  /** The shell's completion write, the same chain `main.ts` runs at the flag. */
  function completeRun(save: ReturnType<typeof freshSave>, id: string, sim: SimState): ReturnType<typeof freshSave> {
    return completeLevel(
      recordRelics(recordSectionBests(save, id, []), id, sim.relicCoins.collected),
      id,
      sim.frames / 60,
    )
  }

  it('writes the run’s two coins to the real key, and a reload reads them back', () => {
    const { sim, frames } = walkToFlag(TWO_COINS)
    expect(sim.goalReached).toBe(true)
    expect(frames).toBeLessThan(600)
    expect(sim.relicCoins.collected).toBe(2)

    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })
    const save = loadSave(storage)
    const next = completeRun(save, '1-1', sim)
    expect(next).not.toBe(save)
    storeSave(storage, next)

    // The real key holds it — not an in-memory save object.
    const raw = JSON.parse(storage.data.get(SAVE_KEY) ?? '{}')
    expect(raw.relics['1-1']).toBe(2)

    // A fresh storage over the same data is what a reload reads.
    const reloaded = loadSave(memoryStorage(Object.fromEntries(storage.data)))
    expect(relicsFor(reloaded, '1-1')).toBe(2)
  })

  it('a replay that collects fewer never lowers the stored count', () => {
    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })

    const first = walkToFlag(TWO_COINS)
    expect(first.sim.relicCoins.collected).toBe(2)
    storeSave(storage, completeRun(loadSave(storage), '1-1', first.sim))
    expect(relicsFor(loadSave(memoryStorage(Object.fromEntries(storage.data))), '1-1')).toBe(2)

    const replay = walkToFlag(ONE_COIN)
    expect(replay.sim.relicCoins.collected).toBe(1)
    storeSave(storage, completeRun(loadSave(storage), '1-1', replay.sim))

    expect(relicsFor(loadSave(memoryStorage(Object.fromEntries(storage.data))), '1-1')).toBe(2)
  })
})

describe('the secret level is a branch, not a step of the path', () => {
  it('never unlocks 1-S through the linear completion path', () => {
    // The end of the path has no next node. Clearing 1-B opens World 2, and never 1-S.
    expect(nextLevelId('1-B')).toBeNull()
    const cleared = completeLevel(freshSave(), '1-B', 42.3)
    expect(cleared.unlockedLevels).not.toContain('1-S')
    // Clearing 1-4 walks to the arena, and still unlocks nothing on the secret branch.
    const after14 = completeLevel(freshSave(), '1-4', 42.3)
    expect(after14.unlockedLevels).toContain('1-B')
    expect(after14.unlockedLevels).not.toContain('1-S')

    // The only linear producer near the branch is clearing 1-3, and it unlocks 1-4 alone.
    const after13 = completeLevel(freshSave(), '1-3', 12)
    expect(after13.unlockedLevels).toContain('1-4')
    expect(after13.unlockedLevels).not.toContain('1-S')
  })
})

describe('the Clockmaker’s clear refuses a time his fight cannot have', () => {
  it('refuses a 5-B time under 20 seconds inside the clear, and records a real win', () => {
    const before = freshSave()
    // A debug start beside his flag takes about a second: the clear is refused, so nothing is written
    // that the save's own read would have to drop again.
    expect(completeLevel(before, '5-B', 1.5)).toBe(before)
    expect(bestTimeFor(completeLevel(before, '5-B', 1.5), '5-B')).toBeNull()
    // A win takes about 40 seconds and is recorded.
    const won = completeLevel(before, '5-B', 40)
    expect(bestTimeFor(won, '5-B')).toBe(40)
  })
})

describe('the Clockwork Baron opens World 2, the Ferrier World 3 and the Prism Keeper World 4', () => {
  it('unlocks 2-1 on the save that beats him, and nothing after it', () => {
    const cleared = completeLevel(saveWith(['1-1', '1-B']), '1-B', 42.3)
    expect(cleared.unlockedLevels).toEqual(['1-1', '1-B', '2-1'])
    // The step before him does not: World 2 stays shut until he falls, and World 3 and 4 also after that.
    const after14 = completeLevel(saveWith(['1-4']), '1-4', 42.3)
    expect(isUnlocked(after14, '2-1')).toBe(false)
    expect(isUnlocked(after14, '3-1')).toBe(false)
    expect(isUnlocked(after14, '4-1')).toBe(false)
  })

  it('unlocks 3-1 on the save that beats the Ferrier, and CONTINUE leads into World 3', () => {
    expect(isUnlocked(completeLevel(saveWith(['2-4']), '2-4', 42.3), '3-1')).toBe(false)
    const cleared = completeLevel(saveWith(['2-B']), '2-B', 42.3)
    expect(cleared.unlockedLevels).toEqual(['2-B', '3-1'])
    expect(continueLevel('2-B', (id) => isUnlocked(cleared, id))).toBe('3-1')
  })

  it('unlocks 4-1 on the save that beats the Prism Keeper, and CONTINUE leads into World 4', () => {
    expect(isUnlocked(completeLevel(saveWith(['3-4']), '3-4', 42.3), '4-1')).toBe(false)
    const cleared = completeLevel(saveWith(['3-B']), '3-B', 42.3)
    expect(cleared.unlockedLevels).toEqual(['3-B', '4-1'])
    expect(continueLevel('3-B', (id) => isUnlocked(cleared, id))).toBe('4-1')
  })

  it('leads from the Baron into World 2: CONTINUE starts 2-1', () => {
    const cleared = completeLevel(saveWith(['1-B']), '1-B', 42.3)
    expect(cleared.unlockedLevels).toEqual(['1-B', '2-1'])
    expect(continueLevel('1-B', (id) => isUnlocked(cleared, id))).toBe('2-1')
  })

  it('opens World 2, not World 3 or World 4, on an older save in which he is beaten or skipped', () => {
    const old = saveWith(['1-1', '1-2', '1-3', '1-4', '1-B'])
    expect(openEarnedWorlds(old)).toBe(old)
    for (const past of [{ ...old, baronDefeated: true }, recordLevelBest(old, '1-B', 42.3), { ...old, skipped: ['1-B'] }]) {
      const open = openEarnedWorlds(past)
      expect(isUnlocked(open, '2-1')).toBe(true)
      expect(isUnlocked(open, '2-2')).toBe(false)
      expect(isUnlocked(open, '3-1')).toBe(false)
      expect(isUnlocked(open, '3-2')).toBe(false)
      expect(isUnlocked(open, '4-1')).toBe(false)
      expect(isUnlocked(open, '4-2')).toBe(false)
      expect(openEarnedWorlds(open)).toBe(open)
    }
  })

  it('keeps 4-1 on a save that got it from the Baron, and opens 4-1 behind the Prism Keeper', () => {
    const old = saveWith(['1-1', '1-2', '1-3', '1-4', '1-B', '2-1', '3-1', '4-1'])
    expect(openEarnedWorlds(old)).toBe(old)
    const keeper = completeLevel(saveWith(['3-1', '3-2', '3-3', '3-4', '3-B']), '3-B', 42.3)
    expect(isUnlocked(keeper, '4-1')).toBe(true)
    expect(isUnlocked(keeper, '4-2')).toBe(false)
  })

  it('keeps 3-1 open on a save that got it from the Baron', () => {
    const storage = memoryStorage()
    // As a build of 2026-12-23 wrote it: the Baron beaten, and 3-1 open though the Ferrier was never met.
    const old = { ...freshSave(), unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '2-1', '3-1'], bestTimes: { '1-B': 42.3 }, baronDefeated: true }
    storeSave(storage, old)
    const open = openEarnedWorlds(loadSave(memoryStorage(Object.fromEntries(storage.data))))
    expect(open.unlockedLevels).toEqual(old.unlockedLevels)
    expect(completeLevel(open, '1-B', 30).unlockedLevels).toEqual(open.unlockedLevels)
  })

  it('brings a real old save, stored before World 4 existed, up to date without a format change', () => {
    const storage = memoryStorage()
    // A version-5 save as an earlier build wrote it: the Baron beaten, World 2 open, no 3-1 and no 4-1 anywhere.
    const old = {
      version: 5,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2', '1-3', '1-4', '1-B', '2-1'],
      relics: {},
      bestTimes: { '1-B': 42.3 },
      skipped: [],
      baronDefeated: true,
    }
    storeSave(storage, old)
    const loaded = loadSave(memoryStorage(Object.fromEntries(storage.data)))
    expect(isUnlocked(loaded, '3-1')).toBe(false)
    expect(isUnlocked(loaded, '4-1')).toBe(false)
    const open = openEarnedWorlds(loaded)
    expect(isUnlocked(open, '3-1')).toBe(false)
    expect(isUnlocked(open, '3-2')).toBe(false)
    expect(isUnlocked(open, '4-1')).toBe(false)
    expect(isUnlocked(open, '4-2')).toBe(false)
    expect(isUnlocked(open, '2-1')).toBe(true)
    // The save format is unchanged: the same version, and the old fields untouched.
    storeSave(storage, open)
    const raw = JSON.parse(storage.data.get(SAVE_KEY) ?? '{}')
    expect(raw.version).toBe(SAVE_VERSION)
    expect(raw.bestTimes['1-B']).toBe(42.3)
    expect(raw.unlockedLevels).not.toContain('3-1')
    expect(raw.unlockedLevels).not.toContain('4-1')
  })

  it('leaves a new save shut', () => {
    const fresh = freshSave()
    expect(openEarnedWorlds(fresh)).toBe(fresh)
    expect(isUnlocked(fresh, '2-1')).toBe(false)
    expect(isUnlocked(fresh, '3-1')).toBe(false)
    expect(isUnlocked(fresh, '4-1')).toBe(false)
  })
})

describe('the map lays out six nodes', () => {
  const BOX = { x: 0, y: 0, w: 224, h: 160 }
  const layout = layoutMap(mapNodes((id) => isUnlocked(freshSave(), id)), {}, BOX)

  it('gives every node its own centre and a box fully inside the map', () => {
    expect(layout.nodes).toHaveLength(6)
    const centres = layout.nodes.map((n) => `${n.x + n.w / 2},${n.y + n.h / 2}`)
    expect(new Set(centres).size).toBe(6)
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(BOX.x)
      expect(node.y).toBeGreaterThanOrEqual(BOX.y)
      expect(node.x + node.w).toBeLessThanOrEqual(BOX.x + BOX.w)
      expect(node.y + node.h).toBeLessThanOrEqual(BOX.y + BOX.h)
    }
  })

  it('never draws two node boxes overlapping', () => {
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i]
        const b = layout.nodes[j]
        const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        expect(overlaps).toBe(false)
      }
    }
  })
})

/**
 * A fixture level for the secret switch: Pip on a flat floor with the switch a few tiles to his
 * right. Deliberately not 1-3's layout — this proves the tile, the contact and the latch, and 1-3
 * places its own switch against the same contract.
 */
const SECRET_FIXTURE = [
  '................',
  '................',
  '................',
  '................',
  '.S...X.....F....',
  '################',
]

const WALK_RIGHT: SimInput = {
  left: false,
  right: true,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** Step the fixture until Pip touches the secret switch, so the latch comes from the real step. */
function stepOntoSecretSwitch() {
  const sim = createSim(parseLevel(SECRET_FIXTURE))
  let frames = 0
  while (!sim.secretSwitchTouched && frames < 300) {
    stepSim(sim, WALK_RIGHT)
    frames += 1
  }
  return { sim, frames }
}

describe('the secret switch unlocks the secret level', () => {
  it('unlocks 1-S on contact and the unlock survives a reload as a playable level', () => {
    const { sim, frames } = stepOntoSecretSwitch()
    expect(sim.secretSwitchTouched).toBe(true)
    expect(frames).toBeLessThan(300)

    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })
    storeSave(storage, unlockSecretLevel(loadSave(storage)))

    // The real key holds it — not an in-memory save object.
    const raw = JSON.parse(storage.data.get(SAVE_KEY) ?? '{}')
    expect(raw.unlockedLevels).toContain('1-S')

    // A fresh storage over the same data is what a reload reads.
    const reloaded = loadSave(memoryStorage(Object.fromEntries(storage.data)))
    expect(reloaded.unlockedLevels).toContain('1-S')
    // Held and built, so the map draws it as playable rather than a lock or a placeholder.
    const node = mapNodes((id) => isUnlocked(reloaded, id)).find((n) => n.id === '1-S')
    expect(node?.state).toBe('open')
  })

  it('holds exactly one 1-S and skips the write when the save already has it', () => {
    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })
    let writes = 0
    const spy = {
      getItem: (k: string) => storage.getItem(k),
      setItem: (k: string, v: string) => {
        writes += 1
        storage.setItem(k, v)
      },
    }
    let save = loadSave(spy)

    // Touch the switch twice in one run: the second step lands on the same latched switch, so the
    // latch does not move and the shell has nothing new to write.
    const { sim } = stepOntoSecretSwitch()
    expect(sim.secretSwitchTouched).toBe(true)
    stepSim(sim, WALK_RIGHT)
    expect(sim.secretSwitchTouched).toBe(true)

    // The shell's guard, twice: the first call writes, the second returns the same save.
    const first = unlockSecretLevel(save)
    if (first !== save) {
      save = first
      storeSave(spy, save)
    }
    expect(writes).toBe(1)
    const second = unlockSecretLevel(save)
    expect(second).toBe(save)
    if (second !== save) storeSave(spy, second)
    expect(writes).toBe(1)

    expect(save.unlockedLevels?.filter((id) => id === '1-S')).toHaveLength(1)
    expect(JSON.parse(spy.getItem(SAVE_KEY) ?? '{}').unlockedLevels).toContain('1-S')
  })
})

describe('the world 2 map area', () => {
  it('draws 2-1 to 2-4 and 2-B, exactly the levels on its path, with no branch level', () => {
    expect(WORLD2_PATH).toEqual(['2-1', '2-2', '2-3', '2-4', '2-B'])
    // The drawn set is the path verbatim: world 2 has no branch node, so a node set that grew past
    // the path would be a node nothing can walk to.
    expect(WORLD2_NODE_IDS).toEqual(WORLD2_PATH)
  })

  it('lists all five worlds as areas, each drawing exactly its own path and one spot per node', () => {
    expect(MAP_AREAS.map((area) => area.world)).toEqual(['1', '2', '3', '4', '5', 'bonus'])
    for (const area of MAP_AREAS) {
      expect(area.nodeIds.slice(0, area.path.length)).toEqual(area.path)
      expect(area.spots).toHaveLength(area.nodeIds.length)
    }
  })

  it('draws all of world 2 open now that its last level module ships', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(WORLD2_NODE_IDS), id), undefined, WORLD2_AREA)
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['2-1', 'open'],
      ['2-2', 'open'],
      ['2-3', 'open'],
      ['2-4', 'open'],
      ['2-B', 'open'],
    ])
  })

  it('locks all of world 2 on a save that holds none of it', () => {
    const nodes = mapNodes(() => false, () => true, WORLD2_AREA)
    expect(nodes.map((n) => n.state)).toEqual(['locked', 'locked', 'locked', 'locked', 'locked'])
  })

  it('walks world 2 as its own path, so a clear unlocks the next level there', () => {
    expect(nextLevelId('2-1')).toBe('2-2')
    expect(nextLevelId('2-2')).toBe('2-3')
    expect(nextLevelId('2-3')).toBe('2-4')
    expect(nextLevelId('2-4')).toBe('2-B')
    expect(nextLevelId('2-B')).toBeNull()
    // A world's path never advances another's, and the secret branch has no successor in either.
    expect(nextLevelId('1-4')).toBe('1-B')
    expect(nextLevelId('1-B')).toBeNull()
    expect(nextLevelId('1-S')).toBeNull()
    expect(nextLevelId('9-9')).toBeNull()
    expect(areaForLevel('2-3')?.world).toBe('2')
    expect(areaForLevel('1-S')?.world).toBe('1')
    expect(areaForLevel('9-9')).toBeUndefined()
  })

  it('unlocks 2-2 when 2-1 is cleared, exactly as clearing 1-1 unlocks 1-2', () => {
    const after = completeLevel(saveWith(['2-1']), '2-1', 42.3)
    expect(isUnlocked(after, '2-2')).toBe(true)
    expect(isUnlocked(after, '2-3')).toBe(false)
    expect(bestTimeFor(after, '2-1')).toBe(42.3)
  })

  it('unlocks 2-3 when 2-2 is cleared, in the same way', () => {
    expect(isUnlocked(completeLevel(saveWith(['2-1']), '2-1', 42.3), '2-3')).toBe(false)
    expect(isUnlocked(completeLevel(saveWith(['2-1', '2-2']), '2-2', 42.3), '2-3')).toBe(true)
  })

  it('unlocks 2-4 when 2-3 is cleared, and 2-B is the last level of the path after it', () => {
    expect(isUnlocked(completeLevel(saveWith(['2-1', '2-2']), '2-2', 42.3), '2-4')).toBe(false)
    expect(isUnlocked(completeLevel(saveWith(['2-1', '2-2', '2-3']), '2-3', 42.3), '2-4')).toBe(true)
    expect(nextLevelId('2-4')).toBe('2-B')
    expect(nextLevelId('2-B')).toBeNull()
  })

  it('lays world 2 out on its own five spots, with four connectors and no overlap', () => {
    const nodes = mapNodes(() => true, () => true, WORLD2_AREA)
    const layout = layoutMap(nodes, {}, { x: 0, y: 0, w: 240, h: 160 }, WORLD2_AREA)
    expect(layout.nodes).toHaveLength(5)
    expect(layout.connectors.map((c) => [c.from, c.to])).toEqual([
      ['2-1', '2-2'],
      ['2-2', '2-3'],
      ['2-3', '2-4'],
      ['2-4', '2-B'],
    ])
    expect(new Set(layout.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(5)
  })

  it('keeps world 1 laying out exactly as before, now that the area is a parameter', () => {
    const nodes = mapNodes(() => true, () => true)
    const layout = layoutMap(nodes, {}, { x: 0, y: 0, w: 240, h: 160 })
    expect(layout.nodes.map((n) => n.id)).toEqual(MAP_NODE_IDS)
    expect(layout.connectors.map((c) => [c.from, c.to])).toEqual([
      ['1-1', '1-2'],
      ['1-2', '1-3'],
      ['1-3', '1-4'],
      ['1-4', '1-B'],
      ['1-3', '1-S'],
    ])
    expect(WORLD1_AREA.spots).toHaveLength(MAP_NODE_IDS.length)
  })
})

describe('the world 3 map area', () => {
  it('draws 3-1 to 3-4 and 3-B, exactly the levels on its path, with no branch level', () => {
    expect(WORLD3_PATH).toEqual(['3-1', '3-2', '3-3', '3-4', '3-B'])
    expect(WORLD3_NODE_IDS).toEqual(WORLD3_PATH)
    expect(WORLD3_AREA.heading).toBe('WORLD 3')
  })

  it('draws 3-1 to 3-4 and 3-B open: the whole path is built, with no placeholder left', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(WORLD3_NODE_IDS), id), undefined, WORLD3_AREA)
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['3-1', 'open'],
      ['3-2', 'open'],
      ['3-3', 'open'],
      ['3-4', 'open'],
      ['3-B', 'open'],
    ])
    expect(nodes.filter((n) => n.state === 'unbuilt').map(mapLabel)).toEqual([])
  })

  it('locks all of world 3 on a save that holds none of it', () => {
    const nodes = mapNodes(() => false, () => true, WORLD3_AREA)
    expect(nodes.map((n) => n.state)).toEqual(['locked', 'locked', 'locked', 'locked', 'locked'])
  })

  it('walks world 3 as its own path, so a clear unlocks the next level there', () => {
    expect(nextLevelId('3-1')).toBe('3-2')
    expect(nextLevelId('3-2')).toBe('3-3')
    expect(nextLevelId('3-3')).toBe('3-4')
    expect(nextLevelId('3-4')).toBe('3-B')
    expect(nextLevelId('3-B')).toBeNull()
    expect(areaForLevel('3-2')?.world).toBe('3')
    const after = completeLevel(saveWith(['3-1']), '3-1', 42.3)
    expect(isUnlocked(after, '3-2')).toBe(true)
    expect(isUnlocked(after, '3-3')).toBe(false)
    const after32 = completeLevel(saveWith(['3-1', '3-2']), '3-2', 42.3)
    expect(isUnlocked(after32, '3-3')).toBe(true)
    expect(isUnlocked(after32, '3-4')).toBe(false)
    const after33 = completeLevel(saveWith(['3-1', '3-2', '3-3']), '3-3', 42.3)
    expect(isUnlocked(after33, '3-4')).toBe(true)
    const after34 = completeLevel(saveWith(['3-1', '3-2', '3-3', '3-4']), '3-4', 42.3)
    expect(isUnlocked(after34, '3-B')).toBe(true)
    expect(isUnlocked(after34, '4-1')).toBe(false)
    // 3-4 opens the Prism Keeper; the Keeper is the path's last level: his win opens World 4, and
    // CONTINUE leads on to 4-1.
    expect(nextLevel('3-4')).toBe('3-B')
    expect(continueLevel('3-4', () => true)).toBe('3-B')
    expect(nextLevel('3-B')).toBeUndefined()
    expect(continueLevel('3-B', () => true)).toBe('4-1')
  })

  it('lays world 3 out on its own five spots, with four connectors and no overlap', () => {
    const nodes = mapNodes(() => true, () => true, WORLD3_AREA)
    const layout = layoutMap(nodes, {}, { x: 0, y: 0, w: 240, h: 160 }, WORLD3_AREA)
    expect(layout.nodes).toHaveLength(5)
    expect(layout.connectors.map((c) => [c.from, c.to])).toEqual([
      ['3-1', '3-2'],
      ['3-2', '3-3'],
      ['3-3', '3-4'],
      ['3-4', '3-B'],
    ])
    expect(new Set(layout.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(5)
  })

  it('does not open World 3 by clearing 2-4', () => {
    const after = completeLevel(saveWith(['2-4']), '2-4', 42.3)
    expect(isUnlocked(after, '3-1')).toBe(false)
  })
})

describe('the world 4 map area', () => {
  it('draws 4-1 to 4-4 and 4-B, exactly the levels on its path, without the old 4-S', () => {
    expect(WORLD4_PATH).toEqual(['4-1', '4-2', '4-3', '4-4', '4-B'])
    expect(WORLD4_NODE_IDS).toEqual(WORLD4_PATH)
    expect(WORLD4_AREA.heading).toBe('WORLD 4')
    expect(areaForLevel('4-S')).toBeUndefined()
    expect(areaForLevel('4-B')?.world).toBe('4')
  })

  it('draws 4-1 to 4-4 and 4-B all open now the whole path ships', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(WORLD4_NODE_IDS), id), undefined, WORLD4_AREA)
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['4-1', 'open'],
      ['4-2', 'open'],
      ['4-3', 'open'],
      ['4-4', 'open'],
      ['4-B', 'open'],
    ])
    expect(nodes.filter((n) => n.state === 'unbuilt')).toEqual([])
  })

  it('locks all of world 4 on a save that holds none of it', () => {
    const nodes = mapNodes(() => false, () => true, WORLD4_AREA)
    expect(nodes.map((n) => n.state)).toEqual(['locked', 'locked', 'locked', 'locked', 'locked'])
  })

  it('walks world 4 as its own path, and CONTINUE leads past the Stormwright’s rig into World 5', () => {
    expect(['4-1', '4-2', '4-3', '4-4', '4-B'].map(nextLevelId)).toEqual(['4-2', '4-3', '4-4', '4-B', null])
    expect(areaForLevel('4-1')?.world).toBe('4')
    const after = completeLevel(saveWith(['4-1']), '4-1', 80)
    expect(isUnlocked(after, '4-2')).toBe(true)
    expect(isUnlocked(after, '4-3')).toBe(false)
    expect(continueLevel('4-1', (id) => isUnlocked(after, id))).toBe('4-2')
    const after42 = completeLevel(after, '4-2', 60)
    expect(isUnlocked(after42, '4-3')).toBe(true)
    expect(isUnlocked(after42, '4-4')).toBe(false)
    expect(continueLevel('4-2', (id) => isUnlocked(after42, id))).toBe('4-3')
    const after43 = completeLevel(after42, '4-3', 50)
    expect(isUnlocked(after43, '4-4')).toBe(true)
    expect(continueLevel('4-3', (id) => isUnlocked(after43, id))).toBe('4-4')
    const after44 = completeLevel(after43, '4-4', 70)
    expect(isUnlocked(after44, '4-B')).toBe(true)
    expect(continueLevel('4-4', (id) => isUnlocked(after44, id))).toBe('4-B')
    // Beating the ox, World 4's last level, opens World 5 (5-1), and CONTINUE leads on into it.
    const afterB = completeLevel(after44, '4-B', 40)
    expect(isUnlocked(afterB, '5-1')).toBe(true)
    expect(continueLevel('4-B', (id) => isUnlocked(afterB, id))).toBe('5-1')
    expect(openedBy('4-B')).toEqual(['5-1'])
  })

  it('lays world 4 out on its own five spots, with four connectors and no overlap', () => {
    const nodes = mapNodes(() => true, () => true, WORLD4_AREA)
    const layout = layoutMap(nodes, {}, { x: 0, y: 0, w: 240, h: 160 }, WORLD4_AREA)
    expect(layout.nodes).toHaveLength(5)
    expect(layout.connectors.map((c) => [c.from, c.to])).toEqual([
      ['4-1', '4-2'],
      ['4-2', '4-3'],
      ['4-3', '4-4'],
      ['4-4', '4-B'],
    ])
    expect(new Set(layout.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(5)
    // 4-B sits on the spot 1-B and 2-B have: left below the third level.
    const spot = WORLD4_AREA.spots[4]
    expect(spot).toEqual(WORLD1_AREA.spots[4])
    expect(spot).toEqual(WORLD2_AREA.spots[4])
  })

  it('does not open World 4 by clearing a level of World 3, and opens it when the Prism Keeper falls', () => {
    for (const id of WORLD3_PATH.filter((pathId) => pathId !== '3-B')) expect(isUnlocked(completeLevel(saveWith([id]), id, 42.3), '4-1'), id).toBe(false)
    expect(isUnlocked(completeLevel(saveWith(['3-B']), '3-B', 42.3), '4-1')).toBe(true)
  })
})

describe('the world 5 map area', () => {
  it('draws 5-1 to 5-4 and the Clockmaker\'s tile 5-B after them, exactly the levels on its path', () => {
    expect(WORLD5_PATH).toEqual(['5-1', '5-2', '5-3', '5-4', '5-B'])
    expect(WORLD5_NODE_IDS).toEqual(WORLD5_PATH)
    expect(WORLD5_AREA.heading).toBe('WORLD 5')
    expect(areaForLevel('5-1')?.world).toBe('5')
    expect(areaForLevel('5-B')?.world).toBe('5')
  })

  it('draws 5-1 to 5-4 and 5-B open, and offers CONTINUE from 5-4 into the Clockmaker’s level', () => {
    const nodes = mapNodes((id) => isUnlocked(saveWith(WORLD5_NODE_IDS), id), undefined, WORLD5_AREA)
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['5-1', 'open'],
      ['5-2', 'open'],
      ['5-3', 'open'],
      ['5-4', 'open'],
      ['5-B', 'open'],
    ])
    expect(nextLevel('5-4')).toBe('5-B')
    expect(continueLevel('5-4', () => true)).toBe('5-B')
  })

  it('opens with World 4’s last level, and with no other level of World 4', () => {
    const last = WORLD4_PATH[WORLD4_PATH.length - 1]
    expect(isUnlocked(completeLevel(saveWith([last]), last, 70), '5-1')).toBe(true)
    for (const id of WORLD4_PATH.slice(0, -1)) expect(isUnlocked(completeLevel(saveWith([id]), id, 70), '5-1'), id).toBe(false)
  })

  it('opens 5-2 by clearing 5-1, offers CONTINUE 5-1 to 5-B in order, and nothing after 5-B', () => {
    const after1 = completeLevel(saveWith(['5-1']), '5-1', 80)
    expect(isUnlocked(after1, '5-2')).toBe(true)
    expect(continueLevel('5-1', (id) => isUnlocked(after1, id))).toBe('5-2')
    const after2 = completeLevel(after1, '5-2', 80)
    expect(isUnlocked(after2, '5-3')).toBe(true)
    expect(continueLevel('5-2', (id) => isUnlocked(after2, id))).toBe('5-3')
    expect(isUnlocked(after2, '5-4')).toBe(false)
    const after3 = completeLevel(after2, '5-3', 80)
    expect(isUnlocked(after3, '5-4')).toBe(true)
    expect(continueLevel('5-3', (id) => isUnlocked(after3, id))).toBe('5-4')
    const after4 = completeLevel(after3, '5-4', 80)
    expect(isUnlocked(after4, '5-B')).toBe(true)
    expect(continueLevel('5-4', (id) => isUnlocked(after4, id))).toBe('5-B')
    expect(nextLevel('5-B')).toBeUndefined()
    // The Clockmaker ends the game: his win opens nothing and offers no CONTINUE.
    const after5 = completeLevel(after4, '5-B', 80)
    expect(openedBy('5-B')).toEqual([])
    expect(continueLevel('5-B', (id) => isUnlocked(after5, id))).toBeUndefined()
  })

  it('lays world 5 out on its own five spots, with four connectors and no overlap', () => {
    const layout = layoutMap(mapNodes(() => true, () => true, WORLD5_AREA), {}, { x: 0, y: 0, w: 240, h: 160 }, WORLD5_AREA)
    expect(layout.connectors.map((c) => [c.from, c.to])).toEqual([
      ['5-1', '5-2'],
      ['5-2', '5-3'],
      ['5-3', '5-4'],
      ['5-4', '5-B'],
    ])
    expect(new Set(layout.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(5)
  })
})

describe('the bonus world map area', () => {
  /** The map's real layout box: the panel's 240 px width less its 8 px margins each side. */
  const MAP_BOX = { x: 0, y: 0, w: 224, h: 145 }
  const WORLDS = [WORLD1_AREA, WORLD2_AREA, WORLD3_AREA, WORLD4_AREA, WORLD5_AREA]

  it('is the sixth area, after World 5, drawing B-1 to B-4 in order', () => {
    expect(MAP_AREAS.map((area) => area.world)).toEqual(['1', '2', '3', '4', '5', 'bonus'])
    expect(BONUS_PATH).toEqual(['B-1', 'B-2', 'B-3', 'B-4'])
    expect(BONUS_NODE_IDS).toEqual(BONUS_PATH)
    expect(BONUS_AREA.heading).toBe(BONUS_WORLD_SET)
    expect(BONUS_AREA.spots).toHaveLength(4)
    expect(areaForLevel('B-1')?.world).toBe('bonus')
    expect(areaForLevel('B-2')?.world).toBe('bonus')
  })

  it('places its spots outside the areas of Worlds 1 to 5', () => {
    // Every world area laid out in the same map box: the bonus area's spot centres lie outside every
    // world node box, so the bonus area is its own place and never a world's spot.
    const worldNodes = WORLDS.flatMap((area) => layoutMap(mapNodes(() => true, () => true, area), {}, MAP_BOX, area).nodes)
    expect(worldNodes.length).toBe(6 + 5 + 5 + 5 + 5)
    for (const spot of BONUS_AREA.spots) {
      const cx = MAP_BOX.x + spot.fx * MAP_BOX.w
      const cy = MAP_BOX.y + spot.fy * MAP_BOX.h
      for (const node of worldNodes) {
        const inside = cx >= node.x && cx <= node.x + node.w && cy >= node.y && cy <= node.y + node.h
        expect(inside, `bonus spot ${spot.fx},${spot.fy} inside ${node.id}`).toBe(false)
      }
    }
    // Its spots are its own: none is any world area's spot.
    for (const world of WORLDS) {
      for (const spot of BONUS_AREA.spots) expect(world.spots).not.toContainEqual(spot)
    }
  })

  it('lays out four nodes on its own spots, three connectors, no overlap, all inside the map', () => {
    const layout = layoutMap(mapNodes(() => true, () => true, BONUS_AREA), {}, MAP_BOX, BONUS_AREA)
    expect(layout.nodes.map((n) => n.id)).toEqual(['B-1', 'B-2', 'B-3', 'B-4'])
    expect(layout.connectors.map((c) => `${c.from}>${c.to}`)).toEqual(['B-1>B-2', 'B-2>B-3', 'B-3>B-4'])
    expect(new Set(layout.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(4)
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(MAP_BOX.x)
      expect(node.y).toBeGreaterThanOrEqual(MAP_BOX.y)
      expect(node.x + node.w).toBeLessThanOrEqual(MAP_BOX.x + MAP_BOX.w)
      expect(node.y + node.h).toBeLessThanOrEqual(MAP_BOX.y + MAP_BOX.h)
    }
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i]
        const b = layout.nodes[j]
        const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        expect(overlaps, `${a.id} overlaps ${b.id}`).toBe(false)
      }
    }
  })

  it('draws B-1 to B-4 open and startable', () => {
    const nodes = mapNodes(() => true, undefined, BONUS_AREA)
    expect(nodes.map((n) => [n.id, n.state])).toEqual([
      ['B-1', 'open'],
      ['B-2', 'open'],
      ['B-3', 'open'],
      ['B-4', 'open'],
    ])
    const items = mapItems(nodes)
    expect(canActivate(items.find((item) => item.level === 'B-1'))).toBe(true)
    expect(canActivate(items.find((item) => item.level === 'B-2'))).toBe(true)
    expect(canActivate(items.find((item) => item.level === 'B-3'))).toBe(true)
    expect(canActivate(items.find((item) => item.level === 'B-4'))).toBe(true)
    // The bonus levels place no coins: with no relic slots the node reads its time alone.
    expect(mapNodeMeta(nodes[2], 0, null, false, null, 0)).toBe('--')
  })

  it('chains B-1 into B-2 into B-3 into B-4, and B-4 offers nothing', () => {
    const save = saveWith(['B-1', 'B-2'])
    expect(nextLevelId('B-1')).toBe('B-2')
    expect(nextLevelId('B-2')).toBe('B-3')
    expect(nextLevel('B-1')).toBe('B-2')
    expect(nextLevel('B-2')).toBe('B-3')
    // B-3 is built; CONTINUE offers it only once the save holds its unlock.
    expect(continueLevel('B-2', (id) => isUnlocked(save, id))).toBeUndefined()
    expect(nextLevel('B-3')).toBe('B-4')
    expect(nextLevel('B-4')).toBeUndefined()
    expect(continueLevel('B-4', (id) => isUnlocked(save, id))).toBeUndefined()
    const after = completeLevel(save, 'B-1', 60)
    expect(isUnlocked(after, 'B-2')).toBe(true)
    expect(continueLevel('B-1', (id) => isUnlocked(after, id))).toBe('B-2')
    const after2 = completeLevel(after, 'B-2', 60)
    expect(continueLevel('B-2', (id) => isUnlocked(after2, id))).toBe('B-3')
  })
})
