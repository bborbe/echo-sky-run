// The still preview behind the tile view: one rendered frame of each catalogue level, built from the
// level's own rows and cached, so moving focus is a blit rather than a re-render. Two framings share
// this one renderer: the opening state (the full-screen preview) and the level's declared hero spot
// (each tile's thumbnail), so a tile shows its set piece rather than the patch of ground every level
// opens on.
//
// It never advances a simulation: `createSim` builds the opening state and the painter draws it.
// The live game is halted while the tile view is up, and nothing here steps anything either — the
// preview is lock-agnostic too (it takes a level id, never a lock flag), so a dimmed tile still
// previews.

import { createSim, type SimRules, type SimState } from '../game/sim.ts'
import { artKitFor } from '../levels/art-kit.ts'
import { findLevel, type HeroSpot, type LevelEntry } from '../levels/catalogue.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { TILE } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import type { MenuItem } from '../ui/screens.ts'
import { SKY, skyFor } from './art/palette.ts'
import { artCanvas } from './art-store.ts'
import { Camera, VIEW_H } from './camera.ts'
import { tilePreviewBandCenter } from './menu-layout.ts'
import { Juice } from './juice.ts'
import { viewSettles } from './view-rest.ts'
import type { LevelSign } from '../game/echo-rooms.ts'
import type { HoleLampSpec } from './hole-lamps.ts'
import type { RoomPicture } from './room-pictures.ts'
import type { GlassCase } from './glass-case.ts'
import type { WorldPainter, WorldState } from './world.ts'

/** Which spot a still is framed on: the level's opening state, or its declared set piece. */
export type StillFraming = 'spawn' | 'hero'

/** One level's opening state, ready to paint. `sim` is kept so a test can prove it was never stepped. */
export interface PreviewSource {
  readonly level: LevelEntry
  readonly map: TileMap
  readonly state: WorldState
  readonly sim: SimState
}

/** A rendered still and the camera it was framed at. */
export interface PreviewFrame {
  readonly canvas: HTMLCanvasElement
  readonly cameraX: number
  readonly cameraY: number
}

/**
 * The opening state of a level: the same sim the game starts from, never stepped. Every field the
 * world painter reads is filled from that sim, so the still shows the level's real tiles, enemies
 * and spawn rather than a hand-drawn image.
 */
export function previewSource(level: LevelEntry): PreviewSource {
  return {
    level,
    ...previewSourceForRows(level.rows, simRulesFor(level.id), {
      returnPuff: level.returnPuff === true,
      glassCases: level.glassCases,
      doorRattle: level.doorRattle === true,
      gateFlashOnPress: level.gateFlashOnPress === true,
      echoSpeedLines: level.echoSpeedLines === true,
      signs: level.signs,
      roomPictures: level.roomPictures,
      holeLamps: level.holeLamps,
      sawWarningOutline: level.sawWarningOutline === true,
      cableEdge: level.cableEdge === true,
    }),
  }
}

/** The drawing-only metadata a preview source carries: the level's own declared fields. */
export interface PreviewDraw {
  readonly returnPuff?: boolean
  readonly glassCases?: readonly GlassCase[]
  readonly doorRattle?: boolean
  readonly gateFlashOnPress?: boolean
  readonly echoSpeedLines?: boolean
  /** The level's own sign boards (B-2), from its draw metadata. */
  readonly signs?: readonly LevelSign[]
  /** The plain look's pictures beyond the tiles (`roomPictures`). */
  readonly roomPictures?: readonly RoomPicture[]
  /** B-4's shoulder lamps. Drawing only. */
  readonly holeLamps?: readonly HoleLampSpec[]
  /** B-4's tall blade warning outline. Drawing only. */
  readonly sawWarningOutline?: boolean
  /** B-4's pale edge on the unlit cables. Drawing only. */
  readonly cableEdge?: boolean
}

/**
 * The same opening state from tile rows alone, for a caller that has rows but no `LevelEntry` — the
 * `test-` rooms are not in the catalogue, and the whole-level map renders them from their rows.
 */
export function previewSourceForRows(rows: readonly string[], rules: SimRules, draw: PreviewDraw = {}): Omit<PreviewSource, 'level'> {
  const map = parseLevel(rows)
  const sim = createSim(map, undefined, rules)
  const state: WorldState = {
    map,
    signs: draw.signs,
    roomPictures: draw.roomPictures,
    holeLamps: draw.holeLamps,
    sawWarningOutline: draw.sawWarningOutline === true ? true : undefined,
    cableEdge: draw.cableEdge === true ? true : undefined,
    player: sim.player,
    prevX: sim.player.x,
    prevY: sim.player.y,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    cargo: sim.cargo.cargo,
    gullGuards: sim.rules.gullGuards,
    relicCoins: sim.relicCoins,
    timedDoors: sim.timedDoors,
    pendulums: sim.pendulums,
    // The level's own cue metadata: the cable of a declared gear pair, the room checkpoints the return
    // puff reads, and the puff itself where the level declares it.
    gateCues: sim.rules.gateCues,
    checkpoints: sim.checkpoints,
    returnPuff: draw.returnPuff === true ? true : undefined,
    glassCases: draw.glassCases,
    doorRattle: draw.doorRattle === true ? true : undefined,
    gateFlashOnPress: draw.gateFlashOnPress === true ? true : undefined,
    echoSpeedLines: draw.echoSpeedLines === true ? true : undefined,
    frames: 0,
    usedBlocks: sim.usedBlocks,
    tick: 0,
    alpha: 1,
    power: sim.power,
    invuln: 0,
    checkpointClaimed: false,
    respawnX: 0,
    superCheckpoint: sim.superCheckpoint,
    secretSwitchDown: false,
    // The still carries the level's boss, so its own goal hide applies; the preview has no fight.
    hideGoal: rules.boss?.hidesGoal === true,
    pose: 'idle',
    poseFrame: 0,
    facing: 1,
    juice: new Juice(),
  }
  return { map, state, sim }
}

/**
 * A running sim as the world painter reads it — the live preview's frame, one fixed step at a time.
 * The still above freezes an unstepped sim; this is the same conversion for a sim that is moving, so
 * the tiles behind the menu show the level playing rather than a photograph of it.
 *
 * `prevX` / `prevY` come from the caller, which keeps the step before the current one so the painter
 * blends between them exactly as it does for the player's own run. `reducedMotion` is the player's setting:
 * the tiles keep it as the game does.
 */
export function worldStateOf(
  sim: SimState,
  prevX: number,
  prevY: number,
  reducedMotion = false,
  hideGoal = sim.boss?.hidesGoal === true,
  draw: PreviewDraw = {},
): WorldState {
  const juice = new Juice()
  juice.reducedMotion = reducedMotion
  // A preview that keeps its boss (1-B's fight) draws it through its own sprite list; every other
  // preview has no boss, so the fields stay undefined as before and no sprite list is allocated. The
  // setting reaches the preview's boss as it does the live game's, before its sprites are read.
  if (sim.boss !== null) sim.boss.setReducedMotion?.(reducedMotion)
  const boss = sim.boss === null ? null : sim.boss.status()
  return {
    map: sim.map,
    signs: draw.signs,
    roomPictures: draw.roomPictures,
    holeLamps: draw.holeLamps,
    sawWarningOutline: draw.sawWarningOutline === true ? true : undefined,
    cableEdge: draw.cableEdge === true ? true : undefined,
    player: sim.player,
    prevX,
    prevY,
    echoes: sim.field.echoes,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    cargo: sim.cargo.cargo,
    gullGuards: sim.rules.gullGuards,
    relicCoins: sim.relicCoins,
    timedDoors: sim.timedDoors,
    pendulums: sim.pendulums,
    gateCues: sim.rules.gateCues,
    checkpoints: sim.checkpoints,
    returnPuff: draw.returnPuff === true ? true : undefined,
    glassCases: draw.glassCases,
    doorRattle: draw.doorRattle === true ? true : undefined,
    gateFlashOnPress: draw.gateFlashOnPress === true ? true : undefined,
    echoSpeedLines: draw.echoSpeedLines === true ? true : undefined,
    frames: sim.frames,
    usedBlocks: sim.usedBlocks,
    tick: sim.frames,
    alpha: 1,
    power: sim.power,
    invuln: sim.invuln,
    checkpointClaimed: false,
    respawnX: sim.respawn.x,
    superCheckpoint: sim.superCheckpoint,
    secretSwitchDown: sim.secretSwitchTouched,
    hideGoal,
    bossSprites: boss?.sprites,
    fistsEntrance: boss?.entrance === true,
    bossShows: (boss?.endingFrame ?? -1) >= 0,
    // A background run has no animator of its own: a moving Pip runs, a still one idles, and the
    // frame counter drives the cycle so the walk does not freeze mid-stride.
    pose: sim.player.vx === 0 ? 'idle' : 'run',
    poseFrame: Math.floor(sim.frames / 6),
    facing: sim.player.vx < 0 ? -1 : 1,
    juice,
  }
}

/**
 * The camera that frames a level's opening state — its spawn horizontally, clamped to the level's
 * bounds, and vertically on Pip in the free band below the tile list, exactly as the live preview
 * frames him, so the still and the live run sit in the same place and the picture does not jump
 * when one takes over from the other.
 */
export function previewCamera(map: TileMap, player: PlayerState, viewW: number): { x: number; y: number } {
  const camera = new Camera()
  camera.setViewWidth(viewW)
  camera.update(player.x, player.y, player.h, map.cols * TILE, map.rows * TILE)
  return { x: Math.round(camera.x), y: Math.round(player.y + player.h / 2 - tilePreviewBandCenter()) }
}

/** A move of Pip this far in one frame is a respawn, not a step: he runs at most 3 px a frame. */
const PREVIEW_RESPAWN_PX = 4 * TILE

/**
 * The sky band painted behind a tile's thumbnail: the base sky, except on World 3's cave (the
 * prism-hollow kit), whose own dark sky keeps a bright band from promising daylight in a cave. Every
 * other level keeps the base band it always had, so no other small picture moves by a pixel.
 */
export function tileSkyBand(levelId: string | undefined): { readonly mid: string; readonly horizon: string } {
  if (levelId !== undefined) {
    const kit = artKitFor(levelId)?.name
    // Prism Hollow's cave and The Thirteenth Hour's blue hour use their own dark skies behind the crop.
    if (kit === 'prism-hollow' || kit === 'thirteenth-hour') {
      const sky = skyFor(levelId)
      return { mid: sky.mid, horizon: sky.horizon }
    }
  }
  return { mid: SKY.mid, horizon: SKY.horizon }
}

/**
 * The live preview's camera: ONE `Camera` carried from frame to frame behind the tile view, moving
 * horizontally as the game's own camera does — with Pip's speed, whether the view settles under
 * him (`viewSettles`) and the frame's time — and framed vertically so Pip stays in the free band
 * below the tile list. A fresh camera per frame would drop the look-ahead. Because the vertical
 * framing follows Pip's centre, the preview moves up and down with his jumps.
 *
 * It starts anew when the focused level changes, when the preview's run starts over, when Pip jumps
 * far across the level (a respawn), and after the tile view was closed and opened again (`close`).
 * Pure and DOM-free, so the framing is a unit test; it allocates nothing per frame.
 */
export class PreviewCamera {
  private readonly camera = new Camera()
  private levelId: string | null = null
  private lastMap: TileMap | null = null
  private lastFrames = 0
  private lastX = 0
  private lastY = 0
  private open = false

  /** The tile view is not showing a live preview any more: the next one starts the camera over. */
  close(): void {
    this.open = false
  }

  /** Follow the preview's Pip one frame. `dt` is the time since the last frame, in 60 Hz frames. */
  update(levelId: string, state: WorldState, viewW: number, dt: number): void {
    const player = state.player
    const far = Math.abs(player.x - this.lastX) > PREVIEW_RESPAWN_PX || Math.abs(player.y - this.lastY) > PREVIEW_RESPAWN_PX
    if (!this.open || this.levelId !== levelId || state.map !== this.lastMap || state.frames < this.lastFrames || far) {
      this.camera.reset()
      this.levelId = levelId
      this.lastMap = state.map
    }
    this.open = true
    this.lastFrames = state.frames
    this.lastX = player.x
    this.lastY = player.y
    this.camera.setViewWidth(viewW)
    const px = state.prevX + (player.x - state.prevX) * state.alpha
    const py = state.prevY + (player.y - state.prevY) * state.alpha
    this.camera.update(
      px,
      py,
      player.h,
      state.map.cols * TILE,
      state.map.rows * TILE,
      player.vx,
      viewSettles(player, state.echoes, state.cargo),
      dt,
    )
    // The tile list leaves a band at the bottom of the view free for Pip, so the preview is framed
    // vertically on him inside that band rather than on the game's own rest line — otherwise the
    // list covers him as he runs across the level. Horizontally the camera is still the game's.
    this.camera.y = py + player.h / 2 - tilePreviewBandCenter()
  }

  /** Left edge of the view, in whole pixels. */
  get x(): number {
    return Math.round(this.camera.x)
  }

  /** Top edge of the view, in whole pixels. */
  get y(): number {
    return Math.round(this.camera.y)
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high))
}

/**
 * The camera that frames a level's hero spot: the set piece centred, then clamped so the still never
 * shows past the level's edge. It reads the spot and the map, never the player, so it is a pure
 * framing rule a test can pin.
 */
export function heroCamera(map: TileMap, hero: HeroSpot, viewW: number): { x: number; y: number } {
  const x = clamp(hero.x - viewW / 2, 0, Math.max(0, map.cols * TILE - viewW))
  const y = clamp(hero.y - VIEW_H / 2, 0, Math.max(0, map.rows * TILE - VIEW_H))
  return { x: Math.round(x), y: Math.round(y) }
}

/** A source rectangle inside a still. */
export interface CropRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * How wide a tile's crop reads from the hero-framed still, in logical pixels — 15 tiles, so a set
 * piece arrives with the ground either side of it. A crop the width of the thumbnail itself would
 * show only the middle of a gap and nothing else.
 */
export const HERO_CROP_W = 240

/**
 * Where a tile's thumbnail reads from a hero-framed still: a crop centred on the hero spot's screen
 * position, kept whole inside the still. Centring is what makes the set piece the subject; the clamp
 * is what stops a spot near a level edge from cropping past it.
 */
export function heroCropRect(
  camera: { readonly x: number; readonly y: number },
  hero: HeroSpot,
  viewW: number,
  cropW: number,
  cropH: number,
): CropRect {
  const w = Math.min(cropW, viewW)
  const h = Math.min(cropH, VIEW_H)
  const x = clamp(Math.round(hero.x - camera.x - w / 2), 0, Math.max(0, viewW - w))
  const y = clamp(Math.round(hero.y - camera.y - h / 2), 0, Math.max(0, VIEW_H - h))
  return { x, y, w, h }
}

/** The level the tile view's focused tile starts, or null when the view has no tile row. */
export function focusedLevelId(view: { readonly items: readonly MenuItem[]; readonly index: number }): string | null {
  return view.items[view.index]?.level ?? null
}

/**
 * One rendered still per (level, framing, view width). The opening state is built once per level, so
 * the painter's baked level tiles survive a resize; the canvas is rebuilt only when the logical width
 * changes. The spawn still and the hero still are separate entries under the same renderer, so a
 * thumbnail framed on a set piece can never be served the spawn-framed canvas.
 */
export class PreviewCache {
  private readonly painterFor: (levelId: string) => WorldPainter
  private readonly sources = new Map<string, PreviewSource>()
  private readonly frames = new Map<string, { viewW: number; canvas: HTMLCanvasElement; cameraX: number; cameraY: number }>()
  private readonly thumbnails = new Map<
    string,
    { viewW: number; width: number; height: number; canvas: HTMLCanvasElement }
  >()

  constructor(painterFor: (levelId: string) => WorldPainter) {
    this.painterFor = painterFor
  }

  /** The focused level's spawn-framed still, rendered on first use and cached for every later focus move. */
  frameFor(levelId: string, viewW: number): PreviewFrame | null {
    return this.still(levelId, viewW, 'spawn')
  }

  /** The level's hero-framed still — the same renderer, framed on its declared set piece. */
  heroFrameFor(levelId: string, viewW: number): PreviewFrame | null {
    return this.still(levelId, viewW, 'hero')
  }

  /**
   * The tile's thumbnail: a crop of the hero-framed still, centred on the hero spot and scaled down
   * nearest-neighbour. It is the same painter that draws the full-screen still, so the tile and the
   * background preview can never drift apart; only the framing and the crop differ.
   */
  thumbnailFor(levelId: string, viewW: number, width: number, height: number): HTMLCanvasElement | null {
    const key = `${levelId}@${width}x${height}`
    const cached = this.thumbnails.get(key)
    if (cached !== undefined && cached.viewW === viewW) return cached.canvas
    const source = this.source(levelId)
    if (source === null) return null
    const frame = this.heroFrameFor(levelId, viewW)
    if (frame === null) return null
    const cropW = HERO_CROP_W
    const cropH = Math.round((cropW * height) / width)
    const crop = heroCropRect({ x: frame.cameraX, y: frame.cameraY }, source.level.hero, viewW, cropW, cropH)
    const canvas = artCanvas(width, height, (ctx) => {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(frame.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height)
    })
    this.thumbnails.set(key, { viewW, width, height, canvas })
    return canvas
  }

  private still(levelId: string, viewW: number, framing: StillFraming): PreviewFrame | null {
    const key = `${levelId}:${framing}`
    const cached = this.frames.get(key)
    if (cached !== undefined && cached.viewW === viewW) return cached
    const source = this.source(levelId)
    if (source === null) return null
    const camera =
      framing === 'hero'
        ? heroCamera(source.map, source.level.hero, viewW)
        : previewCamera(source.map, source.state.player, viewW)
    const canvas = artCanvas(viewW, VIEW_H, (ctx) => {
      ctx.imageSmoothingEnabled = false
      this.painterFor(levelId).draw(ctx, viewW, camera.x, camera.y, source.state)
    })
    const frame = { viewW, canvas, cameraX: camera.x, cameraY: camera.y }
    this.frames.set(key, frame)
    return frame
  }

  /** The cached source for a level, so the renderer can read its props and height for the painted layer. */
  sourceFor(levelId: string): PreviewSource | null {
    return this.source(levelId)
  }

  private source(levelId: string): PreviewSource | null {
    const cached = this.sources.get(levelId)
    if (cached !== undefined) return cached
    const level = findLevel(levelId)
    if (level === undefined) return null
    const source = previewSource(level)
    this.sources.set(levelId, source)
    return source
  }
}
