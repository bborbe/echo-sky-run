// The key names every text shows are the keys the player really set: the controls card, the level
// hints, the settings footer and the refusal bubble; with the default bindings every line stays
// exactly as it was, and a keyboard layout letter (German KeyY -> Z) is shown when the browser gives it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { LEVEL_META as TEST_2_3_META } from '../levels/test/test-2-3.level.ts'
import { Juice, echoRefusedText, nimbusGlideText, type StepFacts } from '../render/juice.ts'
import { controlName } from './gamepad.ts'
import { clearKeyLayout, DEFAULT_BINDINGS, keyName, loadKeyLayout, noteKeyLetter, rebind } from './bindings.ts'
import { ECHO_HINT, controlsCardView, echoHint } from './controls-card.ts'
import { hintNames, renderHint } from './hint-text.ts'
import { controlsRowKeys, LEVEL_MOVES, moveRowKeys, moveRows, movesOfLevel } from './level-moves.ts'
import { settingsHintFor, settingsRows } from './screens.ts'
import { INK } from '../render/art/palette.ts'
import { pauseHintFor, wrapMenuText } from '../render/renderer.ts'
import { boardCapLayout, drawSignPlate, wrapPixelText } from '../render/world.ts'
import { missingGlyphs, textWidth } from '../render/art/font.ts'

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
    // Only the row whose own key was moved changes; the rest keep today's text, and a name never repeats.
    const jumpK = rebind(DEFAULT_BINDINGS, 'jump', ['KeyK'])
    expect(moveRowKeys('jump', jumpK)).toBe('K')
    expect(moveRowKeys('run', jumpK)).toBe('Shift / J')
    expect(moveRowKeys('echo', jumpK)).toBe('C / I')
    expect(moveRowKeys('run', rebind(DEFAULT_BINDINGS, 'run', ['ShiftLeft']))).toBe('SHIFT')
    expect(controlsRowKeys(rebind(DEFAULT_BINDINGS, 'controls', ['KeyT']))).toBe('T')
    for (const move of LEVEL_MOVES) expect(moveRowKeys(move, DEFAULT_BINDINGS)).toBe(moveRows([move]).find((r) => r.action !== 'Controls')?.keys)
  })

  it('the settings rebind row names the key in use and shows a rebound key at once', () => {
    const row = (bindings: typeof DEFAULT_BINDINGS): string | undefined =>
      settingsRows({
        speed: 100, invincible: false, longEcho: false, recharge: false, reducedMotion: false,
        rebindAction: 'echo', rebindKey: keyName(bindings.echo[0] ?? ''), capturing: false,
      }).find((r) => r.id === 'rebind')?.label
    expect(row(DEFAULT_BINDINGS)).toBe('REBIND ECHO: C')
    expect(row(rebind(DEFAULT_BINDINGS, 'echo', ['KeyV']))).toBe('REBIND ECHO: V')
    for (const label of [row(DEFAULT_BINDINGS), row(rebind(DEFAULT_BINDINGS, 'echo', ['KeyV']))]) expect(missingGlyphs(label ?? '')).toEqual([])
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
    // The net hint's three directions follow a rebind and name the pad's own controls.
    const moved = hintNames(false, rebind(rebind(rebind(DEFAULT_BINDINGS, 'up', ['KeyU']), 'left', ['KeyF']), 'right', ['KeyH']))
    expect(renderHint(TEST_2_3_META.hint, moved)).toBe('HOLD U TO CLIMB,  F OR H AND JUMP TO LEAP OFF')
    const pad = hintNames(true, DEFAULT_BINDINGS)
    expect(renderHint(TEST_2_3_META.hint, pad)).toBe('HOLD UP TO CLIMB,  LEFT OR RIGHT AND JUMP TO LEAP OFF')
  })

  it('the settings footer keeps ESC with the default pause key, and follows a rebound pause key', () => {
    const row = { id: 'back' as const, label: 'BACK' }
    expect(settingsHintFor(row)).toBe('ESC / B: BACK')
    expect(settingsHintFor(row, { back: 'ESC', controls: 'H' })).toBe('ESC / B: BACK')
    expect(settingsHintFor(row, { back: 'P', controls: 'H' })).toBe('P / B: BACK')
    const rebindRow = { id: 'rebind' as const, label: 'REBIND ECHO' }
    expect(settingsHintFor(rebindRow)).toBe('< > / SPACE: CHANGE · ESC/B: BACK')
    expect(settingsHintFor(rebindRow, { back: 'P' })).toBe('< > / SPACE: CHANGE · P/B: BACK')
    // A pad names A and B, never SELECT / SELECT or a lowercase Start; capture names the cancel keys.
    expect(settingsHintFor(rebindRow, { pad: true })).toBe('< > / A: CHANGE · B: BACK')
    expect(settingsHintFor(row, { pad: true })).toBe('B: BACK')
    expect(settingsHintFor(rebindRow, { pad: true, capturing: true })).toBe('B: CANCEL')
    expect(settingsHintFor(rebindRow, { back: 'P', capturing: true })).toBe('ESC: CANCEL')
  })

  it('names Numpad Enter apart from Enter', () => {
    expect(keyName('Enter')).toBe('ENTER')
    expect(keyName('NumpadEnter')).toBe('NUM ENT')
    expect(keyName('NumpadEnter')).not.toBe(keyName('Enter'))
    expect(missingGlyphs('NUM ENT')).toEqual([])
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
    // On a pad the bubble names the pad's Echo button.
    const pad = new Juice()
    pad.tick()
    pad.observe(facts({ echoKey: 'RT' }))
    expect(pad.refusedText).toBe('JUMP THEN RT')
  })
})

describe('long key names fit their box', () => {
  it('wraps a refusal bubble to the view width, and the default texts stay one line', () => {
    for (const maxW of [216, 291, 390]) {
      const one = wrapPixelText('JUMP THEN C', maxW)
      expect(one).toEqual(['JUMP THEN C'])
      const lines = wrapPixelText('JUMP THEN BACKSPACE', maxW)
      expect(lines.join(' ')).toBe('JUMP THEN BACKSPACE')
      for (const line of lines) expect(textWidth(line)).toBeLessThanOrEqual(maxW)
    }
    const tight = wrapPixelText('JUMP THEN BACKSPACE', 80)
    expect(tight.length).toBeGreaterThan(1)
    for (const line of tight) expect(textWidth(line)).toBeLessThanOrEqual(80)
  })

  it('wraps a settings footer to the view width, keeping the default lines whole', () => {
    expect(wrapMenuText('< > / SPACE: CHANGE · ESC/B: BACK', 200)).toEqual(['< > / SPACE: CHANGE · ESC/B: BACK'])
    const lines = wrapMenuText('< > / BACKSPACE: CHANGE · ESC/B: BACK', 200)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe('< > / BACKSPACE: CHANGE · ESC/B: BACK')
    for (const line of lines) expect(textWidth(line)).toBeLessThanOrEqual(200)
  })
})

describe('the sign plate shows the live Echo name, and the default art with C', () => {
  const cell = { x: 16, floor: 48, wave: 0 }
  const palette = INK
  function drawPlate(echoKey: string): { drawn: { name?: string; width?: number }[]; fills: { x: number; y: number; style: string }[] } {
    const drawn: { name?: string; width?: number }[] = []
    const fills: { x: number; y: number; style: string }[] = []
    function paintCtx(): Record<string, unknown> {
      const ctx: Record<string, unknown> = {
        fillStyle: '',
        clearRect: () => {},
        drawImage: () => {},
        fillRect: (x: number, y: number, w: number, h: number) => {
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) fills.push({ x: x + i, y: y + j, style: String(ctx.fillStyle) })
        },
      }
      return ctx
    }
    const documentStub = {
      createElement: () => {
        const ctx = paintCtx()
        return { width: 0, height: 0, getContext: () => ctx }
      },
    }
    vi.stubGlobal('document', documentStub)
    try {
      const ctx = {
        fillStyle: '',
        fillRect: () => {},
        drawImage: (img: { name?: string; width?: number }) => drawn.push(img),
      } as unknown as CanvasRenderingContext2D
      const frame = ((name: string) => ({ name, width: 16, height: 32 })) as unknown as Parameters<typeof drawSignPlate>[2]
      drawSignPlate(ctx, cell as never, frame, echoKey, palette)
    } finally {
      vi.unstubAllGlobals()
    }
    return { drawn, fills }
  }
  it('draws the original sign with C, and the blank plate with the live name otherwise', () => {
    expect(drawPlate('C').drawn.map((d) => d.name)).toEqual(['sign'])
    const q = drawPlate('Q')
    expect(q.drawn.length).toBe(1)
    expect(q.drawn[0]?.width).toBe(16)
    expect(q.fills.some((f) => f.style === palette.steel && f.x >= 0 && f.x < 16)).toBe(true)
    const pad = drawPlate('RT')
    expect(pad.drawn.length).toBe(1)
    expect(pad.drawn[0]?.width).toBeGreaterThan(16)
    expect(pad.fills.length).toBeGreaterThan(q.fills.length)
  })
})

describe('the Nimbus glide hint of the merged changes', () => {
  it('names the jump control in hand: the bound key, a rebound key and the pad button', () => {
    expect(nimbusGlideText(controlName(false, DEFAULT_BINDINGS, 'jump'))).toBe('HOLD SPACE TO GLIDE')
    expect(nimbusGlideText(controlName(false, rebind(DEFAULT_BINDINGS, 'jump', ['KeyK']), 'jump'))).toBe('HOLD K TO GLIDE')
    expect(nimbusGlideText(controlName(true, DEFAULT_BINDINGS, 'jump'))).toBe('HOLD A TO GLIDE')
    for (const text of ['HOLD SPACE TO GLIDE', 'HOLD K TO GLIDE', 'HOLD A TO GLIDE']) expect(missingGlyphs(text)).toEqual([])
  })
})

describe('the card and pause line as shown on a pad', () => {
  const moves = movesOfLevel(['..........', '....S.....', '##########'])
  it('names pad buttons, keeps the default Echo hint C, and names RT when the Echo key was moved', () => {
    const def = controlsCardView(moves, DEFAULT_BINDINGS, true)
    expect(def.hint).toBe(ECHO_HINT)
    expect(def.rows.find((r) => r.action === 'Echo')?.keys).toBe('RT')
    expect(def.footer).toBe('View / Back — controls again · any button — start')
    const moved = controlsCardView(moves, rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ']), true)
    expect(moved.hint).toBe('RT leaves a ghost platform where you are — jump on it')
    const keyboard = controlsCardView(moves, rebind(DEFAULT_BINDINGS, 'echo', ['KeyQ']), false)
    expect(keyboard.hint).toBe('Q leaves a ghost platform where you are — jump on it')
    expect(keyboard.rows.find((r) => r.action === 'Echo')?.keys).toBe('Q')
  })

  it('the pause line keeps H / SELECT on the keyboard and names only SELECT on a pad', () => {
    expect(pauseHintFor(undefined)).toBe('H / SELECT: CONTROLS')
    expect(pauseHintFor({ controls: 'H', pad: false })).toBe('H / SELECT: CONTROLS')
    expect(pauseHintFor({ controls: 'Q', pad: false })).toBe('Q / SELECT: CONTROLS')
    expect(pauseHintFor({ controls: 'SELECT', pad: true })).toBe('SELECT: CONTROLS')
  })
})

describe('the board keycaps with the default key keep their old pixels', () => {
  it('draws C at the same place and keeps the pressed side strip 1 px high on the Echo board', () => {
    const standing = boardCapLayout('C', 26, false, 100, 117)
    expect(standing).toEqual({ lines: ['C'], keyW: 17, capH: 17, ky: 100, faceH: 12, sideY: 113, sideH: 3, textYs: [104] })
    const pressed = boardCapLayout('C', 26, true, 100, 117)
    expect(pressed).toEqual({ lines: ['C'], keyW: 17, capH: 17, ky: 102, faceH: 12, sideY: 115, sideH: 1, textYs: [106] })
    // The warp board's cap is a fixed 17 tall with a 3 px side strip, pressed or not.
    const warp = boardCapLayout('C', 30, false, 100, 117)
    expect([warp.ky, warp.faceH, warp.sideY, warp.sideH, warp.textYs]).toEqual([100, 12, 113, 3, [104]])
    const warpPressed = boardCapLayout('C', 30, true, 100, 119)
    expect([warpPressed.ky, warpPressed.faceH, warpPressed.sideY, warpPressed.sideH, warpPressed.textYs]).toEqual([102, 12, 115, 3, [106]])
  })

  it('grows and wraps a long key name inside the cap', () => {
    const back = boardCapLayout('BACKSPACE', 26, false, 100, 117)
    expect(back.lines.length).toBeGreaterThan(1)
    expect(back.lines.join('')).toBe('BACKSPACE')
    expect(back.capH).toBe(17 + (back.lines.length - 1) * 8)
    for (const line of back.lines) expect(textWidth(line)).toBeLessThanOrEqual(26)
  })
})
