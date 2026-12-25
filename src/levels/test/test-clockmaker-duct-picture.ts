// A plain picture of the bellows duct room (simple shapes only, no artwork): the left wall with the
// glazed slit and the duct, the wind streaks into it, the lever, the shutter, the key, the ledge with
// the flag and the lamp, Pip jumping at the wall and his ghost 10 px into the slit. Writes a PNG to
// /tmp/w5-duct/room4-duct.png. Run: npx vitest run --project fast src/levels/test/test-clockmaker-duct-picture.test.ts

import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { Pixels } from '../../render/pixel-canvas.ts'
import {
  DUCT_BODY,
  DUCT_BOTTOM_FILLER,
  DUCT_COLS,
  DUCT_FLOOR_Y,
  DUCT_KEY,
  DUCT_LAMP,
  DUCT_LEDGE,
  DUCT_LEVER,
  DUCT_ROWS,
  DUCT_SHUTTER,
  DUCT_SLIT,
  DUCT_SPAWN,
  DUCT_TOP_FILLER,
  DUCT_WALL_X,
} from './test-clockmaker-duct.ts'
import { TILE } from '../../physics/constants.ts'

const S = 2

function crc32(data: Uint8Array): number {
  let c = ~0
  for (let i = 0; i < data.length; i++) {
    c ^= data[i]!
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([len, body, crc])
}

function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0
    Buffer.from(rgba.subarray(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1)
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))])
}

export function paintDuctRoom(): string {
  const W = DUCT_COLS * TILE
  const H = DUCT_ROWS * TILE
  const px = new Pixels(W * S, H * S)
  const ctx = px.ctx
  const rect = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x * S), Math.round(y * S), Math.round(w * S), Math.round(h * S))
  }
  // Sky.
  rect(0, 0, W, H, '#1b2440')
  // Room walls and floor from the map: solid cells.
  for (let r = 0; r < DUCT_ROWS; r++) {
    for (let c = 0; c < DUCT_COLS; c++) {
      const wall = c === 0 || c === DUCT_COLS - 1
      const leftBlock = c >= 1 && c <= 8 && (r <= 6 || r >= 9)
      const floor = r >= 12 && c >= 9 && c <= 28
      const ledge = r === 4 && c >= 18 && c <= 22
      if (wall || leftBlock || floor || ledge) rect(c * TILE, r * TILE, TILE, TILE, ledge ? '#8a5a3c' : '#5b6472')
    }
  }
  // The slit's wall fillers (real solids narrowing the duct to 13 px).
  rect(DUCT_TOP_FILLER.x, DUCT_TOP_FILLER.y, DUCT_TOP_FILLER.w, DUCT_TOP_FILLER.h, '#5b6472')
  rect(DUCT_BOTTOM_FILLER.x, DUCT_BOTTOM_FILLER.y, DUCT_BOTTOM_FILLER.w, DUCT_BOTTOM_FILLER.h, '#5b6472')
  // The glazed duct cavity: x 16..144, y 124..137, a light glass tint with a border.
  rect(DUCT_SLIT.x, DUCT_SLIT.y, DUCT_SLIT.w, DUCT_SLIT.h, '#2d4a63')
  rect(DUCT_SLIT.x, DUCT_SLIT.y, DUCT_SLIT.w, 1, '#7fd4ff')
  rect(DUCT_SLIT.x, DUCT_SLIT.y + DUCT_SLIT.h - 1, DUCT_SLIT.w, 1, '#7fd4ff')
  // Wind streaks into the duct, always visible, blowing left: arrows at 4 heights.
  for (let i = 0; i < 7; i++) {
    const y = 126 + (i % 3) * 3
    const x0 = 132 - i * 16
    rect(x0, y, 10, 1, '#bfe9ff')
    rect(x0 - 2, y - 1, 1, 3, '#bfe9ff')
    rect(x0 - 1, y, 1, 1, '#bfe9ff')
  }
  // The lever spanning the slit at x 96..112.
  rect(DUCT_LEVER.x, DUCT_LEVER.y, DUCT_LEVER.w, DUCT_LEVER.h, '#e06c3a')
  rect(DUCT_LEVER.x + 6, DUCT_LEVER.y + 4, 4, DUCT_LEVER.h - 8, '#ffd166')
  // The shutter (drawn closed: red bars) and the key behind it.
  rect(DUCT_SHUTTER.x, 0, DUCT_SHUTTER.w, DUCT_FLOOR_Y, '#c0392b')
  for (let y = 0; y < DUCT_FLOOR_Y; y += 8) rect(DUCT_SHUTTER.x, y, DUCT_SHUTTER.w, 2, '#7b241c')
  rect(DUCT_KEY.x, DUCT_KEY.y, DUCT_KEY.w, DUCT_KEY.h, '#f4d03f')
  rect(DUCT_KEY.x + 8, DUCT_KEY.y + 4, 6, 4, '#9a7d0a')
  // The Clockmaker's body at the right end.
  rect(DUCT_BODY.x, DUCT_BODY.y, DUCT_BODY.w, DUCT_BODY.h, '#4a235a')
  // The ledge's underside line, the lamp on the ledge, the flag on the ledge.
  rect(DUCT_LEDGE.x, DUCT_LEDGE.y + DUCT_LEDGE.h - 2, DUCT_LEDGE.w, 2, '#5a3a24')
  rect(DUCT_LAMP.col * TILE, (DUCT_LAMP.row - 2) * TILE, TILE, 2 * TILE, '#f1c40f')
  rect(DUCT_LAMP.col * TILE + 5, (DUCT_LAMP.row - 2) * TILE + 8, 6, 10, '#fff2a8')
  rect(DUCT_SPAWN.col * TILE + 2, (DUCT_SPAWN.row - 1) * TILE, 2, 2 * TILE, '#ecf0f1')
  rect(DUCT_SPAWN.col * TILE + 4, (DUCT_SPAWN.row - 1) * TILE + 2, 10, 6, '#2ecc71')
  // Pip jumping against the wall at the slit height (small: 12 x 14, feet at 128) and his ghost
  // (32 x 4 at his feet: x 134..166, y 128..132, 10 px inside the slit).
  rect(DUCT_WALL_X, 128 - 14, 12, 14, '#3498db')
  rect(DUCT_WALL_X - 10, 128, 32, 4, '#8fe3ff')
  rect(DUCT_WALL_X - 10, 128, 10, 4, '#d6f5ff')
  // A second, translucent mark of the mouth line.
  rect(DUCT_WALL_X - 1, DUCT_SLIT.y, 1, DUCT_SLIT.h, '#7fd4ff')

  const rgba = new Uint8Array(W * S * H * S * 4)
  for (let y = 0; y < H * S; y++) {
    for (let x = 0; x < W * S; x++) {
      const hex = px.at(x, y)
      const n = parseInt(hex.slice(1), 16)
      const at = (y * W * S + x) * 4
      rgba[at] = (n >> 16) & 255
      rgba[at + 1] = (n >> 8) & 255
      rgba[at + 2] = n & 255
      rgba[at + 3] = 255
    }
  }
  mkdirSync('/tmp/w5-duct', { recursive: true })
  const path = '/tmp/w5-duct/room4-duct.png'
  writeFileSync(path, encodePng(W * S, H * S, rgba))
  return path
}
