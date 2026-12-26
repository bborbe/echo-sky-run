import type { GameScreen } from './screens.ts'

/** Where one row of a menu was drawn, in the picture's own pixels. */
export interface RowBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** The screens the mouse works on. The settings stays with the keyboard and the gamepad. */
export function mouseWorksOn(screen: GameScreen): boolean {
  return screen === 'tiles' || screen === 'pause' || screen === 'results' || screen === 'ending'
}

/** A position in the window as a position in the picture, which is stretched over `shown`. */
export function toPicture(
  clientX: number,
  clientY: number,
  shown: { readonly left: number; readonly top: number; readonly width: number; readonly height: number },
  width: number,
  height: number,
): { x: number; y: number } {
  return { x: ((clientX - shown.left) * width) / shown.width, y: ((clientY - shown.top) * height) / shown.height }
}

/** The part of a row inside `view`. A row scrolled out of view has no height, so nothing hits it. */
export function clipRow(row: RowBox, view: RowBox): RowBox {
  const x = Math.max(row.x, view.x)
  const y = Math.max(row.y, view.y)
  return {
    x,
    y,
    w: Math.max(0, Math.min(row.x + row.w, view.x + view.w) - x),
    h: Math.max(0, Math.min(row.y + row.h, view.y + view.h) - y),
  }
}

/** The index of the row under a point, or -1. */
export function rowAt(rows: readonly RowBox[], x: number, y: number): number {
  return rows.findIndex((row) => x >= row.x && x < row.x + row.w && y >= row.y && y < row.y + row.h)
}
