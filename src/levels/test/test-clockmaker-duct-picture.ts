// The plain pictures of room 4 (the bellows duct), drawn from the model's view with
// src/render/clockmaker-plain.ts: the entry at 16:9 and 4:3, the slit before and after the lever is
// held (both views), and the beat 4 tap's twitch. Written to /tmp/w5-duct/. Run:
//   npx vitest run --project fast src/levels/test/test-clockmaker-duct-picture.test.ts

import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { Pixels } from '../../render/pixel-canvas.ts'
import { paintClockmakerRoom4, type PlainBox } from '../../render/clockmaker-plain.ts'
import { Camera, logicalViewWidth } from '../../render/camera.ts'
import { stepSim, type SimState } from '../../game/sim.ts'
import { CM_FLOOR_Y, CM4_SLIT } from '../../boss/clockmaker.ts'
import { TILE } from '../../physics/constants.ts'
import { clockmakerField, key, ROOM4_PLACE_FRAME, startClockmakerRoom } from './test-clockmaker-player.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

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

function savePng(px: Pixels, path: string): string {
  const w = px.wide
  const h = px.high
  const rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hex = px.at(x, y)
      const n = parseInt(hex.slice(1), 16)
      const at = (y * w + x) * 4
      rgba[at] = (n >> 16) & 255
      rgba[at + 1] = (n >> 8) & 255
      rgba[at + 2] = n & 255
      rgba[at + 3] = 255
    }
  }
  mkdirSync('/tmp/w5-duct', { recursive: true })
  writeFileSync(path, encodePng(w, h, rgba))
  return path
}

/** The camera's left edge for a player box standing still, settled for 240 frames at this view width. */
function cameraLeftFor(player: PlainBox, viewW: number): number {
  const cam = new Camera()
  cam.setViewWidth(viewW)
  cam.reset()
  const roomW = CLOCKMAKER_ROOMS[4].spec.cols * TILE
  for (let f = 0; f < 240; f++) cam.update(player.x, player.y, player.h, roomW, 14 * TILE, 0, true, 1)
  return cam.x
}

function boxOf(sim: SimState): PlainBox {
  const p = sim.player
  return { x: p.x, y: p.y, w: 12, h: p.h }
}

/** Walk left to the wall at the slit, jump and place the ghost at ROOM4_PLACE_FRAME. */
function toSlitSim(): { sim: SimState; placeF: number } {
  const sim = startClockmakerRoom(4, false, 180)
  for (let f = 0; f < 400; f++) {
    const p = sim.player
    if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
    stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
  }
  for (let f = 0; f <= ROOM4_PLACE_FRAME; f++) {
    stepSim(sim, key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME))
  }
  return { sim, placeF: ROOM4_PLACE_FRAME }
}

export interface PictureResult {
  readonly path: string
  readonly width: number
  readonly height: number
  readonly note: string
}

export function paintDuctPictures(): PictureResult[] {
  const out: PictureResult[] = []
  const shot = (name: string, scene: Parameters<typeof paintClockmakerRoom4>[0], note: string): void => {
    const px = paintClockmakerRoom4(scene)
    out.push({ path: savePng(px, `/tmp/w5-duct/${name}.png`), width: px.wide, height: px.high, note })
  }
  // 1. Entry at the flag: 16:9 and 4:3.
  for (const [name, w, h] of [
    ['entry-16x9', 1920, 1080],
    ['entry-4x3', 1024, 768],
  ] as const) {
    const sim = startClockmakerRoom(4, false)
    for (let f = 0; f < 30; f++) stepSim(sim, key(0))
    const viewW = logicalViewWidth(w, h)
    const left = cameraLeftFor(boxOf(sim), viewW)
    shot(name, { view: clockmakerField(sim).view, player: boxOf(sim), echoes: [], cameraLeft: left, cameraWidth: viewW }, `entry at the flag, view ${viewW} px, camera left ${left}`)
  }
  // 2. At the slit before and after the lever is held, 16:9 and 4:3.
  const slit = toSlitSim()
  const before = {
    view: clockmakerField(slit.sim).view,
    player: boxOf(slit.sim),
    echoes: slit.sim.field.echoes.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h })),
  }
  let after: typeof before | null = null
  for (let f = 0; f < 60; f++) {
    stepSim(slit.sim, key(-1, f < 20))
    if (clockmakerField(slit.sim).view.leverHeld) {
      after = {
        view: clockmakerField(slit.sim).view,
        player: boxOf(slit.sim),
        echoes: slit.sim.field.echoes.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h })),
      }
      break
    }
  }
  if (after === null) throw new Error('the lever was never held in the slit picture run')
  for (const [name, w, h] of [
    ['slit-before-16x9', 1920, 1080],
    ['slit-before-4x3', 1024, 768],
  ] as const) {
    const viewW = logicalViewWidth(w, h)
    const left = cameraLeftFor(before.player, viewW)
    shot(name, { ...before, cameraLeft: left, cameraWidth: viewW }, `slit before the lever is held, view ${viewW} px, camera left ${left}`)
  }
  for (const [name, w, h] of [
    ['slit-after-16x9', 1920, 1080],
    ['slit-after-4x3', 1024, 768],
  ] as const) {
    const viewW = logicalViewWidth(w, h)
    const left = cameraLeftFor(after.player, viewW)
    shot(name, { ...after, cameraLeft: left, cameraWidth: viewW }, `slit after the lever is held, view ${viewW} px, camera left ${left}`)
  }
  // 3. Beat 4: the bird taps the lever and the wire and shutter twitch (drawing only).
  const tap = startClockmakerRoom(4, false, 180)
  for (let f = 0; f < 20 && clockmakerField(tap).view.cycleF !== 188; f++) stepSim(tap, key(0))
  const tv = clockmakerField(tap).view
  const viewW = logicalViewWidth(1920, 1080)
  const tleft = cameraLeftFor(boxOf(tap), viewW)
  shot('beat4-twitch-16x9', { view: tv, player: boxOf(tap), echoes: [], cameraLeft: tleft, cameraWidth: viewW }, `beat 4 tap at cycle ${tv.cycleF}: leverClick ${tv.leverClick}, wire twitch ${tv.wire?.twitchPx ?? 0}, shutter twitch ${tv.shutter?.twitchPx ?? 0}, shutter open ${tv.shutter?.open === true}, wire lit ${tv.wire?.lit === true}`)
  return out
}
