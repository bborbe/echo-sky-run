// The bonus world's own look on the level selection: The Thirteenth Hour's snow, night and lamps.
//
// Two pictures live here, both drawn straight onto the menu's 2d canvas with no state and no cache
// (the menu screens are static, so a per-frame paint is cheap and a cached canvas would need an
// invalidation path):
//
//  - the tile view's bonus row band: a strip of navy night sky behind the BONUS WORLD row, with
//    stars, a thin pale-gold horizon, a snow bank along its foot and two amber lanterns hanging at
//    the ends;
//  - the bonus area's map panel: the hilltop town's night — stars over a deep navy sky, snow hills
//    under the pale-gold horizon, two hanging lanterns, and the way in: the great clock's face
//    stopped at 13 with a thirteenth mark on its dial, and the stair behind it climbing into the town.
//
// Everything is deterministic: the stars come from a fixed arithmetic pattern, never `Math.random`,
// so two renders of the same screen are the same pixels.

/** The bonus world's colours on the map and the level selection. */
export const BONUS_LOOK = {
  nightTop: '#070D24',
  nightMid: '#13224C',
  nightBottom: '#1B2C58',
  star: '#DCE8FF',
  starDim: '#8FA8D8',
  starWarm: '#FFF0C8',
  horizon: '#E9D8A6',
  snow: '#F4F9FF',
  snowShade: '#C6D8EE',
  ice: '#7F9CC4',
  iceDark: '#4E668C',
  hillFar: '#1A2A52',
  hillMid: '#20325C',
  hillLit: '#243A68',
  pine: '#12203E',
  lamp: '#FFC65C',
  lampLit: '#FFE9A8',
  lampDark: '#C8893A',
  post: '#1A2744',
  clockFace: '#FFE9B0',
  clockInk: '#1A2238',
  clockRim: '#8E6A12',
  stone: '#4A5878',
  stoneLit: '#6A7A9C',
  stoneShade: '#323E5C',
  outline: '#0A1024',
} as const

type Ctx = Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect' | 'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'strokeStyle' | 'lineWidth'>

/** A hanging lantern: a short dark wire from `topY`, a warm amber head with a lit top, a dark base. */
function lantern(ctx: Ctx, cx: number, topY: number, wire: number): void {
  ctx.fillStyle = BONUS_LOOK.post
  ctx.fillRect(cx, topY, 1, wire)
  const hy = topY + wire
  ctx.fillStyle = BONUS_LOOK.lampDark
  ctx.fillRect(cx - 3, hy, 7, 1)
  ctx.fillStyle = BONUS_LOOK.lamp
  ctx.fillRect(cx - 2, hy + 1, 5, 4)
  ctx.fillStyle = BONUS_LOOK.lampLit
  ctx.fillRect(cx - 1, hy + 2, 3, 2)
  ctx.fillStyle = BONUS_LOOK.post
  ctx.fillRect(cx - 2, hy + 5, 5, 1)
}

/** A fixed scatter of stars inside a box: `count` single pixels, dim and bright alternating. */
function stars(ctx: Ctx, x: number, y: number, w: number, h: number, count: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const sx = x + ((i * 37 + seed * 11 + 5) % Math.max(1, w))
    const sy = y + ((i * 53 + seed * 17 + 3) % Math.max(1, h))
    ctx.fillStyle = i % 5 === 0 ? BONUS_LOOK.starWarm : i % 2 === 0 ? BONUS_LOOK.star : BONUS_LOOK.starDim
    ctx.fillRect(sx, sy, 1, 1)
  }
}

/**
 * The tile view's bonus row: a night-sky band behind the BONUS WORLD heading and its four tiles, with
 * stars above the tiles, a pale-gold horizon line, a snow bank along its foot and two hanging lanterns
 * at the ends. `top` is the row's heading top, `tileTop` its tiles' top, `w` the band's width; the
 * heading and tiles are drawn over it afterwards.
 */
export function drawBonusGridBand(ctx: Ctx, x: number, top: number, w: number, tileTop: number): void {
  const bottom = tileTop + 26 + 2
  const h = bottom - top + 1
  // Rim of snow and ice around the night strip.
  ctx.fillStyle = BONUS_LOOK.snowShade
  ctx.fillRect(x, top, w, 1)
  ctx.fillRect(x, bottom, w, 1)
  ctx.fillRect(x, top + 1, 1, h - 2)
  ctx.fillRect(x + w - 1, top + 1, 1, h - 2)
  // The night sky: deep navy, a little lighter toward the snow.
  ctx.fillStyle = BONUS_LOOK.nightTop
  ctx.fillRect(x + 1, top + 1, w - 2, 12)
  ctx.fillStyle = BONUS_LOOK.nightMid
  ctx.fillRect(x + 1, top + 13, w - 2, bottom - top - 13)
  stars(ctx, x + 2, top + 2, w - 4, 10, Math.max(8, Math.floor(w / 12)), 3)
  // The thin pale-gold line on the horizon, under the heading, then the snow bank at the foot.
  ctx.fillStyle = BONUS_LOOK.horizon
  ctx.fillRect(x + 1, top + 12, w - 2, 1)
  ctx.fillStyle = BONUS_LOOK.snowShade
  ctx.fillRect(x + 1, bottom - 2, w - 2, 1)
  ctx.fillStyle = BONUS_LOOK.snow
  ctx.fillRect(x + 1, bottom - 1, w - 2, 1)
  // Two hanging lanterns at the ends, clear of the centred heading.
  lantern(ctx, x + 8, top + 1, 3)
  lantern(ctx, x + w - 9, top + 1, 3)
}

/** A small snow hill: a low triangle with a snow-lit top, filled from `baseY` up `height` px. */
function hill(ctx: Ctx, cx: number, baseY: number, halfW: number, height: number): void {
  for (let dy = 0; dy < height; dy++) {
    const half = Math.round(((height - dy) / height) * halfW)
    ctx.fillStyle = dy < 2 ? BONUS_LOOK.snowShade : dy < 5 ? BONUS_LOOK.hillLit : BONUS_LOOK.hillMid
    ctx.fillRect(cx - half, baseY - dy, half * 2 + 1, 1)
  }
}

/**
 * The great clock's face stopped at 13, with the stair behind it: the way into the bonus world. The
 * dial carries twelve pale marks and a thirteenth mark in warm amber at the top; its hands stand at
 * 13:00 (the hour hand on the 13th mark, the minute hand straight up). The stair climbs behind the
 * face's right side, each step snow-capped, leading up into the town.
 */
function clockAndStair(ctx: Ctx, cx: number, cy: number, r: number): void {
  // The stair first, so the clock's face stands in front of its foot.
  const steps = 5
  const stepW = 5
  const stepH = 3
  const baseY = cy + r + 10
  for (let i = 0; i < steps; i++) {
    const sx = cx - r - 6 + i * stepW
    const sy = baseY - i * stepH
    ctx.fillStyle = BONUS_LOOK.stone
    ctx.fillRect(sx, sy, stepW + 1, i * stepH + stepH)
    ctx.fillStyle = BONUS_LOOK.snowShade
    ctx.fillRect(sx, sy, stepW + 1, 1)
    ctx.fillStyle = BONUS_LOOK.stoneLit
    ctx.fillRect(sx, sy + 1, 1, i * stepH + stepH - 1)
  }
  // The dial: rim, face, twelve hour marks and the thirteenth in amber.
  ctx.fillStyle = BONUS_LOOK.clockRim
  ctx.fillRect(cx - r, cy - r, r * 2 + 1, r * 2 + 1)
  ctx.fillStyle = BONUS_LOOK.clockInk
  ctx.fillRect(cx - r + 1, cy - r + 1, r * 2 - 1, r * 2 - 1)
  ctx.fillStyle = BONUS_LOOK.clockFace
  ctx.fillRect(cx - r + 2, cy - r + 2, r * 2 - 3, r * 2 - 3)
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2
    const mx = Math.round(cx + Math.sin(angle) * (r - 3))
    const my = Math.round(cy - Math.cos(angle) * (r - 3))
    ctx.fillStyle = i === 0 ? BONUS_LOOK.lampDark : BONUS_LOOK.clockInk
    ctx.fillRect(mx, my, 1, 1)
  }
  // The thirteenth mark: a warm dot just outside the twelve, at the top-right, where 13 would be.
  const a13 = (13 / 12) * Math.PI * 2
  ctx.fillStyle = BONUS_LOOK.lamp
  ctx.fillRect(Math.round(cx + Math.sin(a13) * (r - 1)), Math.round(cy - Math.cos(a13) * (r - 1)), 2, 2)
  // Hands at 13:00 — the minute hand up, the hour hand toward the thirteenth mark.
  ctx.fillStyle = BONUS_LOOK.clockInk
  ctx.fillRect(cx, cy - (r - 4), 1, r - 4)
  const hx = Math.round(cx + Math.sin(a13) * (r - 7))
  const hy = Math.round(cy - Math.cos(a13) * (r - 7))
  ctx.fillRect(Math.min(cx, hx), Math.min(cy, hy), Math.abs(hx - cx) + 1, Math.abs(hy - cy) + 1)
  ctx.fillRect(cx - 1, cy - 1, 3, 3)
}

/**
 * The bonus area's map panel: the hilltop town at the blue hour. A snow-rimmed night panel with
 * stars, snow hills along its foot under the pale-gold horizon line, two hanging lanterns at the
 * right, and the way in on the left — the great clock's face stopped at 13 with its thirteenth mark
 * and the stair behind it. `x, y, w, h` is the panel's box; the heading, the nodes and the trail are
 * drawn over it afterwards.
 */
export function drawBonusMapPanel(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  // Snow and ice rim, then the night sky: deep navy at the top, lighter toward the horizon.
  ctx.fillStyle = BONUS_LOOK.snowShade
  ctx.fillRect(x, y, w, 1)
  ctx.fillRect(x, y + h - 1, w, 1)
  ctx.fillRect(x, y + 1, 1, h - 2)
  ctx.fillRect(x + w - 1, y + 1, 1, h - 2)
  const skyH = Math.floor((h - 2) * 0.62)
  ctx.fillStyle = BONUS_LOOK.nightTop
  ctx.fillRect(x + 1, y + 1, w - 2, skyH)
  ctx.fillStyle = BONUS_LOOK.nightMid
  ctx.fillRect(x + 1, y + 1 + skyH, w - 2, h - 2 - skyH)
  // Stars in the upper sky, a fixed scatter.
  stars(ctx, x + 2, y + 2, w - 4, skyH - 2, Math.floor((w * skyH) / 190), 7)
  // The thin pale-gold horizon line, then the snow hills rising from the panel's foot.
  const horizonY = y + 1 + skyH
  ctx.fillStyle = BONUS_LOOK.horizon
  ctx.fillRect(x + 1, horizonY, w - 2, 1)
  ctx.fillStyle = BONUS_LOOK.nightBottom
  ctx.fillRect(x + 1, horizonY + 1, w - 2, h - 2 - skyH - 1)
  // The hills stay low, clear of the hint line the map draws along the panel's foot.
  const baseY = y + h - 5
  hill(ctx, x + Math.round(w * 0.16), baseY, Math.round(w * 0.16), 7)
  hill(ctx, x + Math.round(w * 0.84), baseY, Math.round(w * 0.2), 9)
  hill(ctx, x + Math.round(w * 0.52), baseY, Math.round(w * 0.3), 5)
  // A low snow bank along the foot, under the hills' feet.
  ctx.fillStyle = BONUS_LOOK.snowShade
  ctx.fillRect(x + 1, y + h - 5, w - 2, 2)
  ctx.fillStyle = BONUS_LOOK.snow
  ctx.fillRect(x + 1, y + h - 3, w - 2, 1)
  // The way in: the clock face stopped at 13 and the stair behind it, on the left of the panel.
  clockAndStair(ctx, x + 28, y + Math.round(h * 0.66), 13)
  // Two hanging lanterns on the right, warm amber against the night.
  lantern(ctx, x + w - 18, y + 40, 6)
  lantern(ctx, x + w - 34, y + 34, 8)
}

