// The two last places of World 1: the clock room at the top of Baron's tower, and the relic vault in the
// old aqueduct.
//
// The kit's one rule holds here too (`meadow.ts`): what Pip can stand on carries a dark edge and a
// terrain colour, everything else is pale and has neither. So nothing in this file is outlined, and a
// relic stands under a round glass: a flat top would read as a step.

import type { Decor, Dial, RoundWindow } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import { hash } from './kit-grid.ts'
import type { MeadowInk } from './meadow.ts'
import type { TownPen } from './town.ts'

/** A pen that can also cut a hole back to the painted sky. */
export interface WindowPen extends TownPen {
  wipe(x: number, y: number): void
}

/** How far over the floor the clock room's wall stays plain: the fight's own height. */
const QUIET_H = 100

/** The clock room: dressed stone, washed pale, under an oak roof. Its lower half is one quiet tone. */
function drawClockRoom(pen: TownPen, x0: number, floor: number, w: number, h: number): void {
  const top = floor - h
  for (let y = top; y < floor; y++) {
    const course = Math.floor(y / 12)
    for (let x = x0; x < x0 + w; x++) {
      const across = (x + (course & 1) * 14) % 28
      const block = Math.floor((x + (course & 1) * 14) / 28)
      const seam = (y % 12 === 0 || across === 0) && hash(block, course) > (floor - y > QUIET_H ? 0.3 : 0.86)
      pen.dot(x, y, seam ? 'cellar' : 'cellarLit')
    }
  }
  pen.rect(x0, floor - 9, w, 9, 'cellar')
  pen.rect(x0, floor - 10, w, 1, 'cellarShade')
  // Quoins up either end.
  for (let y = top; y < floor - 10; y += 12) {
    const long = Math.floor(y / 12) % 2 === 0 ? 14 : 8
    for (const x of [x0, x0 + w - long]) {
      pen.rect(x, y, long, 11, 'ruin')
      pen.rect(x, y, long, 1, 'ruinLit')
      pen.rect(x, y + 11, long, 1, 'cellarShade')
    }
  }
  // The roof's tie beam, on a brace at either end.
  pen.rect(x0, top, w, 6, 'timber')
  pen.rect(x0, top + 6, w, 1, 'timberLit')
  for (let k = 0; k < 20; k++) {
    pen.rect(x0 + k, top + 26 - k, 4, 4, 'timber')
    pen.rect(x0 + w - 4 - k, top + 26 - k, 4, 4, 'timber')
  }
}

/** The vault's bay in tiles, as wide as the open undercroft's, so the two run into one another. */
const BAY = 6

/** A closed stretch of the vault: the undercroft's piers and arches, with a plain washed wall in each. */
function drawBlindVault(pen: TownPen, x0: number, floor: number, w: number, h: number, bay: number): void {
  const half = bay / 2 - 9
  const crown = h - 26
  // A great arch is flatter than a half round, so its springing stays at the others' height.
  const rise = Math.min(half, 84)
  for (let x = x0; x < x0 + w; x++) {
    const inBay = x % bay
    const u = (inBay - bay / 2 + 0.5) / half
    const arch = Math.abs(u) < 1 ? crown - rise + Math.sqrt(1 - u * u) * rise : -1
    const near = Math.min(inBay, bay - inBay)
    for (let up = 1; up <= h; up++) {
      const y = floor - up
      const seam = y % 8 === 0 || (x + (Math.floor(y / 8) & 1) * 9) % 18 === 0
      if (up <= arch) {
        // The left reveal throws its shadow into the bay.
        const shade = u < -1 + 5 / half || up > arch - 3
        const quiet = hash(x >> 4, y >> 3) > 0.9 && y % 8 === 0
        pen.dot(x, y, up <= 9 ? (up === 9 ? 'cellarShade' : 'cellarLit') : shade ? 'cellarShade' : quiet ? 'cellarLit' : 'limewash')
      } else if (arch > 0 && up <= arch + 4) pen.dot(x, y, u < 0 ? 'cellarShade' : 'ruinLit')
      else if (arch < 0 && up < crown - rise) pen.dot(x, y, y % 12 === 0 ? 'cellarShade' : near > 6 ? (inBay < bay / 2 ? 'cellarShade' : 'ruinLit') : 'ruin')
      else if (arch < 0 && up < crown - rise + 5) pen.dot(x, y, 'cellarShade')
      else pen.dot(x, y, h - up < 5 ? 'cellarShade' : seam && hash(x >> 3, y >> 3) > 0.45 ? 'cellarLit' : 'ruin')
    }
  }
}

/** The span a gap has lost: its height at the springing, and how high its curve rises. */
const SPRING_H = 58
const SPRING_RISE = 100
const STUB_PIER = 16
/** How far under the floor the pier first shows past its edge. */
const PIER_FROM = 6

/**
 * What is left of an arch that once crossed a gap: its pier on the last solid tile, and the first stones
 * of the span, broken off over the drop. It runs up out of the view, so it has no top to stand on.
 */
function drawBrokenArch(pen: TownPen, d: Extract<Decor, { kind: 'brokenarch' }>): void {
  const dir = d.breaks === 'right' ? 1 : -1
  // The edge of the gap, in px: the pier stands on the solid side of it.
  const edge = Math.round(d.col * TILE) + (d.breaks === 'right' ? TILE : 0)
  const floor = d.floorRow * TILE
  const half = (d.span * TILE) / 2
  for (let up = 1; up <= d.height; up++) {
    const y = floor - up
    const course = Math.floor(y / 8)
    // Whole stones are missing, never half a pixel: the break steps from course to course.
    const reach = 26 + Math.round(hash(course, d.col) * 26) + Math.max(0, up - 130) * 0.3
    for (let i = -STUB_PIER; i < reach; i++) {
      const x = edge + dir * i - (dir < 0 ? 1 : 0)
      const u = i / half - 1
      const under = i < 0 ? 0 : SPRING_H + Math.sqrt(Math.max(0, 1 - u * u)) * SPRING_RISE
      if (up <= under) continue
      const seam = y % 8 === 0 || (i + STUB_PIER + (course & 1) * 9) % 18 === 0
      let ink: MeadowInk = seam && hash(i >> 3, course) > 0.4 ? 'cellarLit' : 'ruin'
      if (i >= 0 && up <= under + 4) ink = 'cellarShade'
      else if (i >= reach - 2) ink = 'cellarShade'
      else if (up > SPRING_H && up <= SPRING_H + 5 && i < 0) ink = 'cellarShade'
      else if (i < 0 && up <= SPRING_H) ink = i > -4 ? 'ruinShade' : i < -STUB_PIER + 2 ? 'ruinLit' : y % 12 === 0 ? 'cellarShade' : 'ruin'
      pen.dot(x, y, ink)
    }
  }
  // Below the floor the pier goes on down, wider and paler the deeper it stands. Its face is far too steep
  // for a ledge: two rows down for every step out.
  for (let down = PIER_FROM; down < 4 * TILE; down++) {
    const y = floor + down
    const out = Math.floor((down - PIER_FROM) / 2.4)
    for (let i = 0; i < out; i++) {
      const joint = y % 8 === 0 || (i + (Math.floor(y / 8) & 1) * 5) % 11 === 0
      pen.dot(edge + dir * i - (dir < 0 ? 1 : 0), y, i >= out - 1 ? 'cellarShade' : joint ? 'ruinShade' : down > 30 ? 'chalkShade' : 'ruin')
    }
  }
}

/** The jar's half width and its height over the plinth. */
const JAR_R = 11
const JAR_H = 32
const PLINTH_H = 18

/** A relic under its glass on a stone plinth, its middle at `cx`. */
function drawRelic(pen: TownPen, cx: number, floor: number, relic: Extract<Decor, { kind: 'relic' }>['relic']): void {
  pen.rect(cx - 13, floor - 4, 26, 4, 'chalkDeep')
  pen.rect(cx - 10, floor - PLINTH_H + 3, 20, PLINTH_H - 7, 'chalkShade')
  pen.rect(cx - 10, floor - PLINTH_H + 3, 4, PLINTH_H - 7, 'chalk')
  pen.rect(cx - 13, floor - PLINTH_H, 26, 3, 'chalkDeep')
  const base = floor - PLINTH_H
  for (let up = 0; up < JAR_H; up++) {
    const over = up - (JAR_H - JAR_R)
    const half = over <= 0 ? JAR_R : Math.round(Math.sqrt(JAR_R * JAR_R - over * over))
    for (let i = -half; i < half; i++) {
      const rim = i === -half || i === half - 1 || (over > 0 && Math.hypot(i + 0.5, over + 1) > JAR_R)
      pen.dot(cx + i, base - 1 - up, rim ? 'chalkDeep' : 'pane')
    }
  }
  const row = (up: number, half: number, ink: MeadowInk, lit: MeadowInk): void => {
    pen.rect(cx - half, base - 1 - up, half * 2, 1, ink)
    pen.rect(cx - half, base - 1 - up, Math.max(1, Math.floor(half * 0.6)), 1, lit)
  }
  if (relic === 'amphora') {
    const shape = [2, 3, 4, 5, 6, 7, 7, 7, 7, 6, 5, 3, 2, 2, 2, 4]
    shape.forEach((half, up) => row(up + 1, half, up === 7 || up === 5 ? 'chalk' : 'brickShade', up === 7 || up === 5 ? 'chalk' : 'brick'))
    for (const side of [-6, 4]) pen.rect(cx + side, base - 16, 2, 5, 'brickShade')
  } else if (relic === 'hourglass') {
    for (let up = 0; up < 20; up++) {
      const cap = up < 2 || up > 17
      const half = cap ? 7 : 1 + Math.round(Math.abs(up - 9.5) * 0.55)
      const sand = up < 7 || (up > 10 && up < 14)
      row(up + 1, half, cap ? 'timber' : sand ? 'field' : 'pane', cap ? 'timberLit' : sand ? 'butter' : 'pane')
    }
  } else if (relic === 'mill') {
    for (let up = 0; up < 13; up++) row(up + 1, 5 - Math.floor(up / 5), up < 4 ? 'brickShade' : 'plasterShade', up < 4 ? 'brick' : 'cloudWarm')
    for (let up = 13; up < 17; up++) row(up + 1, 17 - up, 'sailShade', 'sail')
    for (let k = 2; k < 8; k++) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) pen.rect(cx + dx * k, base - 14 + dy * k, 2, 1, 'sail')
    pen.rect(cx - 1, base - 15, 2, 2, 'butter')
  } else {
    // A mask with the old makers' round eyes.
    for (let up = 2; up < 19; up++) row(up, Math.round(7 * Math.sqrt(Math.max(0, 1 - ((up - 11) / 10) ** 2))), 'butterShade', 'butter')
    for (const side of [-5, 1]) {
      pen.rect(cx + side, base - 15, 4, 4, 'timber')
      pen.rect(cx + side + 1, base - 14, 2, 2, 'chalk')
    }
    pen.rect(cx - 2, base - 7, 4, 1, 'timber')
  }
  // The glass's own glint, over whatever stands in it.
  pen.rect(cx - 9, base - 22, 2, 14, 'chalk')
  pen.rect(cx + 7, base - 9, 1, 5, 'chalk')
}

/** The vault's crest, carved in the wall: the makers' goggles in a round of laurel, in stone tones only. */
function drawCrest(pen: TownPen, cx: number, cy: number): void {
  const r = 32
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const at = Math.hypot(x, y)
      if (at > r) continue
      const leaf = Math.floor((Math.atan2(y, Math.abs(x)) + Math.PI) * 7 + at * 0.35) % 2 === 0
      const lens = Math.hypot(Math.abs(x) - 12, y)
      const lit = x + y < 0
      let ink: MeadowInk = 'ruinLit'
      if (at > r - 2) ink = lit ? 'chalk' : 'chalkDeep'
      else if (at > r - 7) ink = leaf ? 'cellarDeep' : 'cellarLit'
      else if (lens < 10) ink = lens > 7 ? (lit ? 'cellar' : 'cellarDeep') : lens > 5.5 ? 'cellarShade' : Math.abs(x) - 12 + y < -3 ? 'chalk' : 'chalkShade'
      else if (Math.abs(y) < 3 && Math.abs(x) < 25) ink = y === -2 ? 'cellar' : 'cellarDeep'
      pen.dot(cx + x, cy + y, ink)
    }
  }
}

/** The orrery: brass hoops round a sun, on a turned oak foot. Rings and balls, so nothing on it is level. */
function drawOrrery(pen: TownPen, cx: number, floor: number, h: number): void {
  const r = Math.round(h * 0.36)
  const cy = floor - h + r
  for (let y = cy + r - 2; y < floor; y++) {
    const up = floor - y
    const half = up < 4 ? 20 : up < 7 ? 15 : 3 + Math.round(9 / (1 + (up - 7) * 0.45)) + (up % 14 === 0 ? 2 : 0)
    pen.rect(cx - half, y, half * 2, 1, 'timber')
    pen.rect(cx - half, y, Math.ceil(half * 0.7), 1, 'timberLit')
  }
  const hoop = (rx: number, ry: number, tilt: number, thick: number): void => {
    const steps = Math.ceil(rx * 8)
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2
      const ex = Math.cos(a) * rx
      const ey = Math.sin(a) * ry
      const x = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt)
      const y = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)
      pen.rect(Math.round(x), Math.round(y), thick, thick, x + y < cx + cy ? 'butterShade' : 'timber')
    }
  }
  hoop(r, r, 0, 3)
  hoop(r - 3, r * 0.3, -0.45, 2)
  hoop(r - 3, r * 0.34, 0.9, 2)
  const ball = (x: number, y: number, size: number, ink: MeadowInk, lit: MeadowInk): void => {
    for (let dy = -size; dy <= size; dy++) for (let dx = -size; dx <= size; dx++) if (Math.hypot(dx, dy) <= size + 0.3) pen.dot(cx + x + dx, cy + y + dy, dx + dy < -size * 0.4 ? lit : ink)
  }
  ball(0, 0, 8, 'butterShade', 'butter')
  ball(-Math.round(r * 0.62), Math.round(r * 0.3), 4, 'sailShade', 'sail')
  ball(Math.round(r * 0.5), Math.round(r * 0.55), 3, 'tree', 'treeLit')
  ball(Math.round(r * 0.55), -Math.round(r * 0.32), 5, 'chalkDeep', 'chalk')
}

/** A round window in a wall: open to the painted sky, in a stone ring, with slender brass bars. */
export function drawRoundWindow(pen: WindowPen, d: RoundWindow): void {
  const cx = Math.round(d.col * TILE)
  const cy = Math.round(d.row * TILE)
  const r = d.reach
  for (let y = -r - 9; y <= r + 9; y++) {
    for (let x = -r - 9; x <= r + 9; x++) {
      const at = Math.hypot(x, y)
      if (at > r + 8.5) continue
      if (at <= r) {
        // One upright and one crossbar, slender enough to look past.
        if (x === 0 || y === 0) pen.dot(cx + x, cy + y, 'timberLit')
        else pen.wipe(cx + x, cy + y)
        continue
      }
      const turn = ((Math.atan2(y, x) / (Math.PI * 2) + 1) * 20) % 1
      const joint = Math.min(turn, 1 - turn) * ((Math.PI * 2 * at) / 20) < 0.7
      pen.dot(cx + x, cy + y, at <= r + 1.5 ? 'timber' : joint ? 'cellarShade' : at > r + 7.5 ? 'cellarDeep' : x + y < 0 ? 'chalk' : 'ruinShade')
    }
  }
}

/** The face of an indoor clock, all but its hands: chalk in a brass ring, with twelve strokes. No dark edge. */
export function drawDial(pen: TownPen, d: Dial): void {
  const cx = Math.round(d.col * TILE)
  const cy = Math.round(d.row * TILE)
  const r = d.reach
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const at = Math.hypot(x, y)
      if (at > r + 0.3) continue
      const lit = x + y < 0
      const hour = Math.atan2(y, x) / (Math.PI / 6)
      const near = Math.abs(hour - Math.round(hour)) * (Math.PI / 6) * at
      const quarter = Math.round(hour) % 3 === 0
      const stroke = at > r * (quarter ? 0.6 : 0.68) && at < r * 0.8 && near < (quarter ? 1.8 : 1)
      const minute = (Math.atan2(y, x) / (Math.PI / 30) + 60.5) % 1
      let ink: MeadowInk = 'chalk'
      if (at > r - 1) ink = 'timber'
      else if (at > r - 5) ink = lit ? 'butter' : 'butterShade'
      else if (at > r - 6) ink = 'timber'
      else if (at > r * 0.83 && at < r * 0.86) ink = 'chalkDeep'
      else if (at <= r * 0.83 && at > r * 0.8 && minute > 0.3 && minute < 0.7) ink = 'chalkDeep'
      else if (stroke) ink = 'window'
      else if (at < r * 0.4) ink = 'cloudWarm'
      pen.dot(cx + x, cy + y, ink)
    }
  }
}

/** Seconds, in frames, between two steps of a dial's long hand, and how many it takes to come round. */
export const DIAL_STEP_F = 60
export const DIAL_STEPS = 60

/** The two hands at `step`, as single px of a square `reach * 2 + 1` wide: the short one a twelfth as fast. */
export function dialHandInk(reach: number, step: number, x: number, y: number): 'timber' | 'butterShade' | null {
  const dx = x - reach
  const dy = y - reach
  if (Math.hypot(dx, dy) < 3.4) return Math.hypot(dx, dy) < 1.6 ? 'butterShade' : 'timber'
  const on = (turn: number, length: number, thick: number): boolean => {
    const a = turn * Math.PI * 2 - Math.PI / 2
    const along = dx * Math.cos(a) + dy * Math.sin(a)
    const off = Math.abs(dy * Math.cos(a) - dx * Math.sin(a))
    return along > -5 && along < length && off < thick * (1 - (0.5 * along) / length)
  }
  // It starts at ten past ten, like the town's clock.
  const minute = 10 + step
  return on(minute / 60, reach * 0.74, 1.8) || on((10 + minute / 60) / 12, reach * 0.48, 2.6) ? 'timber' : null
}

export type VaultDecor = Extract<Decor, { kind: 'clockroom' | 'blindvault' | 'brokenarch' | 'relic' | 'crest' | 'orrery' }>

export function isVaultDecor(d: Decor): d is VaultDecor {
  return ['clockroom', 'blindvault', 'brokenarch', 'relic', 'crest', 'orrery'].includes(d.kind)
}

export function drawVaultDecor(pen: TownPen, d: VaultDecor): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  switch (d.kind) {
    case 'clockroom':
      return drawClockRoom(pen, x, floor, Math.round(d.tiles * TILE), d.height)
    case 'blindvault':
      return drawBlindVault(pen, x, floor, Math.round(d.tiles * TILE), d.height, (d.bay ?? BAY) * TILE)
    case 'brokenarch':
      return drawBrokenArch(pen, d)
    case 'relic':
      return drawRelic(pen, x, floor, d.relic)
    case 'crest':
      return drawCrest(pen, x, floor - d.height)
    case 'orrery':
      return drawOrrery(pen, x, floor, d.height)
  }
}
