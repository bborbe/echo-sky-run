import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEFAULT_BINDINGS, rebind, type Bindings } from './bindings.ts'
import { PAD, PAD_CONFIRM, padCodes, padJumpCode, type PadSnapshot } from './gamepad.ts'
import { routeKeyDown, type KeyRoute, type KeyRouteState } from './key-route.ts'
import { createHeldKeys, pressKey, readLevelInput, releaseKey, type HeldKeys, type KeyEdge } from './level-input.ts'

// One pad press is one keydown, and that keydown is routed once: the press that starts a level,
// resumes from pause, closes the controls card or fills a rebind row is never ALSO a game press.

function pad(buttons: number[]): PadSnapshot {
  return {
    axes: [0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })),
  }
}

interface Outcome {
  readonly routes: KeyRoute[]
  readonly edge: KeyEdge
  readonly held: HeldKeys
}

/**
 * Press the pad's A button once and route every keydown it dispatches, performing the shell's own
 * state changes between events (dismissing the card, leaving a capture row, confirming a menu that
 * opens the level) so a leaked second event would land on the new screen exactly as in the browser.
 */
function pressA(bindings: Bindings, start: KeyRouteState): Outcome {
  const snapshot = pad([PAD.A])
  const codes = padCodes(snapshot, bindings)
  const jumpCode = padJumpCode(snapshot, bindings)
  const held = createHeldKeys()
  const edge: KeyEdge = { jump: false, echo: false }
  const routes: KeyRoute[] = []
  let state = start
  for (const code of codes) {
    const route = routeKeyDown(state, code, { dedicatedJump: code === jumpCode })
    routes.push(route)
    if (route.kind === 'dismiss-controls') state = { ...state, controlsVisible: false }
    if (route.kind === 'capture') state = { ...state, capturing: false }
    if (route.kind === 'menu' && state.screen !== 'level') state = { ...state, screen: 'level' }
    if (route.kind === 'game') pressKey(held, edge, bindings, route.code, route.dedicatedJump, 'pad')
  }
  return { routes, edge, held }
}

const IN_LEVEL: KeyRouteState = {
  screen: 'level',
  controlsVisible: false,
  capturing: false,
  bindings: DEFAULT_BINDINGS,
  deathRecorder: false,
}

describe('one pad A press is one keydown, routed once', () => {
  it('dispatches exactly one key code for A', () => {
    expect(padCodes(pad([PAD.A]))).toEqual(['Space'])
    expect(padCodes(pad([PAD.A]))).toHaveLength(1)
    expect(padJumpCode(pad([PAD.A]))).toBe('Space')
  })

  it('starting a level with A starts it and latches no jump', () => {
    const out = pressA(DEFAULT_BINDINGS, { ...IN_LEVEL, screen: 'tiles' })
    expect(out.routes).toHaveLength(1)
    expect(out.routes[0]).toEqual({ kind: 'menu', code: PAD_CONFIRM })
    expect(out.edge.jump).toBe(false)
    expect(out.held.size).toBe(0)
  })

  it('resuming from pause with A resumes and latches no jump', () => {
    const out = pressA(DEFAULT_BINDINGS, { ...IN_LEVEL, screen: 'pause' })
    expect(out.routes).toEqual([{ kind: 'menu', code: PAD_CONFIRM }])
    expect(out.edge.jump).toBe(false)
    expect(out.held.size).toBe(0)
  })

  it('confirms a menu with A after Jump is rebound away from its old key', () => {
    const rebound = rebind(DEFAULT_BINDINGS, 'jump', ['KeyQ'])
    for (const screen of ['tiles', 'pause', 'results'] as const) {
      const out = pressA(rebound, { ...IN_LEVEL, bindings: rebound, screen })
      expect(out.routes, screen).toEqual([{ kind: 'menu', code: PAD_CONFIRM }])
      expect(out.edge.jump, screen).toBe(false)
      expect(out.held.size, screen).toBe(0)
    }
    // In play the same pad A still jumps through the rebound key.
    const playing = pressA(rebound, { ...IN_LEVEL, bindings: rebound })
    expect(playing.routes).toEqual([{ kind: 'game', code: 'KeyQ', dedicatedJump: true }])
    expect(playing.edge.jump).toBe(true)
  })

  it('closing the controls card with A in a level only dismisses the card', () => {
    const out = pressA(DEFAULT_BINDINGS, { ...IN_LEVEL, controlsVisible: true })
    expect(out.routes).toEqual([{ kind: 'dismiss-controls' }])
    expect(out.edge.jump).toBe(false)
    expect(out.held.size).toBe(0)
  })

  it('the rebind capture row takes A as one capture press and nothing else', () => {
    const out = pressA(DEFAULT_BINDINGS, { ...IN_LEVEL, screen: 'settings', capturing: true })
    expect(out.routes).toEqual([{ kind: 'capture', code: 'Space' }])
    expect(out.edge.jump).toBe(false)
    expect(out.held.size).toBe(0)
  })

  it('in the level A is a game press: a dedicated jump, never shared with up', () => {
    const out = pressA(DEFAULT_BINDINGS, IN_LEVEL)
    expect(out.routes).toEqual([{ kind: 'game', code: 'Space', dedicatedJump: true }])
    expect(out.edge.jump).toBe(true)
    expect(out.edge.jumpShared).toBe(false)
  })

  it('A stays a dedicated jump when jump is bound only to ArrowUp or up is rebound to Space', () => {
    const jumpOnlyUp = rebind(DEFAULT_BINDINGS, 'jump', ['ArrowUp'])
    const upSpace = rebind(DEFAULT_BINDINGS, 'up', ['Space'])
    for (const bindings of [jumpOnlyUp, upSpace]) {
      const out = pressA(bindings, { ...IN_LEVEL, bindings })
      expect(out.routes).toHaveLength(1)
      expect(out.routes[0]).toMatchObject({ kind: 'game', dedicatedJump: true })
      expect(out.edge.jumpShared).toBe(false)
      // While climbing, that press is a jump off with no direction held.
      expect(readLevelInput(out.held, bindings, out.edge, true).jumpPressed).toBe(true)
    }
  })

  it('a repeated game key is swallowed without latching a press', () => {
    const state = { ...IN_LEVEL }
    expect(routeKeyDown(state, 'ArrowUp', { repeat: true, dedicatedJump: false })).toEqual({ kind: 'repeat' })
    expect(routeKeyDown(state, 'ArrowUp', { repeat: false, dedicatedJump: false })).toMatchObject({ kind: 'game' })
    // A modified or unknown key is not a game key at all.
    expect(routeKeyDown(state, 'KeyZ')).toEqual({ kind: 'ignore' })
  })
})

describe('cancelling a waiting rebind row', () => {
  const CAPTURING: KeyRouteState = { ...IN_LEVEL, screen: 'settings', capturing: true }

  it('Escape on the keyboard and B or Start on the pad cancel, whatever they are bound to', () => {
    expect(routeKeyDown(CAPTURING, 'Escape')).toEqual({ kind: 'cancel-capture' })
    // Pad B and Start send the spin and pause codes, even after those actions are rebound.
    const rebound = rebind(rebind(DEFAULT_BINDINGS, 'spin', ['KeyQ']), 'pause', ['KeyP'])
    expect(routeKeyDown({ ...CAPTURING, bindings: rebound }, 'KeyQ', { pad: true })).toEqual({ kind: 'cancel-capture' })
    expect(routeKeyDown({ ...CAPTURING, bindings: rebound }, 'KeyP', { pad: true })).toEqual({ kind: 'cancel-capture' })
    // A keyboard press of those same codes is the new key, not a cancel.
    expect(routeKeyDown({ ...CAPTURING, bindings: rebound }, 'KeyP')).toEqual({ kind: 'capture', code: 'KeyP' })
    expect(routeKeyDown(CAPTURING, 'KeyQ')).toEqual({ kind: 'capture', code: 'KeyQ' })
    // The pad's A is still a capture press, not a cancel.
    expect(routeKeyDown(CAPTURING, 'Space', { pad: true, dedicatedJump: true })).toEqual({ kind: 'capture', code: 'Space' })
    // A repeat is swallowed, never a cancel.
    expect(routeKeyDown(CAPTURING, 'Escape', { repeat: true })).toEqual({ kind: 'repeat' })
  })
})

describe('holding A gives the full held jump height', () => {
  const FLOOR = parseLevel(['.........F', '..........', '..........', '..........', '..........', '..S.......', '##########'])

  /** Peak rise of a jump from the floor with `jumpFrames` frames of jump held, through the real step. */
  function rise(jumpFrames: number, padDriven: boolean): number {
    const sim = createSim(FLOOR)
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    const bindings = DEFAULT_BINDINGS
    let startY = 0
    let minY = Infinity
    for (let f = 0; f < 80; f++) {
      if (f === 4) startY = sim.player.y
      if (padDriven) {
        const snapshot = f >= 4 && f < 4 + jumpFrames ? pad([PAD.A]) : pad([])
        const codes = new Set(padCodes(snapshot, bindings))
        const jumpCode = padJumpCode(snapshot, bindings)
        for (const code of codes) if (!held.has(code)) pressKey(held, edge, bindings, code, code === jumpCode, 'pad')
        for (const code of [...held]) if (!codes.has(code)) held.delete(code, 'pad')
      } else {
        if (f === 4) pressKey(held, edge, bindings, 'Space')
        else if (f === 4 + jumpFrames) held.delete('Space')
      }
      stepSim(sim, readLevelInput(held, bindings, edge))
      edge.jump = false
      edge.echo = false
      if (f >= 4) minY = Math.min(minY, sim.player.y)
    }
    return startY - minY
  }

  it('pad A held rises the same as Space held, and higher than a tap', () => {
    const padHeld = rise(60, true)
    const keyHeld = rise(60, false)
    const padTap = rise(1, true)
    expect(padHeld).toBeCloseTo(keyHeld, 5)
    expect(padHeld).toBeGreaterThan(padTap + 5)
  })
})

describe('a key during a boss entrance', () => {
  const ENTRANCE: KeyRouteState = { ...IN_LEVEL, entrance: true }

  it('skips it, whatever key it is', () => {
    for (const code of ['Space', 'KeyC', 'KeyH', 'KeyQ', 'Escape', 'ArrowLeft']) {
      expect(routeKeyDown(ENTRANCE, code), code).toEqual({ kind: 'skip-entrance' })
    }
  })

  it('goes to the open controls card first, and only the next one skips', () => {
    expect(routeKeyDown({ ...ENTRANCE, controlsVisible: true }, 'Space')).toEqual({ kind: 'dismiss-controls' })
    expect(routeKeyDown({ ...ENTRANCE, controlsVisible: false }, 'Space')).toEqual({ kind: 'skip-entrance' })
  })

  it('is not skipped by the repeats of a key still held, only by a fresh press', () => {
    // Space closes the card and stays down: the browser goes on sending it.
    expect(routeKeyDown({ ...ENTRANCE, controlsVisible: true }, 'Space')).toEqual({ kind: 'dismiss-controls' })
    for (const code of ['Space', 'KeyQ', 'KeyH']) {
      expect(routeKeyDown(ENTRANCE, code, { repeat: true }), code).toEqual({ kind: 'repeat' })
    }
    expect(routeKeyDown(ENTRANCE, 'ArrowRight', { repeat: false })).toEqual({ kind: 'skip-entrance' })
  })

  it('goes to a waiting rebind row and to a menu before the entrance', () => {
    expect(routeKeyDown({ ...ENTRANCE, capturing: true }, 'KeyQ')).toEqual({ kind: 'capture', code: 'KeyQ' })
    expect(routeKeyDown({ ...ENTRANCE, screen: 'pause' }, 'Space')).toEqual({ kind: 'menu', code: 'Space' })
  })
})

describe('a key while a beaten boss falls', () => {
  const FALL: KeyRouteState = { ...IN_LEVEL, fall: true }

  it('shortens the fall, whatever key it is, and only as a fresh press', () => {
    for (const code of ['Space', 'KeyC', 'KeyQ', 'KeyR', 'Escape', 'ArrowLeft']) {
      expect(routeKeyDown(FALL, code), code).toEqual({ kind: 'skip-fall' })
    }
    // Still held from the winning jump.
    expect(routeKeyDown(FALL, 'Space', { repeat: true })).toEqual({ kind: 'repeat' })
    // Without a fall the same key is Pip's again.
    expect(routeKeyDown(IN_LEVEL, 'Space').kind).toBe('game')
  })
})

describe('Escape that leaves fullscreen', () => {
  it('does nothing else: it skips no entrance and shortens no fall', () => {
    const leaving = { escapeLeavesFullscreen: true }
    expect(routeKeyDown({ ...IN_LEVEL, entrance: true }, 'Escape', leaving)).toEqual({ kind: 'ignore' })
    expect(routeKeyDown({ ...IN_LEVEL, fall: true }, 'Escape', leaving)).toEqual({ kind: 'ignore' })
    // Not in fullscreen the same key does skip.
    expect(routeKeyDown({ ...IN_LEVEL, entrance: true }, 'Escape')).toEqual({ kind: 'skip-entrance' })
  })
})

describe("The Clockmaker's ending screen", () => {
  const base: KeyRouteState = { screen: 'clockending', controlsVisible: false, capturing: false, bindings: DEFAULT_BINDINGS, deathRecorder: true }

  it('routes any key as the skip, before the controls, fullscreen or export keys', () => {
    for (const code of ['Space', 'Enter', 'KeyH', 'KeyF', 'KeyE', 'Escape', 'ArrowRight', 'KeyW']) {
      expect(routeKeyDown(base, code), code).toEqual({ kind: 'skip-ending' })
    }
    // The jump key held through the last hit neither skips it nor starts the tile that is chosen after it.
    expect(routeKeyDown(base, 'Space', { repeat: true })).toEqual({ kind: 'repeat' })
  })

  it('opens the pause menu once while its key is held', () => {
    for (const code of ['Escape', 'KeyP']) {
      expect(routeKeyDown({ ...base, screen: 'level' }, code), code).toEqual({ kind: 'pause' })
      expect(routeKeyDown({ ...base, screen: 'level' }, code, { repeat: true }), code).toEqual({ kind: 'repeat' })
    }
  })

  it('confirms a menu row or goes back only on a fresh press, while a held arrow moves on', () => {
    const tiles: KeyRouteState = { ...base, screen: 'tiles' }
    for (const code of ['Space', 'Enter', 'KeyK', 'Escape', 'KeyP', 'KeyX']) {
      expect(routeKeyDown(tiles, code, { repeat: true }), code).toEqual({ kind: 'repeat' })
      expect(routeKeyDown(tiles, code), code).toEqual({ kind: 'menu', code })
    }
    expect(routeKeyDown(tiles, 'ArrowRight', { repeat: true })).toEqual({ kind: 'menu', code: 'ArrowRight' })
  })

  it('still lets the controls card and a rebind row take their press first', () => {
    expect(routeKeyDown({ ...base, controlsVisible: true }, 'Space')).toEqual({ kind: 'dismiss-controls' })
    expect(routeKeyDown({ ...base, capturing: true }, 'KeyK')).toEqual({ kind: 'capture', code: 'KeyK' })
    expect(routeKeyDown({ ...base, capturing: true }, 'Space', { repeat: true })).toEqual({ kind: 'repeat' })
  })
})

describe('Esc is a fixed menu key on the level selection and the settings opened from it', () => {
  // Pause and Spin rebound away from Escape: backCodes no longer holds it.
  const rebound = rebind(rebind(DEFAULT_BINDINGS, 'pause', ['KeyU']), 'spin', ['KeyI'])
  const tiles: KeyRouteState = { screen: 'tiles', controlsVisible: false, capturing: false, bindings: rebound, deathRecorder: false }

  it('reaches the menu fresh and is swallowed while held, whatever Pause and Spin are bound to', () => {
    expect(routeKeyDown(tiles, 'Escape')).toEqual({ kind: 'menu', code: 'Escape' })
    expect(routeKeyDown(tiles, 'Escape', { repeat: true })).toEqual({ kind: 'repeat' })
  })

  it('reaches the menu in the settings opened from the level selection too, and is swallowed while held', () => {
    const settings: KeyRouteState = { ...tiles, screen: 'settings', settingsOrigin: 'tiles' }
    expect(routeKeyDown(settings, 'Escape')).toEqual({ kind: 'menu', code: 'Escape' })
    expect(routeKeyDown(settings, 'Escape', { repeat: true })).toEqual({ kind: 'repeat' })
  })

  it('keeps the rebind capture and fullscreen handling first', () => {
    expect(routeKeyDown({ ...tiles, screen: 'settings', settingsOrigin: 'tiles', capturing: true }, 'Escape')).toEqual({ kind: 'cancel-capture' })
    expect(routeKeyDown(tiles, 'Escape', { escapeLeavesFullscreen: true })).toEqual({ kind: 'ignore' })
  })
})

describe('holding H does not toggle the controls card', () => {
  it('opens it on the fresh press and keeps it open through the auto-repeats', () => {
    const closed: KeyRouteState = { ...IN_LEVEL, controlsVisible: false }
    const open: KeyRouteState = { ...IN_LEVEL, controlsVisible: true }
    expect(routeKeyDown(closed, 'KeyH')).toEqual({ kind: 'controls' })
    // The browser repeats the held H: every repeat is swallowed, so the card stays up.
    for (let i = 0; i < 3; i++) expect(routeKeyDown(open, 'KeyH', { repeat: true })).toEqual({ kind: 'repeat' })
    expect(routeKeyDown(closed, 'KeyH', { repeat: true })).toEqual({ kind: 'repeat' })
    // Only a fresh press closes it again.
    expect(routeKeyDown(open, 'KeyH', { repeat: false })).toEqual({ kind: 'dismiss-controls' })
  })
})

describe('held keys keep their input source', () => {
  it('keeps a keyboard direction down when the pad unplugs, in both release orders', () => {
    const edge: KeyEdge = { jump: false, echo: false }
    // Keyboard holds ArrowRight and the pad stick holds the same code.
    const held = createHeldKeys()
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowRight', false, 'keyboard')
    pressKey(held, edge, DEFAULT_BINDINGS, 'ArrowRight', false, 'pad')
    expect(readLevelInput(held, DEFAULT_BINDINGS, edge).right).toBe(true)

    // Pad disconnects first: the keyboard's hold stays.
    releaseKey(held, 'ArrowRight', 'pad')
    expect(readLevelInput(held, DEFAULT_BINDINGS, edge).right).toBe(true)
    releaseKey(held, 'ArrowRight', 'keyboard')
    expect(readLevelInput(held, DEFAULT_BINDINGS, edge).right).toBe(false)

    // The other order: the keyboard comes up first, the pad still holds the direction.
    const other = createHeldKeys()
    pressKey(other, edge, DEFAULT_BINDINGS, 'ArrowRight', false, 'keyboard')
    pressKey(other, edge, DEFAULT_BINDINGS, 'ArrowRight', false, 'pad')
    releaseKey(other, 'ArrowRight', 'keyboard')
    expect(readLevelInput(other, DEFAULT_BINDINGS, edge).right).toBe(true)
    releaseKey(other, 'ArrowRight', 'pad')
    expect(readLevelInput(other, DEFAULT_BINDINGS, edge).right).toBe(false)
  })

  it('releases a key only for its own source, for a jump and an Echo too', () => {
    const held = createHeldKeys()
    const edge: KeyEdge = { jump: false, echo: false }
    pressKey(held, edge, DEFAULT_BINDINGS, 'KeyC', false, 'keyboard')
    pressKey(held, edge, DEFAULT_BINDINGS, 'KeyC', false, 'pad')
    expect(readLevelInput(held, DEFAULT_BINDINGS, edge).echoPressed).toBe(true)
    releaseKey(held, 'KeyC', 'keyboard')
    expect(held.has('KeyC')).toBe(true)
    releaseKey(held, 'KeyC', 'pad')
    expect(held.has('KeyC')).toBe(false)
    expect(held.size).toBe(0)
  })
})

describe('the Controls key the player moved still opens the card', () => {
  it('opens the controls card from the bound key and from pad SELECT, not only H', () => {
    const moved = rebind(DEFAULT_BINDINGS, 'controls', ['KeyQ'])
    const state = { ...IN_LEVEL, bindings: moved }
    expect(routeKeyDown(state, 'KeyQ')).toEqual({ kind: 'controls' })
    expect(routeKeyDown(state, 'KeyH')).toEqual({ kind: 'controls' })
    expect(padCodes(pad([PAD.SELECT]), moved)).toEqual(['KeyQ'])
    expect(routeKeyDown(state, padCodes(pad([PAD.SELECT]), moved)[0]!)).toEqual({ kind: 'controls' })
  })

  it('outside a level the fixed menu keys go first, the Controls key second', () => {
    const onTiles = { ...IN_LEVEL, screen: 'tiles' as const }
    // Controls bound to K (a menu confirm key): the fixed menu key wins.
    const k = { ...onTiles, bindings: rebind(DEFAULT_BINDINGS, 'controls', ['KeyK']) }
    expect(routeKeyDown(k, 'KeyK')).toEqual({ kind: 'menu', code: 'KeyK' })
    // Controls bound to Space: Space still confirms menus.
    const space = { ...onTiles, bindings: rebind(DEFAULT_BINDINGS, 'controls', ['Space']) }
    expect(routeKeyDown(space, 'Space')).toEqual({ kind: 'menu', code: 'Space' })
    // Controls bound to an arrow: the arrow still moves the menu selection, never opens the card.
    const arrow = { ...onTiles, bindings: rebind(DEFAULT_BINDINGS, 'controls', ['ArrowDown']) }
    expect(routeKeyDown(arrow, 'ArrowDown')).toEqual({ kind: 'menu', code: 'ArrowDown' })
    const left = { ...onTiles, bindings: rebind(DEFAULT_BINDINGS, 'controls', ['ArrowLeft']) }
    expect(routeKeyDown(left, 'ArrowLeft')).toEqual({ kind: 'menu', code: 'ArrowLeft' })
    // A held arrow keeps moving the menu, never opens the card.
    expect(routeKeyDown(arrow, 'ArrowDown', { repeat: true })).toEqual({ kind: 'menu', code: 'ArrowDown' })
    // A Controls key that is no fixed menu key opens the card on the tile screen.
    const q = { ...onTiles, bindings: rebind(DEFAULT_BINDINGS, 'controls', ['KeyQ']) }
    expect(routeKeyDown(q, 'KeyQ')).toEqual({ kind: 'controls' })
  })
})
