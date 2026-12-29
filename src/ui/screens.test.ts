import { describe, expect, it } from 'vitest'
import { missingGlyphs, textWidth } from '../render/art/font.ts'
import { TILE_ROW_PITCH, tilePanelHeight, tilePreviewBand, tileRowInView, tileVisibleRows, tileViewportHeight } from '../render/menu-layout.ts'
import {
  activate,
  backTarget,
  canActivate,
  isVolumeRow,
  menuFor,
  MENUS,
  moveFocus,
  moveSelection,
  rowOfIndex,
  scrollToUniformRow,
  scrollUniformBy,
  settingsHintFor,
  settingsRows,
  tileFocusRows,
  TILES_SETTINGS_ROW,
  type GameScreen,
  type MenuItem,
} from './screens.ts'

const SCREENS: GameScreen[] = ['tiles', 'level', 'pause', 'settings', 'results', 'ending', 'clockending']

/** Two catalogue rows, the shape the shell hands the tile view. */
const TILES: readonly MenuItem[] = [
  { id: 'level', label: '1-1', level: '1-1' },
  { id: 'level', label: '1-2', level: '1-2' },
]

describe('the screens', () => {
  it('gives the level no menu: the game is playing', () => {
    expect(menuFor('level')).toEqual([])
  })

  it('lists each static menu screen its rows in drawing order', () => {
    expect(menuFor('pause').map((i) => i.label)).toEqual(['RESUME', 'RESTART', 'SETTINGS', 'QUIT'])
    expect(menuFor('settings').map((i) => i.label)).toEqual(['MUSIC', 'EFFECTS', 'CONTROLS', 'BACK'])
    expect(menuFor('results').map((i) => i.label)).toEqual(['RETRY', 'SHARE', 'MENU'])
  })

  it('draws the tile view from the catalogue it is handed, and is empty without one', () => {
    expect(menuFor('tiles', TILES).map((i) => i.label)).toEqual(['1-1', '1-2'])
    expect(menuFor('tiles')).toEqual([])
  })

  it('draws every label with the pixel font', () => {
    for (const screen of SCREENS) {
      for (const item of menuFor(screen, TILES)) {
        expect(missingGlyphs(item.label), `${screen} / ${item.label}`).toEqual([])
      }
    }
  })
})

/**
 * The results screen after a clear. The four shapes the task asks for: a successor to continue into,
 * none at the end of the catalogue, a successor the save has not unlocked (the caller passes nothing,
 * see `continueLevel`), and all four ids present exactly once.
 */
describe('the results screen', () => {
  const CONTINUABLE = menuFor('results', [], { next: '1-2' })

  it('leads with CONTINUE, carrying the level it starts, when a successor exists', () => {
    expect(CONTINUABLE.map((item) => item.id)).toEqual(['continue', 'retry', 'share', 'menu'])
    expect(CONTINUABLE[0]).toEqual({ id: 'continue', label: 'CONTINUE', level: '1-2' })
  })

  it('offers no CONTINUE at the end of the catalogue, and RETRY leads instead', () => {
    const rows = menuFor('results')
    expect(rows.map((item) => item.id)).toEqual(['retry', 'share', 'menu'])
    expect(rows[0].label).toBe('RETRY')
  })

  it('offers no CONTINUE into a successor the save has not unlocked', () => {
    // The shell resolves a locked successor to nothing at all (see `continueLevel`), which is exactly
    // the same row set as the end of the catalogue.
    expect(menuFor('results', [], { next: undefined }).map((item) => item.id)).toEqual(['retry', 'share', 'menu'])
  })

  // A world clear with no next level open keeps the three existing exits; a boss whose next world is
  // open leads with CONTINUE, as after any other clear (see `continueLevel` and `the ending screen`).
  it('offers only the three existing exits when there is no next level', () => {
    const rows = menuFor('results', [], { next: undefined })
    expect(rows).toEqual(MENUS.results)
    expect(rows.every((row) => row.level === undefined)).toBe(true)
  })

  it('leads a world boss on to the first level of the next world', () => {
    const rows = menuFor('results', [], { next: '3-1' })
    expect(rows.map((item) => item.label)).toEqual(['CONTINUE', 'RETRY', 'SHARE', 'MENU'])
    expect(rows[0]).toEqual({ id: 'continue', label: 'CONTINUE', level: '3-1' })
  })

  it('keeps RETRY, SHARE and MENU reachable exactly once beside CONTINUE', () => {
    const ids = CONTINUABLE.map((item) => item.id)
    for (const id of ['continue', 'retry', 'share', 'menu'] as const) {
      expect(ids.filter((other) => other === id), id).toHaveLength(1)
    }
  })

  it('draws CONTINUE with the pixel font', () => {
    expect(missingGlyphs('CONTINUE')).toEqual([])
  })

  it('starts the successor from CONTINUE, never a retry of the finished level', () => {
    // The row carries the successor, so the shell sets `currentLevel` from it before restarting — the
    // same path a tile takes. `activate` alone cannot tell CONTINUE from RETRY: both start a clean
    // run, and which level that is comes from the row.
    expect(activate('results', 'continue')).toEqual({ screen: 'level', restart: true, controls: false })
    expect(CONTINUABLE[0].level).toBe('1-2')
  })
})

describe('selection', () => {
  it('wraps at both ends, so a short list never dead-ends', () => {
    expect(moveSelection(3, 0, -1)).toBe(2)
    expect(moveSelection(3, 2, 1)).toBe(0)
    expect(moveSelection(3, 1, 1)).toBe(2)
    expect(moveSelection(4, 3, 1)).toBe(0)
  })

  it('stays at zero on an empty list', () => {
    expect(moveSelection(0, 0, 1)).toBe(0)
    expect(moveSelection(0, 0, -1)).toBe(0)
  })

  it('knows which rows are volume sliders', () => {
    expect(isVolumeRow(MENUS.settings[0])).toBe(true)
    expect(isVolumeRow(MENUS.settings[1])).toBe(true)
    expect(isVolumeRow(MENUS.settings[2])).toBe(false)
    expect(isVolumeRow(undefined)).toBe(false)
  })
})

describe('confirming a row', () => {
  it('starts a fresh run from a tile, from restart and from retry', () => {
    expect(activate('tiles', 'level')).toEqual({ screen: 'level', restart: true, controls: false })
    expect(activate('pause', 'restart')).toEqual({ screen: 'level', restart: true, controls: false })
    expect(activate('results', 'retry')).toEqual({ screen: 'level', restart: true, controls: false })
  })

  it('resumes without restarting the run', () => {
    expect(activate('pause', 'resume')).toEqual({ screen: 'level', restart: false, controls: false })
  })

  it('reaches settings from the pause and comes back', () => {
    expect(activate('pause', 'settings')).toEqual({ screen: 'settings', restart: false, controls: false })
    expect(activate('settings', 'back')).toEqual({ screen: 'pause', restart: false, controls: false })
  })

  it('returns to the tile view from the results and from a quit, starting clean', () => {
    expect(activate('results', 'menu')).toEqual({ screen: 'tiles', restart: true, controls: false })
    expect(activate('pause', 'menu')).toEqual({ screen: 'tiles', restart: true, controls: false })
  })

  it('opens the controls card without leaving the screen it was confirmed on', () => {
    expect(activate('tiles', 'controls')).toEqual({ screen: 'tiles', restart: false, controls: true })
    expect(activate('settings', 'controls')).toEqual({ screen: 'settings', restart: false, controls: true })
  })

  it('does nothing on a volume row: ←/→ is what adjusts it', () => {
    expect(activate('settings', 'music')).toEqual({ screen: 'settings', restart: false, controls: false })
    expect(activate('settings', 'effects')).toEqual({ screen: 'settings', restart: false, controls: false })
  })

  it('shares from the results without leaving it or restarting the run', () => {
    expect(activate('results', 'share')).toEqual({ screen: 'results', restart: false, controls: false })
  })
})

describe('locked tiles', () => {
  const LOCKED: MenuItem = { id: 'level', label: '1-2', level: '1-2', locked: true }
  const OPEN: MenuItem = { id: 'level', label: '1-1', level: '1-1' }

  it('refuses to start a locked tile', () => {
    expect(canActivate(LOCKED)).toBe(false)
  })

  it('starts an unlocked tile, and every non-tile row is unaffected', () => {
    expect(canActivate(OPEN)).toBe(true)
    expect(canActivate(MENUS.pause[0])).toBe(true)
    expect(canActivate(undefined)).toBe(false)
  })
})

describe('the back key', () => {
  it('pauses the level, resumes from the pause, leaves settings for the pause', () => {
    expect(backTarget('level')).toBe('pause')
    expect(backTarget('pause')).toBe('level')
    expect(backTarget('settings')).toBe('pause')
  })

  it('leaves the results for the tile view, and has nowhere to go from the tile view', () => {
    expect(backTarget('results')).toBe('tiles')
    expect(backTarget('tiles')).toBeNull()
  })
})

describe('tile focus', () => {
  // Two sets of three tiles — the shape a multi-set catalogue hands the tile view.
  const GRID = [3, 3]

  it('walks tiles left and right in reading order, wrapping at both ends', () => {
    expect(moveFocus(GRID, 0, 'left')).toBe(5)
    expect(moveFocus(GRID, 5, 'right')).toBe(0)
    expect(moveFocus(GRID, 1, 'right')).toBe(2)
  })

  it('crosses into the next set at the edge of a row', () => {
    expect(moveFocus(GRID, 2, 'right')).toBe(3) // last of set 1 → first of set 2
    expect(moveFocus(GRID, 3, 'left')).toBe(2) // first of set 2 → last of set 1
  })

  it('moves up and down between rows, keeping the column', () => {
    expect(moveFocus(GRID, 1, 'down')).toBe(4)
    expect(moveFocus(GRID, 4, 'up')).toBe(1)
  })

  it('wraps up from the first row and down from the last', () => {
    expect(moveFocus(GRID, 0, 'up')).toBe(3)
    expect(moveFocus(GRID, 5, 'down')).toBe(2)
  })

  it('clamps the column to a shorter target row', () => {
    // Set 1 has three tiles, set 2 one: up from the third tile lands on set 2's only tile.
    expect(moveFocus([3, 1], 2, 'up')).toBe(3)
  })

  it('stays put on a single row or a single tile', () => {
    expect(moveFocus([1], 0, 'left')).toBe(0)
    expect(moveFocus([1], 0, 'down')).toBe(0)
    expect(moveFocus([], 0, 'right')).toBe(0)
  })

  it('reports the row a flat index sits in', () => {
    expect(rowOfIndex([3, 3], 0)).toBe(0)
    expect(rowOfIndex([3, 3], 2)).toBe(0)
    expect(rowOfIndex([3, 3], 3)).toBe(1)
    expect(rowOfIndex([], 0)).toBe(0)
  })
})

describe('tile scroll', () => {
  // The real tile viewport: three rows of 43 px at a pitch of 43 px.
  const PITCH = TILE_ROW_PITCH
  const VIEWPORT = tileViewportHeight(6)
  const max = (count: number): number => Math.max(0, count * PITCH - VIEWPORT)

  it('uses the real window and pitch of the tile view', () => {
    expect(PITCH).toBe(43)
    expect(VIEWPORT).toBe(129)
    expect(max(4)).toBe(43)
    expect(max(6)).toBe(129)
  })

  it('follows the selection from one to six rows, and clamps at both ends', () => {
    for (let count = 1; count <= 6; count++) {
      const limit = max(count)
      expect(scrollToUniformRow(count, PITCH, 0, VIEWPORT, 0)).toBe(0)
      for (let row = 0; row < count; row++) {
        const offset = scrollToUniformRow(count, PITCH, row, VIEWPORT, 0)
        expect(offset).toBeGreaterThanOrEqual(0)
        expect(offset).toBeLessThanOrEqual(limit)
        const top = row * PITCH
        if (top + PITCH <= VIEWPORT) expect(offset).toBe(0)
        else expect(offset).toBe(Math.min(top + PITCH - VIEWPORT, limit))
      }
      expect(scrollToUniformRow(count, PITCH, count - 1, VIEWPORT, 0)).toBe(limit)
      expect(scrollToUniformRow(count, PITCH, count - 1, VIEWPORT, limit + 100)).toBe(limit)
    }
  })

  it('scrolls with the wheel between the top and bottom limits and keeps the fraction', () => {
    expect(scrollUniformBy(6, PITCH, VIEWPORT, 0, -20)).toBe(0)
    expect(scrollUniformBy(6, PITCH, VIEWPORT, 0, 30)).toBe(30)
    expect(scrollUniformBy(6, PITCH, VIEWPORT, 30, 1000)).toBe(max(6))
    expect(scrollUniformBy(6, PITCH, VIEWPORT, max(6), 10)).toBe(max(6))
    expect(scrollUniformBy(4, PITCH, VIEWPORT, 0, 100)).toBe(max(4))
    // A trackpad's small delta keeps its fraction for the next event; drawing rounds it.
    expect(scrollUniformBy(6, PITCH, VIEWPORT, 0, 3.4)).toBeCloseTo(3.4)
    expect(scrollUniformBy(6, PITCH, VIEWPORT, 3.4, 2.2)).toBeCloseTo(5.6)
  })

  it('reports whether a row\'s tiles are in view while scrolled', () => {
    expect(tileRowInView(0, VIEWPORT, 0)).toBe(true)
    expect(tileRowInView(2, VIEWPORT, 0)).toBe(true)
    expect(tileRowInView(3, VIEWPORT, 0)).toBe(false)
    expect(tileRowInView(3, VIEWPORT, 43)).toBe(true)
    expect(tileRowInView(0, VIEWPORT, 43)).toBe(false)
    expect(tileRowInView(5, VIEWPORT, 129)).toBe(true)
    expect(tileRowInView(0, VIEWPORT, 129)).toBe(false)
    expect(tileRowInView(-1, VIEWPORT, 0)).toBe(false)
  })
})

describe('the tile layout', () => {
  it('shows only as many rows at once as leave the preview band free for Pip', () => {
    // Taken from the layout, not guessed: the visible count leaves a band at least Super Pip's
    // height plus a tile tall, and the tallest panel stops there however many rows exist.
    expect(tileVisibleRows()).toBe(3)
    expect(tileViewportHeight(1)).toBe(43)
    expect(tileViewportHeight(3)).toBe(129)
    expect(tileViewportHeight(4)).toBe(129)
    expect(tileViewportHeight(6)).toBe(129)
    expect(tilePanelHeight(4)).toBe(tilePanelHeight(6))
    const band = tilePreviewBand()
    expect(band.bottom - band.top).toBeGreaterThanOrEqual(26 + 16)
    expect(tilePanelHeight(6)).toBeLessThanOrEqual(band.top)
  })
})

describe('the skip-a-level row', () => {
  it('is absent from the pause menu unless the assist is on', () => {
    const rows = menuFor('pause', [], {})
    expect(rows.some((row) => row.id === 'skip')).toBe(false)
  })

  it('leads the pause menu when the assist is on', () => {
    const rows = menuFor('pause', [], { assistSkip: true })
    expect(rows[0].id).toBe('skip')
    expect(rows.map((row) => row.id)).toEqual(['skip', 'resume', 'restart', 'settings', 'menu'])
  })

  it('returns to the tile view without restarting the level', () => {
    expect(activate('pause', 'skip')).toEqual({ screen: 'tiles', restart: false, controls: false })
  })
})

describe('the settings screen rows', () => {
  const VIEW = {
    speed: 100,
    invincible: false,
    longEcho: false,
    recharge: false,
    reducedMotion: false,
    rebindAction: 'echo',
    rebindKey: 'C',
    capturing: false,
  }

  it('reads the live values off the labels', () => {
    const rows = settingsRows(VIEW)
    expect(rows.find((row) => row.id === 'speed')?.label).toBe('SPEED 100%')
    expect(rows.find((row) => row.id === 'invincible')?.label).toBe('INVINCIBLE OFF')
    expect(rows.find((row) => row.id === 'longEcho')?.label).toBe('ECHO LIFE NORMAL')
    expect(rows.find((row) => row.id === 'reducedMotion')?.label).toBe('REDUCED MOTION OFF')
  })

  it('shows the capture state on the rebind row and names the key in use', () => {
    const idle = settingsRows(VIEW).find((row) => row.id === 'rebind')
    expect(idle?.label).toBe('REBIND ECHO: C')
    // A moved key shows at once, in the row itself, without opening anything.
    const moved = settingsRows({ ...VIEW, rebindKey: 'V' }).find((row) => row.id === 'rebind')
    expect(moved?.label).toBe('REBIND ECHO: V')
    const other = settingsRows({ ...VIEW, rebindAction: 'jump', rebindKey: 'SPACE' }).find((row) => row.id === 'rebind')
    expect(other?.label).toBe('REBIND JUMP: SPACE')
    const capturing = settingsRows({ ...VIEW, capturing: true }).find((row) => row.id === 'rebind')
    expect(capturing?.label).toBe('PRESS A KEY')
  })

  it('is reachable through menuFor with the settings context', () => {
    const rows = menuFor('settings', [], { settings: VIEW })
    expect(rows.map((row) => row.id)).toEqual([
      'music',
      'effects',
      'speed',
      'invincible',
      'longEcho',
      'recharge',
      'reducedMotion',
      'rebind',
      'reset',
      'controls',
      'back',
    ])
  })
})

describe('the ending screen', () => {
  it('exits to the map, never to RETRY', () => {
    const rows = menuFor('ending')
    expect(rows.map((row) => row.id)).toEqual(['menu'])
    expect(rows.some((row) => row.id === 'retry')).toBe(false)
    // Confirming the only row leaves for the tile view (the map).
    expect(activate('ending', 'menu').screen).toBe('tiles')
    // Back (Esc / pad B) also returns to the map.
    expect(backTarget('ending')).toBe('tiles')
  })

  it('leads with CONTINUE, above MAP, when the next world is open after the Baron', () => {
    const rows = menuFor('ending', [], { next: '2-1' })
    expect(rows.map((row) => row.id)).toEqual(['continue', 'menu'])
    expect(rows.map((row) => row.label)).toEqual(['CONTINUE', 'MAP'])
    expect(rows[0]).toEqual({ id: 'continue', label: 'CONTINUE', level: '2-1' })
    // CONTINUE starts the next world's first level; MAP still leaves for the tile view.
    expect(activate('ending', 'continue')).toEqual({ screen: 'level', restart: true, controls: false })
    expect(activate('ending', 'menu').screen).toBe('tiles')
  })

  it('offers no CONTINUE when the next world is not open in the save', () => {
    expect(menuFor('ending', [], { next: undefined }).map((row) => row.id)).toEqual(['menu'])
  })
})

describe("The Clockmaker's ending screen", () => {
  it('has no rows and goes back to the map: any key skips it, and it ends by itself', () => {
    expect(menuFor('clockending')).toEqual([])
    expect(backTarget('clockending')).toBe('tiles')
  })
})

describe('the level selection SETTINGS entry', () => {
  it('is a plain settings row the pixel font draws, never a tile', () => {
    expect(TILES_SETTINGS_ROW).toEqual({ id: 'settings', label: 'SETTINGS' })
    expect(TILES_SETTINGS_ROW.level).toBeUndefined()
    expect(canActivate(TILES_SETTINGS_ROW)).toBe(true)
    expect(missingGlyphs(TILES_SETTINGS_ROW.label)).toEqual([])
    expect(activate('tiles', TILES_SETTINGS_ROW.id)).toEqual({ screen: 'settings', restart: false, controls: false })
  })

  it('is reachable from the tiles by down or right, and returns to the last set row', () => {
    const rows = tileFocusRows([3, 2], true)
    expect(rows).toEqual([3, 2, 1])
    expect(moveFocus(rows, 4, 'down')).toBe(5)
    expect(moveFocus(rows, 3, 'down')).toBe(5)
    expect(moveFocus(rows, 0, 'down')).toBe(3)
    expect(moveFocus(rows, 4, 'right')).toBe(5)
    expect(moveFocus(rows, 5, 'up')).toBe(3)
    expect(moveFocus(rows, 5, 'left')).toBe(4)
    expect(moveFocus(rows, 5, 'right')).toBe(0)
    // Without the entry the grid is the catalogue's rows alone.
    expect(tileFocusRows([3, 2], false)).toEqual([3, 2])
  })

  it('leaves the settings for the level selection, on BACK and the back key, when opened from there', () => {
    expect(activate('settings', 'back', 'tiles')).toEqual({ screen: 'tiles', restart: false, controls: false })
    expect(activate('settings', 'back', 'pause')).toEqual({ screen: 'pause', restart: false, controls: false })
    expect(backTarget('settings', 'tiles')).toBe('tiles')
    expect(backTarget('settings', 'pause')).toBe('pause')
  })
})

describe('the settings screen footer line', () => {
  const VIEW = {
    speed: 100,
    invincible: false,
    longEcho: false,
    recharge: false,
    reducedMotion: false,
    rebindAction: 'echo',
    rebindKey: 'C',
    capturing: false,
  }
  const rows = settingsRows(VIEW)
  const hintOf = (id: string) => settingsHintFor(rows.find((row) => row.id === id))

  it('names the slider keys on the volume rows', () => {
    expect(hintOf('music')).toBe('< >: VOLUME · ESC / B: BACK')
    expect(hintOf('effects')).toBe('< >: VOLUME · ESC / B: BACK')
    expect(settingsHintFor(undefined)).toBe('< >: VOLUME · ESC / B: BACK')
  })

  it('says how every other row is changed, not only the volume rows', () => {
    expect(hintOf('speed')).toContain('CHANGE')
    expect(hintOf('rebind')).toContain('CHANGE')
    for (const id of ['invincible', 'longEcho', 'recharge', 'reducedMotion']) expect(hintOf(id), id).toContain('CHANGE')
    expect(hintOf('reset')).toContain('RESET')
    expect(hintOf('controls')).toContain('OPEN')
    expect(hintOf('back')).toBe('ESC / B: BACK')
    // The volume line's own wording never leaks onto a row it does not describe.
    for (const id of ['speed', 'rebind', 'invincible', 'reset', 'controls']) expect(hintOf(id), id).not.toContain('VOLUME')
  })

  it('draws every footer line with the pixel font and inside the narrowest panel', () => {
    for (const row of rows) {
      const hint = settingsHintFor(row)
      expect(missingGlyphs(hint), hint).toEqual([])
      expect(textWidth(hint), hint).toBeLessThanOrEqual(220 - 16)
    }
  })

  it('keeps the generic line for a row it does not know, never claiming a toggle', () => {
    const unknown: MenuItem = { id: 'feedback', label: 'FEEDBACK' }
    expect(settingsHintFor(unknown)).toBe('< >: VOLUME · ESC / B: BACK')
  })
})

describe('the FEEDBACK row', () => {
  it('is offered in the pause menu and on the results screen only while a session log records', () => {
    expect(menuFor('pause').some((row) => row.id === 'feedback')).toBe(false)
    expect(menuFor('results').some((row) => row.id === 'feedback')).toBe(false)
    expect(menuFor('pause', [], { feedback: false }).map((row) => row.id)).toEqual(['resume', 'restart', 'settings', 'menu'])
    expect(menuFor('pause', [], { feedback: true }).map((row) => row.id)).toEqual(['resume', 'restart', 'settings', 'menu', 'feedback'])
    expect(menuFor('pause', [], { feedback: true, assistSkip: true }).map((row) => row.id)).toEqual([
      'skip',
      'resume',
      'restart',
      'settings',
      'menu',
      'feedback',
    ])
    expect(menuFor('results', [], { feedback: true }).map((row) => row.label)).toEqual(['RETRY', 'SHARE', 'MENU', 'FEEDBACK'])
    expect(menuFor('results', [], { next: '1-2', feedback: true }).map((row) => row.id)).toEqual([
      'continue',
      'retry',
      'share',
      'menu',
      'feedback',
    ])
    // Other screens never gain the row.
    expect(menuFor('settings', [], { feedback: true, settings: undefined }).some((row) => row.id === 'feedback')).toBe(false)
    expect(menuFor('ending', [], { next: '2-1', feedback: true }).some((row) => row.id === 'feedback')).toBe(false)
  })

  it('opens the note field without leaving the screen', () => {
    expect(activate('pause', 'feedback')).toEqual({ screen: 'pause', restart: false, controls: false })
    expect(activate('results', 'feedback')).toEqual({ screen: 'results', restart: false, controls: false })
  })
})
