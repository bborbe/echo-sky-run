import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { LEVEL_CATALOGUE, findLevel } from '../levels/catalogue.ts'
import { bonusWorldUnlocked, levelCompletion, tileGroupsWithCompletion, worldCompletion } from '../levels/completion.ts'
import { BONUS_WORLD_SET } from '../levels/world-paths.ts'
import { levelHasSecretExit, relicCoinsInLevel, SECRET_EXIT_OPEN_GLYPH, SECRET_EXIT_SHUT_GLYPH } from '../levels/map.ts'
import { relicsKey } from '../levels/revisions.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { freshSave, isUnlocked, type Save } from '../save/save.ts'
import { TILE_ROW_PITCH, tileViewportHeight } from './menu-layout.ts'
import { worldStateOf } from './preview.ts'
import { missingGlyphs } from './art/font.ts'
import { Renderer, completionLine, worldHeading, type MenuView, type RenderState } from './renderer.ts'

const LEVEL_1_1 = findLevel('1-1')!
const MAP = parseLevel(LEVEL_1_1.rows)

/** A canvas whose 2d context accepts every call, enough for the renderer to draw the tile view. */
function makeCanvas(): HTMLCanvasElement {
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1 }
  const gradient = { addColorStop: (): void => {} }
  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (): typeof gradient => gradient
      if (property === 'createImageData' || property === 'getImageData') {
        return (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        })
      }
      if (property === 'putImageData') return (): void => {}
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: (): CanvasRenderingContext2D => ctx as unknown as CanvasRenderingContext2D,
  } as unknown as HTMLCanvasElement
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): HTMLCanvasElement => makeCanvas() }
  ;(globalThis as unknown as { window: unknown }).window = { innerWidth: 960, innerHeight: 540 }
})

function stateWith(menu: MenuView): RenderState {
  const sim = createSim(MAP)
  return {
    ...worldStateOf(sim, sim.player.x, sim.player.y),
    level: '1-1',
    paused: false,
    runSeconds: 0,
    bestSeconds: null,
    menu,
  }
}

let renderer: Renderer | null = null

/**
 * Every line the tile view draws for a save, scrolled a row at a time so the whole catalogue is
 * read: a row that is off-screen draws nothing, and the shown numbers must cover every level and
 * every world. The items drop their `level` so the renderer skips the preview stills — the counts
 * under test are the tile view's own text, not the preview pictures.
 */
function shownLines(save: Save): { readonly lines: readonly string[]; readonly groups: ReturnType<typeof tileGroupsWithCompletion> } {
  const groups = tileGroupsWithCompletion(save, (id) => isUnlocked(save, id))
  const renderGroups = groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, level: undefined })),
  }))
  const items = renderGroups.flatMap((group) => group.items)
  const maxOffset = Math.max(0, groups.length * TILE_ROW_PITCH - tileViewportHeight(groups.length))
  renderer ??= new Renderer(makeCanvas(), makeCanvas())
  const seen = new Set<string>()
  for (let row = 0; row < groups.length; row++) {
    const menu: MenuView = {
      screen: 'tiles',
      items,
      index: 0,
      music: 0.5,
      effects: 0.5,
      runSeconds: 0,
      bestSeconds: null,
      groups: renderGroups,
      tileScroll: Math.min(row * TILE_ROW_PITCH, maxOffset),
    }
    renderer.draw(stateWith(menu))
    for (const line of renderer.overlayLines) seen.add(line)
  }
  return { lines: [...seen], groups }
}

/** The line the tile view drew for a tile, or undefined when it drew none. */
function lineFor(lines: readonly string[], label: string): string | undefined {
  return lines.find((line) => line === label || line.startsWith(`${label} `))
}

/** A save with every placed Relic Coin and every secret exit found. */
function fullSave(): Save {
  const relics: Record<string, number> = {}
  const secretExits: Record<string, number> = {}
  for (const level of LEVEL_CATALOGUE) {
    const coins = relicCoinsInLevel(level)
    if (coins > 0) relics[relicsKey(level.id)] = coins
    if (levelHasSecretExit(level)) secretExits[level.id] = 1
  }
  return { ...freshSave(), relics, secretExits, unlockedLevels: LEVEL_CATALOGUE.map((level) => level.id) }
}

/** A save partway through: some coins, one secret exit found and one still hidden. */
function partialSave(): Save {
  return {
    ...freshSave(),
    unlockedLevels: LEVEL_CATALOGUE.filter((level) => level.unlisted !== true).map((level) => level.id),
    relics: {
      [relicsKey('2-1')]: 1,
      [relicsKey('2-2')]: 3,
      [relicsKey('3-1')]: 2,
      [relicsKey('5-4')]: 1,
    },
    secretExits: { '1-3': 1 },
  }
}

describe('the level selection shows each level’s coins and secret exit', () => {
  const saves: readonly [string, () => Save][] = [
    ['an empty save', () => freshSave()],
    ['a partly filled save', partialSave],
    ['a full save', fullSave],
  ]

  for (const [name, makeSave] of saves) {
    it(`matches completion.ts per level for ${name}`, () => {
      const save = makeSave()
      const { lines, groups } = shownLines(save)
      const items = new Map(groups.flatMap((group) => group.items).map((item) => [item.label, item]))
      for (const level of LEVEL_CATALOGUE) {
        if (level.unlisted === true) continue
        const item = items.get(level.id)
        // A secret level has a tile only once the save has unlocked it; the bonus world's row opens
        // only once its unlock is met (the full save holds it).
        if (level.role === 'secret' && item === undefined) continue
        if (level.set === BONUS_WORLD_SET && item === undefined) continue
        const completion = levelCompletion(save, level)
        const line = lineFor(lines, level.id)
        expect(line, level.id).toBeDefined()
        const parts = [level.id]
        if (completion.relics.total > 0) {
          parts.push('◆'.repeat(completion.relics.found) + '◇'.repeat(completion.relics.total - completion.relics.found))
        }
        if (completion.secretExit !== null) parts.push(completion.secretExit ? SECRET_EXIT_OPEN_GLYPH : SECRET_EXIT_SHUT_GLYPH)
        // A found secret level's own tile keeps its `✦` star; it is the exit's destination, not a level with a switch.
        else if (item?.secret === true) parts.push('✦')
        expect(line, `${name} ${level.id}`).toBe(parts.join(' '))
        // A level without coins shows no coin slots at all, and one without an exit no door mark.
        if (completion.relics.total === 0) expect(line, level.id).not.toMatch(/[◆◇]/)
        if (completion.secretExit === null && item?.secret !== true) expect(line, level.id).not.toMatch(/[◫▯]/)
        expect(missingGlyphs(line ?? ''), line).toEqual([])
      }
      expect(lines.some((line) => line.includes('0/0')), 'no 0/0 anywhere').toBe(false)
      // The bonus world's row is absent before the unlock and present after it: four tiles B-1 to
      // B-4, B-3 and B-4 reading NOT BUILT YET, and no tally beside the heading.
      if (bonusWorldUnlocked(save)) {
        expect(lineFor(lines, BONUS_WORLD_SET), name).toBe(BONUS_WORLD_SET)
        expect(lineFor(lines, 'B-3'), name).toBe('B-3 NOT BUILT YET')
        expect(lineFor(lines, 'B-4'), name).toBe('B-4 NOT BUILT YET')
      } else {
        expect(lineFor(lines, BONUS_WORLD_SET), name).toBeUndefined()
        expect(lineFor(lines, 'B-1'), name).toBeUndefined()
      }
    })

    it(`matches completion.ts per world for ${name}`, () => {
      const save = makeSave()
      const { lines } = shownLines(save)
      const worlds = worldCompletion(save)
      for (const world of worlds) {
        const heading = lineFor(lines, world.set)
        expect(heading, `${name} ${world.set}`).toBeDefined()
        const tally: string[] = []
        if (world.relics.total > 0) tally.push(`◆ ${world.relics.found}/${world.relics.total}`)
        if (world.secretExits.total > 0) tally.push(`${SECRET_EXIT_OPEN_GLYPH} ${world.secretExits.found}/${world.secretExits.total}`)
        expect(heading, `${name} ${world.set}`).toBe([world.set, ...tally].join(' '))
        expect(missingGlyphs(heading ?? ''), heading).toEqual([])
        // The world's totals are the sums of its own levels' shown numbers.
        const levels = LEVEL_CATALOGUE.filter((level) => level.set === world.set && level.unlisted !== true)
        const shown = levels.map((level) => levelCompletion(save, level))
        expect(world.relics.found, `${name} ${world.set} coins`).toBe(shown.reduce((n, one) => n + one.relics.found, 0))
        expect(world.relics.total, `${name} ${world.set} placed coins`).toBe(shown.reduce((n, one) => n + one.relics.total, 0))
        expect(world.secretExits.found, `${name} ${world.set} exits`).toBe(shown.filter((one) => one.secretExit === true).length)
        expect(world.secretExits.total, `${name} ${world.set} placed exits`).toBe(shown.filter((one) => one.secretExit !== null).length)
      }
    })
  }

  it('draws no tally for a world without coins and exits', () => {
    const empty = { set: 'WORLD 9', relics: { found: 0, total: 0 }, secretExits: { found: 0, total: 0 }, levels: { found: 0, total: 0 } }
    expect(completionLine(empty)).toBe('')
    expect(worldHeading('WORLD 9', empty)).toBe('WORLD 9')
  })

  it('leaves the empty coin half off the map header instead of drawing 0/0', () => {
    const world1 = worldCompletion(freshSave()).find((world) => world.set === 'WORLD 1')!
    expect(world1.relics.total).toBe(0)
    expect(completionLine(world1)).toBe(`${SECRET_EXIT_OPEN_GLYPH} 0/2`)
    expect(completionLine(world1)).not.toContain('0/0')
  })
})
