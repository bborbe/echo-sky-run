// The mushroom mark worn on the cloth of the flag that makes Pip big: the one flag that grows him
// Super, in every world's look. A 6×7 cap-and-stem in the Mushroom's own colours, small enough for a
// flag's cloth and readable at both judged sizes (960×540 and 640×480). Drawing only — the rule it
// names is the simulation's own `superCheckpoint`.
import type { InkName, Palette } from './palette.ts'

/** The mark, top to bottom: sepia outline, red cap with two white spots, cream stem. 6×7. */
export const MUSHROOM_MARK: readonly string[] = [
  '.oooo.',
  'orWWro',
  'orrrro',
  'oooooo',
  '.owwo.',
  '.owwo.',
  '..oo..',
]

/** The mark's inks: the Mushroom's cap red, white spots, cream stem and the shared sepia outline. */
export const MUSHROOM_MARK_INK: Readonly<Record<string, InkName>> = {
  o: 'outline',
  r: 'capRed',
  W: 'white',
  w: 'cream',
}

/** Paint the mark with its top-left at (x, y) in the palette's own colours. */
export function paintMushroomMark(ctx: CanvasRenderingContext2D, x: number, y: number, palette: Palette): void {
  for (let row = 0; row < MUSHROOM_MARK.length; row++) {
    const line = MUSHROOM_MARK[row]
    for (let col = 0; col < line.length; col++) {
      const ch = line[col]
      if (ch === '.') continue
      ctx.fillStyle = palette[MUSHROOM_MARK_INK[ch]]
      ctx.fillRect(Math.round(x) + col, Math.round(y) + row, 1, 1)
    }
  }
}
