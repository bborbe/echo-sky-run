// The key names every text shows are the keys the player really set: the controls card, the level
// hints, the settings footer and the refusal bubble; with the default bindings every line stays
// exactly as it was, and a keyboard layout letter (German KeyY -> Z) is shown when the browser gives it.
import { afterEach, describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { LEVEL_META as TEST_2_3_META } from '../levels/test/test-2-3.level.ts'
import { Juice, echoRefusedText, type StepFacts } from '../render/juice.ts'
import { clearKeyLayout, DEFAULT_BINDINGS, keyName, loadKeyLayout, noteKeyLetter, rebind } from './bindings.ts'
import { ECHO_HINT, echoHint } from './controls-card.ts'
import { hintNames, renderHint } from './hint-text.ts'
import { controlsRowKeys, LEVEL_MOVES, moveRowKeys, moveRows, movesOfLevel } from './level-moves.ts'
import { settingsHintFor } from './screens.ts'

afterEach(() => clearKeyLayout())

describe('the keyboard layout letter', () => {
  it('shows the letter a captured key press produced, and reads the layout map when offered', async () => {
    expect(keyName('KeyY')).toBe('Y')
    expect(keyName('KeyZ')).toBe('Z')
    noteKeyLetter('KeyY', 'z')
    noteKeyLetter('KeyZ', 'y')
    expect(keyName('KeyY')).toBe('Z')
    expect(keyName('KeyZ')).toBe('Y')
    // Non-letter keys and non-key codes are untouched.
    noteKeyLetter('Space', ' ')
    expect(keyName('Space')).toBe('SPACE')
    clearKeyLayout()
    expect(keyName('KeyY')).toBe('Y')
    await loadKeyLayout({ keyboard: { getLayoutMap: async () => new Map([['KeyY', 'z'], ['KeyZ', 'y'], ['KeyA', 'a']]) } })
    expect([keyName('KeyY'), keyName('KeyZ'), keyName('KeyA')]).toEqual(['Z', 'Y', 'A'])
    await loadKeyLayout(undefined)
    expect(keyName('KeyY')).toBe('Z')
  })
})

describe('the controls card keys', () => {
  it('keeps today’s rows with the default bindings, and names the keys really set after a rebind', () => {
    const moves = movesOfLevel(['..........', '....S.....', '##########'])
    const plain = moveRows(moves)
    const withDefaults = moveRows(moves, DEFAULT_BINDINGS)
    expect(withDefaults).toEqual(plain)
    expect(withDefaults.find((r) => r.action === 'Echo')?.keys).toBe('C / I')
    expect(withDefaults.find((r) => r.action === 'Controls')?.keys).toBe('H')
    expect(moveRowKeys('echo', rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ']))).toBe('Q')
    expect(moveRowKeys('jump', rebind(DEFAULT_BINDINGS, 'jump', ['KeyK']))).toBe('K')
    expect(moveRowKeys('run', rebind(DEFAULT_BINDINGS, 'run', ['KeyJ']))).toBe('J')
    expect(moveRowKeys('move', rebind(DEFAULT_BINDINGS, 'left', ['KeyF']))).toContain('F')
    expect(controlsRowKeys(rebind(DEFAULT_BINDINGS, 'controls', ['KeyT']))).toBe('T')
    for (const move of LEVEL_MOVES) expect(moveRowKeys(move, DEFAULT_BINDINGS)).toBe(moveRows([move]).find((r) => r.action !== 'Controls')?.keys)
  })

  it('the Echo hint line names the Echo key set, and is today’s words with C', () => {
    expect(ECHO_HINT).toBe('C leaves a ghost platform where you are — jump on it')
    expect(echoHint('C')).toBe(ECHO_HINT)
    expect(echoHint('Q')).toBe('Q leaves a ghost platform where you are — jump on it')
  })
})

describe('the hint lines and settings footer', () => {
  it('renders every level hint with the default keys exactly as it was written', () => {
    const names = hintNames(false, DEFAULT_BINDINGS)
    expect(renderHint('press {echo} at the top', names)).toBe('press C at the top')
    expect(renderHint('HOLD {up} TO CLIMB', names)).toBe('HOLD UP TO CLIMB')
    expect(renderHint(TEST_2_3_META.hint, names)).toBe('HOLD UP TO CLIMB,  ← OR → AND JUMP TO LEAP OFF')
    for (const level of LEVEL_CATALOGUE) {
      if (level.hint === undefined) continue
      expect(renderHint(level.hint, names), level.id).not.toContain('{')
    }
    const echoQ = hintNames(false, rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ']))
    expect(renderHint('press {echo} at the top', echoQ)).toBe('press Q at the top')
    const upU = hintNames(false, rebind(DEFAULT_BINDINGS, 'up', ['KeyU']))
    expect(renderHint('HOLD {up} TO CLIMB', upU)).toBe('HOLD U TO CLIMB')
  })

  it('the settings footer keeps ESC with the default pause key, and follows a rebound pause key', () => {
    const row = { id: 'back' as const, label: 'BACK' }
    expect(settingsHintFor(row)).toBe('ESC / B: BACK')
    expect(settingsHintFor(row, { back: 'ESC', controls: 'H' })).toBe('ESC / B: BACK')
    expect(settingsHintFor(row, { back: 'P', controls: 'H' })).toBe('P / B: BACK')
    const rebindRow = { id: 'rebind' as const, label: 'REBIND ECHO' }
    expect(settingsHintFor(rebindRow)).toBe('< > / SPACE: CHANGE · ESC/B: BACK')
    expect(settingsHintFor(rebindRow, { back: 'P' })).toBe('< > / SPACE: CHANGE · P/B: BACK')
  })
})

describe('the refusal bubble', () => {
  const BOX = { x: 0, y: 0, w: 12, h: 14 }
  const facts = (over: Partial<StepFacts> = {}): StepFacts => ({
    inputDir: 0, grounded: true, wasGrounded: true, prevVy: 0, vx: 0, vy: 0, player: BOX, stomps: [], died: false, deathBox: BOX,
    deathSuper: false, bigHit: false, baronHit: false, echoPlaced: null, echoRefused: true, echoRefusal: 'ground', blockHit: null,
    pose: 'idle', poseFrame: 0, facing: 1, superForm: false, ...over,
  })
  it('says JUMP THEN C with the default Echo key and names a rebound Echo key', () => {
    expect(echoRefusedText('C')).toBe('JUMP THEN C')
    const plain = new Juice()
    plain.tick()
    plain.observe(facts())
    expect(plain.refusedText).toBe('JUMP THEN C')
    const rebound = new Juice()
    rebound.tick()
    rebound.observe(facts({ echoKey: 'Q' }))
    expect(rebound.refusedText).toBe('JUMP THEN Q')
    expect(rebound.refusedCue).toBeGreaterThan(0)
  })
})
