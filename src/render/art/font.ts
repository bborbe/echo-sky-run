// The overlay font: 5×7 pixel glyphs, uppercase only, drawn on whole logical pixels in palette
// colours. Canvas `fillText` on a 224 px canvas anti-aliases, and the browser's pixelated upscale
// turns those greys into blurry blocks (play gate 1: "the quali of the text is not very good
// readable"). A bitmap font has no greys to scale.

import type { Mask } from './mask.ts'

export const GLYPH_W = 5
export const GLYPH_H = 7
/** Pixels between glyphs. */
export const GLYPH_GAP = 1

/** `#` is ink, `.` is clear. */
export const FONT: Readonly<Record<string, Mask>> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ':': ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  // The map's 100 % marker. A slash with a dot either side.
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  // The results screen's per-section delta sign. `-` is the other half, so a loss and a gain read
  // as a pair rather than as a bare number.
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '·': ['.....', '.....', '.....', '..#..', '.....', '.....', '.....'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  // Relic-Coin slots. Filled and hollow are separate glyphs, so ◆◆◇ reads at a glance.
  '◆': ['..#..', '.###.', '#####', '#####', '.###.', '..#..', '.....'],
  '◇': ['..#..', '.#.#.', '#...#', '#...#', '.#.#.', '..#..', '.....'],
  // The secret-exit door tokens: the renderer draws the wider 9×9 door picture for these (open
  // `◫` once found, shut `▯` while hidden); the masks keep the tokens drawable if a line falls back
  // to text. The door picture has a flat threshold line, so it never reads as a digit zero.
  '◫': ['.###.', '##..#', '##..#', '#...#', '#...#', '##..#', '.###.'],
  '▯': ['.###.', '#####', '#####', '###.#', '#####', '#####', '.###.'],
  // The found secret level's own tile mark: the star 1-S has always worn. Kept apart from the
  // secret-exit door so the destination is not read as one more exit.
  '✦': ['..#..', '#####', '.###.', '#####', '..#..', '.....', '.....'],
  '✧': ['..#..', '#.#.#', '.###.', '#.#.#', '..#..', '.....', '.....'],
  // The tile view's scroll signs: more rows above, more rows below.
  '▲': ['.....', '..#..', '.###.', '#####', '.....', '.....', '.....'],
  '▼': ['.....', '.....', '.....', '#####', '.###.', '..#..', '.....'],
  // The map's time unit (`42.3 s`). The font is otherwise uppercase; the suffix is the one lowercase.
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
}

/** The width in pixels of a line of text. */
export function textWidth(text: string): number {
  return text.length === 0 ? 0 : text.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP
}

/** Characters the font cannot draw — the test keeps every overlay line free of them. */
export function missingGlyphs(text: string): string[] {
  return [...new Set(text.split(''))].filter((ch) => FONT[ch] === undefined)
}

/** Every fixed line the canvas overlays draw. Uppercase: the font has no lowercase. */
export const OVERLAY_TEXT = {
  /** Title screen. */
  gameTitle: 'ECHO SKY RUN',
  world: 'WORLD 1 · 1-1',
  /** Pause menu. The controls line is a hint, not a row: the card opens over the pause. */
  paused: 'PAUSED',
  pausedControls: 'H / SELECT: CONTROLS',
  /** Settings: the two sliders, the card and the way back. */
  settings: 'SETTINGS',
  music: 'MUSIC',
  effects: 'EFFECTS',
  /** Recorded-ghost name tags. Uppercase because the font has no lowercase. */
  ghostAuthor: 'AUTHOR',
  ghostGold: 'GOLD',
  ghostSilver: 'SILVER',
  ghostBronze: 'BRONZE',
  /** Settings: the footer line says how the selected row is changed, row by row. */
  settingsHint: '< >: VOLUME · ESC / B: BACK',
  /** A row stepped with left/right and changed with confirm (speed, rebind). */
  settingsHintStep: '< > / SPACE: CHANGE · ESC/B: BACK',
  /** A row changed with confirm alone (the assists, reduced motion). */
  settingsHintToggle: 'SPACE / A: CHANGE · ESC / B: BACK',
  settingsHintReset: 'SPACE / A: RESET · ESC / B: BACK',
  settingsHintOpen: 'SPACE / A: OPEN · ESC / B: BACK',
  settingsHintBack: 'ESC / B: BACK',
  /** Results: the run's time, the best time, the medal and the per-section splits, then the two ways on. */
  clear: 'LEVEL CLEAR',
  /** Results on a world's last level: the clear finished a world, not just another level. */
  worldClear: 'WORLD CLEAR',
  /** The ending screen's heading, after the Clockwork Baron's last hit: World 1 is finished. The
   * Clockmaker's own ending draws THE END itself (`clockmaker-ending.ts`). */
  ending: 'WORLD 1 COMPLETE',
  /** The map's 100 % marker, drawn when every world-1 level is cleared. */
  worldComplete: '100% COMPLETE',
  /** The map's payoff line, drawn once every world has collected everything the bonus world gates on. */
  bonusUnlocked: 'BONUS WORLD OPEN',
  time: 'TIME',
  best: 'BEST',
  noBest: 'BEST --',
  medal: 'MEDAL',
  noMedal: 'MEDAL --',
  /** The results screen's Relic Coin line: the word, then the level selection's own slots. */
  coins: 'COINS',
  /** The results screen's line instead of a medal for a practice start: it records nothing. */
  practiceStart: 'PRACTICE START - NOT SAVED',
  /** The test-only `?bonus=1` preview's one footer line on the level selection and the map. */
  bonusPreview: 'BONUS PREVIEW - NOTHING IS SAVED',
  selectHint: 'SPACE / A: SELECT',
} as const
