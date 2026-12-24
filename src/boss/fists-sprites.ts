// The sprite objects FISTS writes its pictures into: a fixed pool, mutated in place, so that a frame
// allocates nothing.

/** A sprite the field writes in place; `BossSprite` is its read-only view. */
export interface MutableSprite {
  name: string
  x: number
  y: number
  w: number
  h: number
  frame?: number
  flip?: boolean
  ax?: number
  ay?: number
  alpha?: number
  /** True to draw it in the last pass, over Pip and the effects (the Keeper's red arrow). */
  front?: boolean
}

/** Take the next sprite object from the pool and reset the fields a caller may not set. */
function take(pool: MutableSprite[], n: number): MutableSprite {
  const s = pool[n]
  // Left undefined so a sprite's read-only view carries only the fields it uses (the tests compare
  // a plain sprite with `toEqual`, which ignores undefined properties).
  s.frame = undefined
  s.flip = undefined
  s.ax = undefined
  s.ay = undefined
  s.alpha = undefined
  s.front = undefined
  return s
}

/** Place one sprite at `n` in the pool. Returns the new count. */
export function put(
  sprites: MutableSprite[], n: number, name: string, x: number, y: number, w: number, h: number, frame?: number, flip?: boolean,
): number {
  const s = take(sprites, n)
  s.name = name
  s.x = x
  s.y = y
  s.w = w
  s.h = h
  if (frame !== undefined) s.frame = frame
  if (flip === true) s.flip = true
  return n + 1
}
