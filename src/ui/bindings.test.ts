import { describe, expect, it } from 'vitest'
import { missingGlyphs } from '../render/art/font.ts'
import {
  actionForCode,
  ACTIONS,
  allCodes,
  backCodes,
  bindingsEqual,
  bindRefusal,
  DEFAULT_BINDINGS,
  isHeld,
  keyName,
  nextAction,
  rebind,
  sanitizeBindings,
} from './bindings.ts'

describe('the default bindings', () => {
  it("equals today's codes exactly, so a player who never opens settings plays the same game", () => {
    expect(DEFAULT_BINDINGS).toEqual({
      left: ['ArrowLeft', 'KeyA'],
      right: ['ArrowRight', 'KeyD'],
      jump: ['Space', 'ArrowUp', 'KeyW'],
      up: ['ArrowUp', 'KeyW'],
      down: ['ArrowDown', 'KeyS'],
      spin: ['KeyX'],
      run: ['ShiftLeft', 'ShiftRight'],
      echo: ['KeyC'],
      pause: ['Escape', 'KeyP'],
      controls: ['KeyH'],
    })
  })

  it('covers every action', () => {
    for (const action of ACTIONS) expect(DEFAULT_BINDINGS[action].length).toBeGreaterThan(0)
  })
})

describe('resolving a press to an action', () => {
  it('fires an action from any of its codes', () => {
    expect(isHeld(new Set(['ArrowLeft']), DEFAULT_BINDINGS, 'left')).toBe(true)
    expect(isHeld(new Set(['KeyA']), DEFAULT_BINDINGS, 'left')).toBe(true)
    expect(isHeld(new Set(['KeyD']), DEFAULT_BINDINGS, 'left')).toBe(false)
  })

  it('maps a code back to its action', () => {
    expect(actionForCode(DEFAULT_BINDINGS, 'KeyC')).toBe('echo')
    // ArrowUp is both jump and up: the jump press edge still wins the code, as it always did.
    expect(actionForCode(DEFAULT_BINDINGS, 'ArrowUp')).toBe('jump')
    expect(actionForCode(DEFAULT_BINDINGS, 'ArrowDown')).toBe('down')
    expect(actionForCode(DEFAULT_BINDINGS, 'Escape')).toBe('pause')
    expect(actionForCode(DEFAULT_BINDINGS, 'KeyQ')).toBeNull()
  })

  it('treats pause and the pad B as back', () => {
    const back = backCodes(DEFAULT_BINDINGS)
    expect(back.has('Escape')).toBe(true)
    expect(back.has('KeyP')).toBe(true)
    expect(back.has('KeyX')).toBe(true)
    expect(back.has('Space')).toBe(false)
  })
})

describe('rebinding', () => {
  it('moves an action to a new key and frees the old one', () => {
    const bound = rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ'])
    expect(isHeld(new Set(['KeyQ']), bound, 'echo')).toBe(true)
    expect(isHeld(new Set(['KeyC']), bound, 'echo')).toBe(false)
    // Every other action is untouched.
    expect(bound.jump).toEqual(DEFAULT_BINDINGS.jump)
  })

  it('refuses an empty list, so an action can never become unusable', () => {
    expect(rebind(DEFAULT_BINDINGS, 'echo', [])).toBe(DEFAULT_BINDINGS)
  })

  it('returns a fresh table that compares by value', () => {
    const bound = rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ'])
    expect(bound).not.toBe(DEFAULT_BINDINGS)
    expect(bindingsEqual(bound, DEFAULT_BINDINGS)).toBe(false)
    expect(bindingsEqual(DEFAULT_BINDINGS, DEFAULT_BINDINGS)).toBe(true)
  })

  it('takes the rebound code out of up and down, except that up may share jump', () => {
    // Jump on S must not leave S on down (a down press would otherwise drop off the net too).
    const jumpS = rebind(DEFAULT_BINDINGS, 'jump', ['KeyS'])
    expect(jumpS.down).toEqual(['ArrowDown'])
    expect(jumpS.up).toEqual(['ArrowUp', 'KeyW'])
    // Run on W must not leave W on up (holding run would grab a net).
    const runW = rebind(DEFAULT_BINDINGS, 'run', ['KeyW'])
    expect(runW.up).toEqual(['ArrowUp'])
    expect(runW.down).toEqual(['ArrowDown', 'KeyS'])
    // Up may share jump's keys: binding up to Space leaves jump alone.
    const upSpace = rebind(DEFAULT_BINDINGS, 'up', ['Space'])
    expect(upSpace.jump).toEqual(DEFAULT_BINDINGS.jump)
    expect(upSpace.down).toEqual(['ArrowDown', 'KeyS'])
    // Down on Space takes it out of up; jump keeps Space.
    const downSpace = rebind(DEFAULT_BINDINGS, 'down', ['Space'])
    expect(downSpace.up).toEqual(['ArrowUp', 'KeyW'])
    expect(downSpace.jump).toEqual(DEFAULT_BINDINGS.jump)
    // And the rule survives a save/reload: the stored table sanitizes to the same keys, no default
    // sneaking back in on the action the code was taken from.
    const reloaded = sanitizeBindings(JSON.parse(JSON.stringify(jumpS)))
    expect(reloaded.down).toEqual(['ArrowDown'])
    expect(reloaded.up).toEqual(['ArrowUp', 'KeyW'])
    // Run on W leaves W on jump as well, a clash the capture now refuses; an old save holding it
    // is repaired: Run goes back to its defaults, and Up keeps the ['ArrowUp'] it stored.
    expect(sanitizeBindings(JSON.parse(JSON.stringify(runW)))).toEqual({ ...DEFAULT_BINDINGS, up: ['ArrowUp'] })
  })

  it('refuses a key another action already owns, and the shell’s fixed keys', () => {
    // D moves right: binding Echo to it would leave D meaning right, so the capture refuses it.
    expect(bindRefusal(DEFAULT_BINDINGS, 'echo', 'KeyD')).toBe('taken')
    expect(bindRefusal(DEFAULT_BINDINGS, 'echo', 'ArrowRight')).toBe('taken')
    expect(bindRefusal(DEFAULT_BINDINGS, 'right', 'KeyC')).toBe('taken')
    // The shell's fixed keys are refused for every action: R restarts, F fullscreen, H controls, E export,
    // Enter confirms menus, the backtick opens the debug overlay.
    for (const code of ['KeyR', 'KeyF', 'KeyE', 'KeyH', 'Enter', 'Backquote', 'PadUp', 'PadDown']) {
      expect(bindRefusal(DEFAULT_BINDINGS, 'echo', code), code).toBe('reserved')
    }
    // A free key is accepted, and a key the action already has is a no-op rather than a refusal.
    expect(bindRefusal(DEFAULT_BINDINGS, 'echo', 'KeyQ')).toBeNull()
    expect(bindRefusal(DEFAULT_BINDINGS, 'echo', 'KeyC')).toBeNull()
  })

  it('keeps the intended jump/up sharing', () => {
    // ArrowUp and KeyW are jump and up at once: either action may keep or take the shared keys.
    expect(bindRefusal(DEFAULT_BINDINGS, 'jump', 'ArrowUp')).toBeNull()
    expect(bindRefusal(DEFAULT_BINDINGS, 'up', 'ArrowUp')).toBeNull()
    expect(bindRefusal(DEFAULT_BINDINGS, 'up', 'Space')).toBeNull()
    expect(bindRefusal(DEFAULT_BINDINGS, 'jump', 'KeyW')).toBeNull()
    // Sharing with any other action is still refused.
    expect(bindRefusal(DEFAULT_BINDINGS, 'run', 'Space')).toBe('taken')
    expect(bindRefusal(DEFAULT_BINDINGS, 'down', 'ArrowUp')).toBe('taken')
  })

  it('cycles through every action and wraps, so the rebind row reaches them all', () => {
    let action = ACTIONS[0]
    const seen = new Set<string>()
    for (let i = 0; i < ACTIONS.length; i++) {
      seen.add(action)
      action = nextAction(action)
    }
    expect(seen.size).toBe(ACTIONS.length)
    expect(action).toBe(ACTIONS[0])
  })
})

describe('sanitizing stored bindings', () => {
  it('falls back to the defaults for a malformed field, keeping the good ones', () => {
    const bound = sanitizeBindings({ echo: ['KeyQ'], jump: 'nope', left: [] })
    expect(bound.echo).toEqual(['KeyQ'])
    expect(bound.jump).toEqual(DEFAULT_BINDINGS.jump)
    expect(bound.left).toEqual(DEFAULT_BINDINGS.left)
  })

  it('falls back entirely for a non-object', () => {
    expect(sanitizeBindings(null)).toEqual(DEFAULT_BINDINGS)
    expect(sanitizeBindings('loud')).toEqual(DEFAULT_BINDINGS)
    expect(sanitizeBindings({})).toEqual(DEFAULT_BINDINGS)
  })

  it('gives older saved settings up/down defaults only for keys no other action uses', () => {
    const older = Object.fromEntries(Object.entries(DEFAULT_BINDINGS).filter(([a]) => a !== 'up' && a !== 'down'))
    // Jump using a vertical key: down never takes a key jump is using; up may share jump's keys.
    const jumpKeyS = sanitizeBindings({ ...older, jump: ['KeyS'] })
    expect(jumpKeyS.down).toEqual(['ArrowDown'])
    expect(jumpKeyS.up).toEqual(['ArrowUp', 'KeyW'])
    const jumpArrowDown = sanitizeBindings({ ...older, jump: ['ArrowDown'] })
    expect(jumpArrowDown.down).toEqual(['KeyS'])
    // Another action on an up key: up drops that key and keeps the rest (jump on its own key, so
    // no clash with jump's shared keys).
    expect(sanitizeBindings({ ...older, jump: ['KeyJ'], run: ['KeyW'] }).up).toEqual(['ArrowUp'])
    expect(sanitizeBindings({ ...older, echo: ['KeyS'] }).down).toEqual(['ArrowDown'])
    expect(sanitizeBindings({ ...older, jump: ['KeyJ'], left: ['ArrowUp'] }).up).toEqual(['KeyW'])
    // A table that already stores up/down keeps exactly what it stored.
    const stored = sanitizeBindings({ ...older, up: ['KeyU'], down: ['KeyJ'] })
    expect(stored.up).toEqual(['KeyU'])
    expect(stored.down).toEqual(['KeyJ'])
  })

  it('repairs a stored clash: the clashing action gets its default key back', () => {
    // Jump on F (reserved) → Jump back to its default; the other stored settings stay.
    const jumpF = sanitizeBindings({ ...DEFAULT_BINDINGS, jump: ['KeyF'], echo: ['KeyQ'] })
    expect(jumpF.jump).toEqual(DEFAULT_BINDINGS.jump)
    expect(jumpF.echo).toEqual(['KeyQ'])
    // Echo on D (Right's key) → Echo back to its default; Right stays.
    const echoD = sanitizeBindings({ ...DEFAULT_BINDINGS, echo: ['KeyD'] })
    expect(echoD.echo).toEqual(['KeyC'])
    expect(echoD.right).toEqual(DEFAULT_BINDINGS.right)
    // Enter and the backtick are reserved too.
    expect(sanitizeBindings({ ...DEFAULT_BINDINGS, pause: ['Enter'] }).pause).toEqual(DEFAULT_BINDINGS.pause)
    expect(sanitizeBindings({ ...DEFAULT_BINDINGS, echo: ['Backquote'] }).echo).toEqual(DEFAULT_BINDINGS.echo)
  })

  it('repairs only the actions in a clash and keeps the player’s other keys', () => {
    // Jump on F is reserved and takes its default Space back; Pause holds Space, so Pause gives way
    // to its own default. Echo stays on Q.
    const clash = sanitizeBindings({ ...DEFAULT_BINDINGS, jump: ['KeyF'], pause: ['Space'], echo: ['KeyQ'] })
    expect(clash).toEqual({ ...DEFAULT_BINDINGS, echo: ['KeyQ'] })
    // Pause on Space alone (the clash an older build accepted) is repaired to Pause's default; Jump
    // keeps Space and Echo stays on Q.
    const pauseSpace = sanitizeBindings({ ...DEFAULT_BINDINGS, pause: ['Space'], echo: ['KeyQ'] })
    expect(pauseSpace).toEqual({ ...DEFAULT_BINDINGS, echo: ['KeyQ'] })
    // Two stored actions on one key: the later in the table gives way; when its default is the key
    // the other holds (Echo's default is C), the other action takes its own default instead.
    const bothStored = sanitizeBindings({ ...DEFAULT_BINDINGS, right: ['KeyC'], echo: ['KeyC'], jump: ['KeyJ'] })
    expect(bothStored.right).toEqual(DEFAULT_BINDINGS.right)
    expect(bothStored.echo).toEqual(DEFAULT_BINDINGS.echo)
    expect(bothStored.jump).toEqual(['KeyJ'])
    // A stored action on another action's key: the stored one gives way, the default one keeps its key.
    const leftOnC = sanitizeBindings({ ...DEFAULT_BINDINGS, left: ['KeyC'], jump: ['KeyJ'] })
    expect(leftOnC.left).toEqual(DEFAULT_BINDINGS.left)
    expect(leftOnC.echo).toEqual(DEFAULT_BINDINGS.echo)
    expect(leftOnC.jump).toEqual(['KeyJ'])
  })

  it('leaves a stored setting without a clash unchanged', () => {
    const custom = { ...DEFAULT_BINDINGS, echo: ['KeyQ'], jump: ['KeyJ'], pause: ['KeyP'] }
    expect(sanitizeBindings(JSON.parse(JSON.stringify(custom)))).toEqual(custom)
    // The defaults themselves pass unchanged, including Controls' fixed H and Jump/Up's sharing.
    expect(sanitizeBindings(DEFAULT_BINDINGS)).toEqual(DEFAULT_BINDINGS)
  })

  it('collects every bound code for the game-key gate', () => {
    const codes = allCodes(DEFAULT_BINDINGS)
    expect(codes.has('Space')).toBe(true)
    expect(codes.has('KeyC')).toBe(true)
    expect(codes.has('KeyQ')).toBe(false)
  })

  it('names a key the way its keycap does, in characters the overlay font can draw', () => {
    expect(keyName('KeyC')).toBe('C')
    expect(keyName('Digit4')).toBe('4')
    expect(keyName('Space')).toBe('SPACE')
    for (const codes of Object.values(DEFAULT_BINDINGS)) for (const code of codes) expect(missingGlyphs(keyName(code))).toEqual([])
  })

  it('names the usual long keys short, and still refuses a key by its code, not by its name', () => {
    for (const [code, name] of [
      ['ControlLeft', 'CTRL'],
      ['ControlRight', 'CTRL'],
      ['AltLeft', 'ALT'],
      ['AltRight', 'ALT'],
      ['MetaLeft', 'CMD'],
      ['MetaRight', 'CMD'],
      ['ContextMenu', 'MENU'],
      ['NumpadEnter', 'NUM ENT'],
    ] as const) {
      expect(keyName(code), code).toBe(name)
      expect(missingGlyphs(name), `${code} draws`).toEqual([])
    }
    // Two different keys that share a short name (ControlLeft and ControlRight are both CTRL) are still two
    // keys: the settings refuse a key another action owns by its code, so the other side of the pair stays
    // free beside it — the refusal never treats two keys as one because they read alike.
    const onRun = rebind(DEFAULT_BINDINGS, 'run', ['ControlLeft'])
    expect(bindRefusal(onRun, 'jump', 'ControlLeft'), 'the same key is taken').toBe('taken')
    expect(bindRefusal(onRun, 'jump', 'ControlRight'), 'the other CTRL key is free').toBeNull()
    const onJump = rebind(DEFAULT_BINDINGS, 'jump', ['AltRight'])
    expect(bindRefusal(onJump, 'echo', 'AltLeft'), 'the other ALT key is free').toBeNull()
    expect(bindRefusal(onJump, 'echo', 'AltRight'), 'the same key is taken').toBe('taken')
  })
})
