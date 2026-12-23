// Builds the browser-tab icons from Pip's own head — the HEAD mask (rows 1..10, the one
// PIP_SMALL.idle[0] starts with) in src/render/art/pip.ts, coloured through PIP_KEYS and INK
// (src/render/art/palette.ts) — so the icon is the game's art, not a redraw.
// Writes public/favicon.svg (16x16 whole-pixel rects),
// public/favicon-32.png (2x fallback) and public/apple-touch-icon.png (180x180, opaque SKY.top,
// face at 11x with a 2 px margin). Run: node scripts/favicon.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

// Read the source text rather than import it: palette.ts pulls in art-kit.ts, which uses Vite's
// import.meta.glob and cannot load under plain node.
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const pipSrc = read('../src/render/art/pip.ts')
const palSrc = read('../src/render/art/palette.ts')
const head = [...pipSrc.match(/const HEAD: Mask = \[([\s\S]*?)\n\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
const keys = Object.fromEntries([...pipSrc.match(/PIP_KEYS: Keys = \{([\s\S]*?)\n\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]))
const ink = Object.fromEntries([...palSrc.match(/export const INK = \{([\s\S]*?)\n\}/)[1].matchAll(/(\w+): '(#[0-9A-Fa-f]{6})'/g)].map((m) => [m[1], m[2]]))
const skyTop = palSrc.match(/export const SKY = \{[\s\S]*?top: '(#[0-9A-Fa-f]{6})'/)[1]

const W = 16
const H = 16
const TOP = 3 // 10 head rows centred in the 16 grid
const grid = Array.from({ length: H }, () => Array(W).fill(null))
head.slice(1, 11).forEach((row, y) =>
  row.split('').forEach((ch, x) => {
    if (ch !== '.') grid[y + TOP][x] = ink[keys[ch]]
  }),
)

// In the game his body closes the head from below; alone, the chin needs its own outline.
head[10].split('').forEach((ch, x) => {
  if (ch !== '.' && keys[ch] !== 'outline') grid[TOP + 10][x] = ink[keys.o]
})

// Light rim under the outline: on a dark tab (#202124) the sepia outline #2A1E14 vanishes, so the
// ears lose their edge. A 1 px cream ring in the empty border of the 16 grid stays invisible on a
// light tab and keeps the silhouette readable on a dark one. The apple-touch-icon sits on SKY.top
// and keeps the game's own outline alone.
function withRim(face) {
  const out = face.map((row) => [...row])
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (face[y][x]) continue
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => face[y + dy]?.[x + dx])) out[y][x] = ink.cream
    }
  }
  return out
}
const icon = withRim(grid)

// ---- SVG: one rect per horizontal run of one colour, crisp edges, viewBox 0 0 16 16 ----
const rects = []
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const c = icon[y][x]
    if (!c) continue
    let n = 1
    while (x + n < W && icon[y][x + n] === c) n++
    rects.push(`<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`)
    x += n - 1
  }
}
const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">\n` +
  rects.map((r) => `  ${r}\n`).join('') +
  `</svg>\n`
writeFileSync(new URL('../public/favicon.svg', import.meta.url), svg)

// ---- PNG: exact whole-pixel RGBA raster, nearest-neighbour scale, no smoothing ----
function png(pixels, size, scale, offset, background) {
  const px = Buffer.alloc(size * size * 4)
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  if (background) {
    const [r, g, b] = hex(background)
    for (let i = 0; i < size * size; i++) px.set([r, g, b, 255], i * 4)
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = pixels[y][x]
      if (!c) continue
      const [r, g, b] = hex(c)
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = ((offset + y * scale + dy) * size + offset + x * scale + dx) * 4
          px.set([r, g, b, 255], i)
        }
      }
    }
  }
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) px.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4)
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
writeFileSync(new URL('../public/favicon-32.png', import.meta.url), png(icon, 32, 2, 0, null))
writeFileSync(new URL('../public/apple-touch-icon.png', import.meta.url), png(grid, 180, 11, 2, skyTop))
