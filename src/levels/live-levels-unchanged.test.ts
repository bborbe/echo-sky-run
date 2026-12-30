/**
 * Every live level looks and plays as it did on master — the regression lock for shared drawing, view
 * and shell code. A change meant for one room or one new level must not move a shipped one.
 *
 * For each live level with a recorded replay (`RATING_INPUTS`), the replay plays through the real
 * `stepSim` and is compared with `live-levels-unchanged.baseline.json`:
 *   sim      a hash of Pip, the Echoes, enemies, doors, counters, the level's own room state and the
 *            messages the sim gives to drawing and sound (hints, popups, sound events) every 60
 *            frames, plus the end frame;
 *   view     the camera's x and y every frame at both view widths the game uses (398 px 16:9 and
 *            358 px 16:10), hashed every 60 frames;
 *   drawing  the play-layer frame painted through the level's own `WorldPainter` on the project's
 *            test canvas (`Pixels`) at 10 evenly spread frames plus up to 8 event frames — a few
 *            frames after every change of an enemy's state, lamp, ghost, switch, door, room, power or
 *            popup — hashed.
 *
 * Levels with lamps (5-1, 5-2) also play an idle and wrong-try run: in each room stand still about
 * 10 s, waste one ghost (jump then press the Echo key) and stand still again, then die once and wait.
 * That run compares sim, view, drawing, the popups and the sounds the sim emits for the same state.
 *
 * The drawing state mirrors the browser shell's assembly in `src/main.ts` (`frame`), which cannot be
 * imported here: it touches the DOM at module load and builds its state inline from shell-local
 * values. The metadata fields come from `levelDrawMeta`, the same helper the shell calls; the sim's
 * message fields are passed through as the shell passes them.
 *
 * Re-recording is allowed only when a change to a live level is wanted, and the pull request names
 * it. To re-record on purpose:
 *   RECORD_LIVE_LEVELS=1 npx vitest run --project fast --fsModuleCache=false src/levels/live-levels-unchanged.test.ts
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { roomSoundsOf, SoundWatcher } from '../audio/events.ts'
import type { Enemy } from '../game/enemies.ts'
import { HarbourWatch } from '../game/harbour-watch.ts'
import { echoRoomAtColumn, roomEchoLimit, roomLamps, roomStartSupply } from '../game/echo-rooms.ts'
import { createSim, PENDULUM_PASS_F, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import * as cameraModule from '../render/camera.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, lookRight, lookTop, VIEW_H, type CameraLook } from '../render/camera.ts'
import { levelDrawMeta, type LevelDrawMeta } from '../render/draw-meta.ts'
import { chaserFlashAt, stepChaserFlash, type ChaserFlashMap } from '../render/chaser-flash.ts'
import { Juice } from '../render/juice.ts'
import { installPixelCanvas, Pixels } from '../render/pixel-canvas.ts'
import { painterForLevel } from '../render/painters.ts'
import { PipAnimator } from '../render/pose.ts'
import { viewSettles } from '../render/view-rest.ts'
import { WarpFx } from '../render/warp-fx.ts'
import type { WorldState } from '../render/world.ts'
import { defaultSettings } from '../settings/settings.ts'
import { keyName } from '../ui/bindings.ts'
import { artKitFor } from './art-kit.ts'
import { findLevel, LEVEL_CATALOGUE } from './catalogue.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { simRulesFor } from './sim-rules.ts'

/** The two logical view widths the game is checked at: 16:9 (398) and 16:10 (358). */
const VIEW_WIDTHS = [398, 358] as const
/** Frames painted per level from the even spread. */
const DRAW_COUNT = 10
/** Most event-driven frames painted per level. */
const EVENT_DRAW_CAP = 8
/** Frames per hash chunk. */
const CHUNK = 60
/** A live level the lock does not cover: no recorded replay fixture exists for it. */
const NOT_COVERED = ['1-B', '1-S', '2-B', '2-S', '3-B', '4-B', '4-S', '5-B', 'B-1', 'B-2', 'B-3', 'B-4'] as const
/** The sim's message fields that are handed to drawing or sound, read only when true. */
const MESSAGE_KEYS = [
  'signSeen',
  'hintSeen',
  'warpRefused',
  'warpFired',
  'echoLimitRefused',
  'echoLimitBlocked',
  'plateRefused',
  'lampHint',
] as const
/** What an event-driven frame is scheduled after. */
const EVENT_KINDS = ['enemy', 'lamp', 'ghost', 'switch', 'door', 'room', 'power', 'popup'] as const
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
/** The camera's downward-look opt-in, read only when the camera has it (older branches do not). */
function lookTopDown(looks: readonly CameraLook[] | undefined, playerX: number, playerY: number): boolean {
  const fn = (cameraModule as unknown as { lookTopDown?: (l: readonly CameraLook[] | undefined, x: number, y: number) => boolean })
    .lookTopDown
  return fn === undefined ? false : fn(looks, playerX, playerY)
}
/** The camera's hold in the air, read the same way. */
function lookInAir(looks: readonly CameraLook[] | undefined, playerX: number, playerY: number): boolean {
  const fn = (cameraModule as unknown as { lookInAir?: (l: readonly CameraLook[] | undefined, x: number, y: number) => boolean }).lookInAir
  return fn === undefined ? false : fn(looks, playerX, playerY)
}
/** The camera's own bottom margin for a look, read the same way. */
function lookBottomMarginOf(looks: readonly CameraLook[] | undefined, playerX: number, playerY: number): number | undefined {
  const fn = (cameraModule as unknown as { lookBottomMargin?: (l: readonly CameraLook[] | undefined, x: number, y: number) => number | undefined }).lookBottomMargin
  return fn === undefined ? undefined : fn(looks, playerX, playerY)
}
/** The look's hold-margin opt-in, read the same way (older branches do not have it). */
function lookHoldMarginOf(looks: readonly CameraLook[] | undefined, playerX: number, playerY: number): boolean {
  const fn = (cameraModule as unknown as { lookHoldMargin?: (l: readonly CameraLook[] | undefined, x: number, y: number) => boolean }).lookHoldMargin
  return fn === undefined ? false : fn(looks, playerX, playerY)
}
/** Named spots a level's look is checked at, beyond the spread and event frames. */
const NAMED_SAMPLES: Readonly<Record<string, readonly { name: string; when: (sim: SimState, meta: LevelDrawMeta) => boolean }[]>> = {
  '5-3': [
    { name: '3b window', when: (sim) => sim.player.x >= 81 * TILE && sim.player.x <= 84 * TILE },
    { name: '4b deck', when: (sim, meta) => lookTopDown(meta.looks, sim.player.x, sim.player.y) },
  ],
}
/**
 * Fields the shell hands `renderer.draw` that this lock does not pass, each with its reason. Every
 * other field main.ts builds must be produced by `drawState` — the check below enforces it.
 */
const SHELL_FIELDS: Readonly<Record<string, string>> = {
  level: 'the renderer picks the painter from level; the lock calls painterForLevel(id) directly',
  paused: 'Renderer shell field; the lock paints through WorldPainter',
  runSeconds: 'Renderer shell field; the lock paints through WorldPainter',
  bestSeconds: 'Renderer shell field; the lock paints through WorldPainter',
  menu: 'Renderer shell field; the lock paints through WorldPainter',
  preview: 'Renderer shell field; the lock paints through WorldPainter',
  lampFly: 'display-only lamp flight, advanced by the shell outside the sim',
  lampTake: 'display-only lamp take, advanced by the shell outside the sim',
  ghosts: 'recorded best-run ghosts, shell state',
  fixture: 'test-only fixture scene',
  keeperClock: 'Prism Keeper boss only',
  keeperLook: 'Prism Keeper boss only',
  fanClock: 'Stormwright boss only',
  beltsFlipped: 'Stormwright boss only',
  beltsStopped: 'Stormwright boss only',
  ox: 'Stormwright boss only',
  fistsEntrance: 'boss only',
  ribbon: 'boss only',
  bossShows: 'boss only',
  clockmaker: 'Clockmaker boss only',
  echoMouths: '5-B room 4 duct mouth only',
  pendulumFrame: 'Clockmaker boss only: his third room swings on the fight clock',
  viewAt: 'boss only',
  viewShare: 'boss only',
  hideGoal: 'boss only',
  keepY: 'boss only',
  dusk: 'boss only',
  echoMiss: 'display-only ghost miss mark, advanced by the shell outside the sim',
}

const BASELINE_PATH = fileURLToPath(new URL('./live-levels-unchanged.baseline.json', import.meta.url))
const RECORD = process.env.RECORD_LIVE_LEVELS === '1'

interface DrawSample {
  readonly frame: number
  readonly hash: string
  /** What this frame was painted for: a change it follows, or the phase of an idle run. */
  readonly note?: string
}
interface LevelLock {
  readonly sim: readonly string[]
  readonly view: Readonly<Record<string, readonly string[]>>
  readonly draw: readonly DrawSample[]
  /** The messages and sounds the current run raised in each sim chunk, for a failure message. */
  readonly notes?: readonly string[]
}
interface IdleRoomLock {
  readonly sim: readonly string[]
  readonly view: Readonly<Record<string, readonly string[]>>
  readonly draw: readonly DrawSample[]
  readonly notes?: readonly string[]
}
interface IdleLock {
  readonly rooms: readonly IdleRoomLock[]
}
type Baseline = Record<string, LevelLock & { readonly idle?: IdleLock }>

/**
 * The baseline as text: one level per line, with an empty line between two entries, so that two pull
 * requests changing different or neighbouring levels never conflict in the file. Git merges by lines
 * and needs a line of context: two changes on neighbouring lines conflict, two changes separated by
 * one unchanged line merge cleanly. JSON allows the empty lines. The parsed data is the same JSON
 * object as one long line.
 */
function baselineText(stored: Baseline): string {
  const lines = Object.entries(stored).map(([id, lock]) => `${JSON.stringify(id)}:${JSON.stringify(lock)}`)
  return `{\n${lines.join(',\n\n')}\n}\n`
}

function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 10)
}

/** The sim's message fields — hints, popups — that are true this frame. Absent keys read as false. */
function simMessages(sim: SimState): Record<string, boolean> {
  const record = sim as unknown as Record<string, unknown>
  const out: Record<string, boolean> = {}
  for (const key of MESSAGE_KEYS) if (record[key] === true) out[key] = true
  return out
}

/** Everything about the simulation that a change to a live level could move. */
function simFingerprint(sim: SimState): string {
  const p = sim.player
  return JSON.stringify([
    sim.frames,
    sim.deaths,
    sim.score,
    sim.goalReached ? 1 : 0,
    sim.power,
    sim.invuln,
    sim.echoRoom,
    sim.echoesLeft,
    sim.roomRestarts,
    sim.lampGhost,
    sim.lampGhosts,
    sim.lampClears,
    sim.checkpoint?.x ?? null,
    sim.checkpoint?.y ?? null,
    sim.respawn.x,
    sim.respawn.y,
    sim.nextCheckpointIndex,
    sim.secretSwitchTouched ? 1 : 0,
    sim.combo,
    sim.thrown ? 1 : 0,
    sim.blowCooldownF,
    p.x,
    p.y,
    p.vx,
    p.vy,
    p.h,
    p.meter,
    p.grounded ? 1 : 0,
    p.onPlatform ? 1 : 0,
    p.climb ? 1 : 0,
    p.coyote,
    p.jumpBuffer,
    sim.field.airCharges,
    sim.field.echoes.map((e) => [e.x, e.y, e.w, e.h, e.life, e.vx ?? null]),
    sim.enemies.enemies.map((e) => [e.kind, e.x, e.y, e.vx, e.vy, e.mode, e.hp, e.age, e.windup]),
    sim.switches.doors.map((d) => (d.open ? 1 : 0)),
    [...sim.usedBlocks].sort(),
    sim.relicCoins.collected,
    sim.cargo.cargo.map((c) => [c.x, c.y]),
    simMessages(sim),
  ])
}

/** The state signatures an event frame is chosen from. */
function eventSignatures(sim: SimState, events: readonly string[]): Record<string, string> {
  return {
    enemy: sim.enemies.enemies
      .map((e) => `${e.kind}:${e.mode}:${e.hp}:${e.royalState ?? ''}:${e.slimeState ?? ''}`)
      .join('|'),
    lamp: `${sim.lampGhost}:${sim.lampGhosts.join(',')}:${sim.lampClears.join(',')}`,
    ghost: String(sim.field.echoes.length),
    switch: sim.switches.doors.map((d) => `${d.open ? 1 : 0}${d.latched ? 1 : 0}`).join(''),
    door: sim.timedDoors.map((d) => `${d.openUntil}:${d.armed ? 1 : 0}`).join(','),
    room: `${sim.echoRoom}:${sim.roomRestarts}`,
    power: sim.power,
    popup: JSON.stringify(simMessages(sim)) + '|' + events.join(','),
  }
}

/** Frames at which the level is painted from the even spread. */
function spreadFrames(frames: number): number[] {
  const picks = new Set<number>()
  for (let i = 1; i <= DRAW_COUNT; i++) picks.add(Math.max(1, Math.min(frames, Math.round((i * frames) / DRAW_COUNT))))
  return [...picks].sort((a, b) => a - b)
}

/** Up to `cap` frames, a few after the recorded changes, one kind at a time and evenly within a kind. */
function chooseEventFrames(
  hits: readonly { frame: number; kind: string; detail?: string }[],
  total: number,
): { frame: number; note: string }[] {
  const byKind = new Map<string, { frame: number; note: string }[]>()
  for (const hit of hits) {
    const frame = Math.min(total, hit.frame + 3)
    const note = `after ${hit.kind} change${hit.detail !== undefined ? ` (${hit.detail})` : ''}`
    const list = byKind.get(hit.kind) ?? []
    if (!list.some((entry) => entry.frame === frame)) list.push({ frame, note })
    byKind.set(hit.kind, list)
  }
  const orders = new Map<string, { frame: number; note: string }[]>()
  for (const [kind, list] of byKind) {
    list.sort((a, b) => a.frame - b.frame)
    const n = list.length
    const indices: number[] = []
    const add = (i: number): void => {
      if (i >= 0 && i < n && !indices.includes(i)) indices.push(i)
    }
    // First, last, middle, then the rest: a kind's first change and its last (a fold back) both land.
    add(0)
    add(n - 1)
    if (kind === 'enemy') add(n - 2)
    add(Math.floor((n - 1) / 2))
    for (let i = 1; i < n - 1; i++) add(i)
    orders.set(kind, indices.map((i) => list[i]!))
  }
  const chosen = new Map<number, string>()
  const enemy = orders.get('enemy') ?? []
  for (let i = 0; i < Math.min(4, enemy.length) && chosen.size < EVENT_DRAW_CAP; i++) {
    chosen.set(enemy[i]!.frame, enemy[i]!.note)
  }
  const cursor = new Map<string, number>()
  let added = true
  while (chosen.size < EVENT_DRAW_CAP && added) {
    added = false
    for (const kind of EVENT_KINDS) {
      if (chosen.size >= EVENT_DRAW_CAP) break
      const order = orders.get(kind)
      if (order === undefined) continue
      const at = cursor.get(kind) ?? 0
      if (at >= order.length) continue
      cursor.set(kind, at + 1)
      const pick = order[at]!
      if (!chosen.has(pick.frame)) {
        chosen.set(pick.frame, pick.note)
        added = true
      }
    }
  }
  return [...chosen.entries()].sort((a, b) => a[0] - b[0]).map(([frame, note]) => ({ frame, note }))
}

/** The drawing state the browser shell hands the painter, for a non-boss shipped level. */
function drawState(
  id: string,
  sim: SimState,
  prevX: number,
  prevY: number,
  tick: number,
  animator: PipAnimator,
  juice: Juice,
  warpFx: WarpFx,
  harbour: HarbourWatch | null,
  chaserFlash: (enemy: Enemy) => number,
): WorldState {
  const meta = levelDrawMeta(id)
  const extra = meta as unknown as { openings?: unknown; lureCue?: unknown }
  const lookKeep = lookRight(meta.looks, sim.player.x, sim.player.y)
  const settings = defaultSettings()
  return {
    map: sim.map,
    player: sim.player,
    prevX,
    prevY,
    echoes: sim.field.echoes,
    warp: warpFx,
    wells: sim.wells,
    pendulums: sim.pendulums,
    echoesLeft:
      sim.rules.echoLimit !== undefined || sim.rules.echoRooms !== undefined ? sim.echoesLeft : undefined,
    echoLimit:
      sim.rules.echoLimit !== undefined ? sim.rules.echoLimit : roomEchoLimit(sim.rules.echoRooms, sim.echoRoom),
    echoRooms: sim.rules.echoRooms,
    echoFlashF: sim.echoLampFlashF,
    echoRelightF: sim.echoRelightF,
    lampGhost: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampGhost,
    lampGhosts: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampGhosts,
    lampEchoes: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampEchoes,
    echoRoom: sim.echoRoom,
    signs: meta.signs,
    checkpoints: sim.checkpoints,
    gateCues: sim.rules.gateCues,
    returnPuff: meta.returnPuff,
    glassCases: meta.glassCases,
    openings: extra.openings,
    throwStrips: meta.throwStrips,
    lureCue: extra.lureCue,
    roomPictures: meta.roomPictures,
    holeLamps: meta.holeLamps,
    sawWarningOutline: meta.sawWarningOutline,
    cableEdge: meta.cableEdge,
    launchStrips: meta.launchStrips,
    jumpStrips: meta.jumpStrips,
    beetleFold: meta.beetleFold,
    gazeDeckOnly: meta.gazeDeckOnly,
    doorRattle: meta.doorRattle,
    gateFlashOnPress: meta.gateFlashOnPress,
    echoSpeedLines: meta.echoSpeedLines,
    chaserFlash,
    timedDoors: sim.timedDoors,
    walls: sim.walls,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    cargo: sim.cargo.cargo,
    relicCoins: sim.relicCoins,
    // The save's Relic Coin count for the level; the lock holds no save, so none were found earlier.
    relicFound: 0,
    frames: sim.frames,
    bobPass:
      sim.pendulumPassF > 0
        ? {
            x: sim.pendulumPassX,
            y: sim.pendulumPassY,
            dir: sim.pendulumPassDir,
            t: (PENDULUM_PASS_F - sim.pendulumPassF) / PENDULUM_PASS_F,
          }
        : undefined,
    usedBlocks: sim.usedBlocks,
    tick,
    alpha: 1,
    cargoAlpha: 1,
    power: sim.power,
    invuln: sim.invuln,
    checkpointClaimed:
      sim.checkpoint !== null && sim.respawn.x === sim.checkpoint.x && sim.respawn.y === sim.checkpoint.y,
    respawnX: sim.respawn.x,
    superCheckpoint: sim.superCheckpoint,
    secretSwitchDown: sim.secretSwitchTouched,
    goggles: meta.goggles,
    pose: animator.pose,
    poseFrame: animator.frame,
    facing: animator.facing,
    juice,
    echoKey: keyName(settings.bindings.echo[0]),
    runKey: keyName(settings.bindings.run[0]),
    jumpKey: keyName(settings.bindings.jump[0]),
    leftKey: keyName(settings.bindings.left[0]),
    rightKey: keyName(settings.bindings.right[0]),
    buoysRungAt: harbour?.rungAt,
    gullPlunge: harbour?.plunge ?? undefined,
    gullGuards: sim.rules.gullGuards,
    bossSprites: [],
    keepRight: lookKeep,
    keepTop: lookTop(meta.looks, sim.player.x, sim.player.y),
    keepTopDown: lookTopDown(meta.looks, sim.player.x, sim.player.y),
    keepTopInAir: lookInAir(meta.looks, sim.player.x, sim.player.y),
    keepRightMargin: lookKeep === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
    keepRightHold: lookKeep === undefined ? false : lookHoldMarginOf(meta.looks, sim.player.x, sim.player.y),
    keepBottomMargin: lookBottomMarginOf(meta.looks, sim.player.x, sim.player.y),
    cameraStop: sim.cameraStop,
    ...simMessages(sim),
  } as unknown as WorldState
}

/** Steps one level's sim the way the browser shell's fixed step does, hashing state and view. */
class LevelDriver {
  readonly id: string
  readonly sim: SimState
  readonly animator = new PipAnimator()
  readonly juice = new Juice()
  readonly chaserFlashes: ChaserFlashMap = new Map()
  readonly warpFx = new WarpFx()
  readonly harbour: HarbourWatch | null
  readonly cameras: Camera[]
  readonly sounds = new SoundWatcher()
  readonly meta: LevelDrawMeta
  frame = 0
  private prevX: number
  private prevY: number
  private readonly viewText: string[]
  private chunkSim = ''
  private readonly chunkNote = new Set<string>()
  private readonly simHashes: string[] = []
  private readonly viewHashes: string[][] = VIEW_WIDTHS.map(() => [])
  private readonly chunkNotes: string[] = []

  constructor(id: string, sim: SimState) {
    this.id = id
    this.sim = sim
    this.meta = levelDrawMeta(id)
    const kit = artKitFor(id)
    this.harbour = kit?.name === 'brasswater-harbour' ? new HarbourWatch(kit, sim) : null
    this.cameras = VIEW_WIDTHS.map((width) => {
      const camera = new Camera()
      camera.setViewWidth(width)
      return camera
    })
    this.viewText = VIEW_WIDTHS.map(() => '')
    this.sounds.way = kit?.name === 'windmill-meadows' ? kit.guardedWay : undefined
    this.sounds.room = roomSoundsOf(kit)
    this.prevX = sim.player.x
    this.prevY = sim.player.y
  }

  /** One fixed step, with the shell's own order of animator, warp, harbour, sound, juice and view. */
  step(input: SimInput, onFrame?: (frame: number, cam0: Camera, prevX: number, prevY: number) => void): readonly string[] {
    const sim = this.sim
    const before = sim.player
    this.prevX = before.x
    this.prevY = before.y
    const deathsBefore = sim.deaths
    const framesBefore = sim.frames
    const warpBefore = sim.warpFired
    const restartsBefore = sim.roomRestarts
    const inputDir: -1 | 0 | 1 = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0
    this.sounds.before(sim, input)
    stepSim(sim, input)
    stepChaserFlash(this.chaserFlashes, sim.enemies.enemies, sim.deaths > deathsBefore || sim.roomRestarts > restartsBefore || sim.goalReached)
    this.frame += 1
    const p = sim.player
    this.animator.update({
      vx: p.vx,
      vy: p.vy,
      grounded: p.grounded,
      inputDir,
      climbing: p.climb,
      finished: sim.goalReached,
    })
    if (sim.frames !== framesBefore) {
      this.warpFx.step(sim, input, this.prevX, this.prevY, this.animator.pose, this.animator.facing)
      this.harbour?.step(sim)
    }
    const events = this.sounds.after(sim, input)
    this.juice.tick()
    const keepRight = lookRight(this.meta.looks, p.x, p.y)
    const keepTop = lookTop(this.meta.looks, p.x, p.y)
    const keepTopDown = lookTopDown(this.meta.looks, p.x, p.y)
    const keepTopInAir = lookInAir(this.meta.looks, p.x, p.y)
    const keepBottomMargin = lookBottomMarginOf(this.meta.looks, p.x, p.y)
    const keepRightHold = keepRight !== undefined && lookHoldMarginOf(this.meta.looks, p.x, p.y)
    for (let i = 0; i < this.cameras.length; i++) {
      const cam = this.cameras[i]!
      if (sim.deaths > deathsBefore) cam.resetShift()
      if (sim.warpFired && !warpBefore && !sim.warpRefused) cam.resetLag()
      if (sim.roomRestarts > restartsBefore) cam.resetLag()
      cam.update(
        p.x,
        p.y,
        p.h,
        sim.map.cols * TILE,
        sim.map.rows * TILE,
        p.vx,
        viewSettles(p, sim.field.echoes, sim.cargo.cargo),
        1,
        undefined,
        keepRight,
        keepTop,
        keepRight === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
        keepTopDown,
        keepTopInAir,
        keepBottomMargin,
        sim.cameraStop,
        keepRightHold,
      )
      this.viewText[i] += `${cam.x.toFixed(4)},${cam.y.toFixed(4)};`
    }
    this.chunkSim += simFingerprint(sim) + (events.length > 0 ? `|s:${events.join(',')}` : '')
    for (const key of Object.keys(simMessages(sim))) this.chunkNote.add(key)
    for (const event of events) this.chunkNote.add(`sound:${event}`)
    if (this.frame % CHUNK === 0) this.flush()
    onFrame?.(this.frame, this.cameras[0]!, this.prevX, this.prevY)
    return events
  }

  private flush(): void {
    this.simHashes.push(hashText(this.chunkSim))
    this.chunkNotes.push([...this.chunkNote].sort().join(','))
    this.chunkNote.clear()
    this.chunkSim = ''
    for (let i = 0; i < this.cameras.length; i++) {
      this.viewHashes[i]!.push(hashText(this.viewText[i]!))
      this.viewText[i] = ''
    }
  }

  /** Flush the last partial chunk and return the per-60-frame hashes and chunk notes. */
  result(): { sim: readonly string[]; view: Record<string, readonly string[]>; notes: readonly string[] } {
    if (this.chunkSim !== '' || this.viewText.some((text) => text !== '')) this.flush()
    const view: Record<string, readonly string[]> = {}
    VIEW_WIDTHS.forEach((width, i) => {
      view[String(width)] = this.viewHashes[i]!
    })
    return { sim: this.simHashes, view, notes: this.chunkNotes }
  }
}

function paintFrame(
  driver: LevelDriver,
  frame: number,
  cam0: Camera,
  prevX: number,
  prevY: number,
  why: string,
): DrawSample {
  const px = new Pixels(VIEW_WIDTHS[0], VIEW_H)
  const state = drawState(
    driver.id,
    driver.sim,
    prevX,
    prevY,
    frame,
    driver.animator,
    driver.juice,
    driver.warpFx,
    driver.harbour,
    (enemy) => chaserFlashAt(driver.chaserFlashes, enemy),
  )
  painterForLevel(driver.id).draw(px.ctx, VIEW_WIDTHS[0], Math.round(cam0.x), Math.round(cam0.y), state)
  const messages = Object.keys(simMessages(driver.sim))
  const note = messages.length > 0 ? `${why} (${messages.join(',')})` : why
  return { frame, hash: px.digest(), note }
}

interface ReplayRun {
  readonly lock: LevelLock
  readonly frames: number
  /** True when the replay still clears the level at its recorded frame and finish state. */
  readonly finished: boolean
}

function replayEntry(id: string): { rows: readonly string[]; inputs: readonly SimInput[]; frames: number; finish: { x: number; y: number; vx: number; vy: number; deaths: number } } {
  const entry = RATING_INPUTS.find((r) => r.id === id)
  const replay = entry?.replay
  if (entry === undefined || replay === undefined) throw new Error(`no recorded replay for ${id}`)
  return {
    rows: replay.rows,
    inputs: replay.inputs,
    frames: replay.frames,
    finish: { x: replay.finishX, y: replay.finishY, vx: replay.finishVx, vy: replay.finishVy, deaths: replay.deaths },
  }
}

/** Play one level's replay through the real sim, camera and painter, and hash what comes out. */
function runLevel(id: string): ReplayRun {
  const replay = replayEntry(id)
  const map = parseLevel(replay.rows)

  // Pass 1: hashes, end frame, and the events whose aftermath is worth painting.
  const first = new LevelDriver(id, createSim(map, undefined, simRulesFor(id)))
  const hits: { frame: number; kind: string; detail?: string }[] = []
  const enemies = (sim: SimState): string[] => sim.enemies.enemies.map((e) => `${e.kind} ${e.royalState ?? e.mode}`)
  let prevEnemies = enemies(first.sim)
  let prev = eventSignatures(first.sim, [])
  const named = new Map<string, number[]>()
  const samples = NAMED_SAMPLES[id] ?? []
  for (const input of replay.inputs) {
    const events = first.step(input)
    for (const sample of samples) {
      if (!sample.when(first.sim, first.meta)) continue
      const list = named.get(sample.name) ?? []
      list.push(first.frame)
      named.set(sample.name, list)
    }
    const sig = eventSignatures(first.sim, events)
    for (const kind of EVENT_KINDS) {
      if (sig[kind] === prev[kind]) continue
      let detail: string | undefined
      if (kind === 'enemy') {
        const nowEnemies = enemies(first.sim)
        for (let i = 0; i < Math.max(prevEnemies.length, nowEnemies.length); i++) {
          if (prevEnemies[i] !== nowEnemies[i]) {
            detail = `${prevEnemies[i] ?? 'none'} -> ${nowEnemies[i] ?? 'none'}`
            break
          }
        }
        prevEnemies = nowEnemies
      }
      hits.push(detail === undefined ? { frame: first.frame, kind } : { frame: first.frame, kind, detail })
    }
    prev = sig
  }
  const hashes = first.result()

  // Pass 2: paint the spread frames and the chosen event frames, in frame order.
  const eventNotes = new Map(chooseEventFrames(hits, replay.frames).map((entry) => [entry.frame, entry.note]))
  for (const [name, list] of named) {
    for (const index of [0, Math.floor((list.length - 1) / 2), list.length - 1]) {
      const frame = list[index]
      if (frame === undefined) continue
      const note = `sample: ${name}`
      eventNotes.set(frame, eventNotes.has(frame) ? `${eventNotes.get(frame)}; ${note}` : note)
    }
  }
  const paintAt = new Set<number>([...spreadFrames(replay.frames), ...eventNotes.keys()])
  const draw: DrawSample[] = []
  const second = new LevelDriver(id, createSim(map, undefined, simRulesFor(id)))
  let paintedEnemies = enemies(second.sim)
  for (const input of replay.inputs) {
    second.step(input, (frame, cam0, prevX, prevY) => {
      if (!paintAt.has(frame)) return
      const nowEnemies = enemies(second.sim)
      const changes: string[] = []
      for (let i = 0; i < Math.max(paintedEnemies.length, nowEnemies.length); i++) {
        if (paintedEnemies[i] !== nowEnemies[i]) changes.push(`${paintedEnemies[i] ?? 'none'} -> ${nowEnemies[i] ?? 'none'}`)
      }
      paintedEnemies = nowEnemies
      const why = eventNotes.get(frame) ?? 'even spread'
      const note = changes.length > 0 ? `${why}; enemy changed: ${changes.join(', ')}` : why
      draw.push(paintFrame(second, frame, cam0, prevX, prevY, note))
    })
  }

  const sim = second.sim
  const p = sim.player
  const finished =
    sim.goalReached &&
    sim.frames === replay.frames &&
    sim.deaths === replay.finish.deaths &&
    p.x === replay.finish.x &&
    p.y === replay.finish.y &&
    p.vx === replay.finish.vx &&
    p.vy === replay.finish.vy
  return { lock: { sim: hashes.sim, view: hashes.view, draw, notes: hashes.notes }, frames: replay.frames, finished }
}

/** The steps of one room's idle and wrong-try run: stand, waste a ghost and stand, die and wait. */
interface IdleStep {
  readonly input: SimInput
  readonly draw?: boolean
  /** What the painted frame is for. */
  readonly note?: string
  /** Put Pip below the map so the real pit rule kills him this step. */
  readonly drop?: boolean
}

function idleSchedule(): IdleStep[] {
  const steps: IdleStep[] = []
  // Stand still about 10 s.
  for (let i = 0; i < 600; i++) steps.push({ input: IDLE, draw: i === 300, note: 'stand still' })
  // Waste one ghost: jump and press the Echo key in the air, then stand still again.
  for (let i = 0; i < 12; i++) steps.push({ input: { ...IDLE, jump: true, jumpPressed: i === 0, echoPressed: i === 10 } })
  // Walk clear of the lamp so its ghost comes home when the Echo fades, then stand still again.
  for (let i = 0; i < 20; i++) steps.push({ input: { ...IDLE, right: true } })
  for (let i = 0; i < 600; i++) {
    steps.push({ input: IDLE, draw: i === 6 || i === 599, note: i === 6 ? 'ghost out' : 'stand still after wasting a ghost' })
  }
  // Die once through the real pit rule, then wait.
  steps.push({ input: IDLE, drop: true })
  for (let i = 0; i < 600; i++) steps.push({ input: IDLE, draw: i === 599, note: 'wait after death' })
  return steps
}

/** The debug-start room setup the shell uses when a run starts in a later room, at the room's lamp when it has one. */
function startInRoom(sim: SimState, room: number): void {
  const rooms = sim.rules.echoRooms
  if (rooms === undefined) return
  if (room > 0) {
    const flag = sim.checkpoints[room - 1]
    if (flag === undefined) return
    sim.player.x = flag.x
    sim.player.y = flag.y
    sim.respawn = { x: flag.x, y: flag.y }
    sim.echoRoom = echoRoomAtColumn(rooms, sim.checkpoints, flag.x)
    sim.echoesLeft = roomStartSupply(rooms, sim.echoRoom)
    sim.lampGhosts = roomLamps(rooms, sim.echoRoom).map(() => 'home')
    sim.lampClears = sim.lampGhosts.map(() => true)
    sim.lampEchoes = sim.lampGhosts.map(() => null)
    sim.lampGhost = 'home'
    sim.lampClear = true
    sim.nextCheckpointIndex = Math.min(sim.echoRoom, sim.checkpoints.length - 1)
    sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
    sim.checkpoint = sim.echoRoom > 0 ? (sim.checkpoints[sim.echoRoom - 1] ?? null) : (sim.checkpoints[0] ?? null)
  }
  // Stand at the room's own lamp, so standing still gives Pip its ghost and the Echo key can waste it.
  const lamp = roomLamps(rooms, room)[0]
  if (lamp !== undefined) {
    sim.player.x = lamp.col * TILE + 2
    sim.player.y = lamp.row * TILE - sim.player.h
  }
}

/** Play one room of an idle and wrong-try run, hashing sim, view and the painted frames. */
function runIdleRoom(id: string, map: ReturnType<typeof parseLevel>, room: number): IdleRoomLock {
  const driver = new LevelDriver(id, createSim(map, undefined, simRulesFor(id)))
  startInRoom(driver.sim, room)
  const draw: DrawSample[] = []
  for (const step of idleSchedule()) {
    if (step.drop === true) driver.sim.player.y = map.rows * TILE + 16
    driver.step(step.input, (frame, cam0, prevX, prevY) => {
      if (step.draw === true) draw.push(paintFrame(driver, frame, cam0, prevX, prevY, step.note ?? 'idle'))
    })
  }
  const hashes = driver.result()
  return { sim: hashes.sim, view: hashes.view, draw, notes: hashes.notes }
}

/** Levels with a lamp in any room: they play the idle and wrong-try run too. */
function lampLevels(ids: readonly string[]): string[] {
  return ids.filter((id) => {
    const rooms = findLevel(id)?.echoRooms
    return rooms !== undefined && rooms.some((_, i) => roomLamps(rooms, i).length > 0)
  })
}

function runIdleLevel(id: string): IdleLock {
  const replay = replayEntry(id)
  const map = parseLevel(replay.rows)
  const rooms = findLevel(id)?.echoRooms?.length ?? 0
  const out: IdleRoomLock[] = []
  for (let room = 0; room < rooms; room++) out.push(runIdleRoom(id, map, room))
  return { rooms: out }
}

/** Name the frame range a 60-frame chunk covers. */
function range(index: number, frames: number): string {
  const from = index * CHUNK + 1
  const to = Math.min((index + 1) * CHUNK, frames)
  return `frames ${from}-${to}`
}

/** Compare one per-60-frame hash list and name the first differing range. */
function compareChunks(
  what: string,
  level: string,
  recorded: readonly string[],
  current: readonly string[],
  frames: number,
  currentNotes: readonly string[] = [],
): string | null {
  const n = Math.max(recorded.length, current.length)
  for (let i = 0; i < n; i++) {
    if (recorded[i] !== current[i]) {
      const where = i * CHUNK + 1 > frames ? `after the end (frame ${frames})` : range(i, frames)
      const note = currentNotes[i]
      const detail = note === undefined || note === '' ? '' : ` [now: ${note}]`
      return `${level} ${what} changed at ${where}${detail}: baseline ${recorded[i] ?? 'missing'}, now ${current[i] ?? 'missing'}`
    }
  }
  return null
}

/** Compare a whole level lock (replay or one idle room) and append every difference it finds. */
function compareLock(
  prefix: string,
  was: { sim: readonly string[]; view: Readonly<Record<string, readonly string[]>>; draw: readonly DrawSample[] },
  now: {
    sim: readonly string[]
    view: Readonly<Record<string, readonly string[]>>
    draw: readonly DrawSample[]
    notes?: readonly string[]
  },
  frames: number,
  failures: string[],
): void {
  const sim = compareChunks('sim', prefix, was.sim, now.sim, frames, now.notes)
  if (sim !== null) failures.push(sim)
  for (const width of VIEW_WIDTHS) {
    const view = compareChunks(
      `view (${width} px)`,
      prefix,
      was.view[String(width)] ?? [],
      now.view[String(width)] ?? [],
      frames,
      now.notes,
    )
    if (view !== null) failures.push(view)
  }
  const drawn = new Map(was.draw.map((d) => [d.frame, d.hash]))
  for (const sample of now.draw) {
    const recorded = drawn.get(sample.frame)
    if (recorded !== sample.hash) {
      const why = sample.note === undefined || sample.note === '' ? '' : ` (${sample.note})`
      failures.push(
        `${prefix} drawing changed at frame ${sample.frame}${why}: baseline ${recorded ?? 'missing'}, now ${sample.hash}`,
      )
    }
  }
  for (const sample of was.draw) {
    if (!now.draw.some((d) => d.frame === sample.frame)) {
      failures.push(`${prefix} drawing no longer paints frame ${sample.frame}`)
    }
  }
}

/** The new refusal and growth feedback fields: never part of the simulation comparison. */
describe('the simulation fingerprint ignores the new bubble feedback fields', () => {
  it('a shown or pending refusal, a pending spent-supply refusal and the flag-growth bubble leave it unchanged', () => {
    const sim = createSim(parseLevel(['S..F', '####']), undefined, simRulesFor('1-1'))
    const base = simFingerprint(sim)
    sim.echoRefusal = { reason: 'wall', box: { x: 0, y: 0, w: 32, h: 4 }, parts: [{ x: 0, y: 0, w: 8, h: 4 }] }
    sim.pendingRefusal = { reason: 'one-echo' }
    sim.pendingLimitRefused = true
    sim.flagGrew = true
    expect(simFingerprint(sim)).toBe(base)
    for (const key of ['echoRefusal', 'pendingRefusal', 'pendingLimitRefused', 'flagGrew']) {
      expect(MESSAGE_KEYS as readonly string[], `${key} is not a message key`).not.toContain(key)
    }
  })
})

describe('every live level looks and plays as on master', () => {
  installPixelCanvas()
  // The live levels are the catalogue's: a test room with a replay (`test-b-1`) is not one.
  const replayIds = RATING_INPUTS.filter((r) => r.replay !== undefined && !r.id.startsWith('test-')).map((r) => r.id)
  const lampIds = lampLevels(replayIds)
  const baseline: Baseline = RECORD ? {} : (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline)

  it('covers every live level or names the ones without a replay as not covered', () => {
    const live = LEVEL_CATALOGUE.map((level) => level.id)
    const listed = new Set<string>([...replayIds, ...NOT_COVERED])
    expect(live.filter((id) => !listed.has(id))).toEqual([])
    for (const id of NOT_COVERED) expect(live, `${id} is listed as not covered but is not a live level`).toContain(id)
  })

  it('is written one level per line with an empty line between them, so two level changes never conflict in it', () => {
    const text = readFileSync(BASELINE_PATH, 'utf8')
    expect(text).toBe(baselineText(JSON.parse(text) as Baseline))
  })

  it('merges two changes to neighbouring levels without a conflict (git merge-file)', () => {
    // The reason for the empty line between two entries: git merges by lines, so a change on one
    // line and a change on the next line conflict, while two changes separated by one unchanged line
    // merge cleanly. 1-3 and 1-4 are neighbouring entries of this file.
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline
    const changed = (id: string, hash: string): Baseline => ({ ...baseline, [id]: { ...baseline[id]!, sim: [hash] } })
    const dir = mkdtempSync(join(tmpdir(), 'live-levels-unchanged-'))
    try {
      const write = (name: string, text: string): string => {
        const path = join(dir, name)
        writeFileSync(path, text)
        return path
      }
      const left = write('left.json', baselineText(changed('1-3', 'left')))
      const base = write('base.json', baselineText(baseline))
      const right = write('right.json', baselineText(changed('1-4', 'right')))
      const result = spawnSync('git', ['merge-file', '-p', left, base, right], { encoding: 'utf8' })
      expect(result.error).toBeUndefined()
      expect(result.status, result.stdout + result.stderr).toBe(0)
      expect(result.stdout).toContain('"left"')
      expect(result.stdout).toContain('"right"')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('passes every field of the shell draw state or names why not', () => {
    const source = readFileSync(fileURLToPath(new URL('../main.ts', import.meta.url)), 'utf8')
    const start = source.indexOf('renderer.draw({')
    const end = source.indexOf('\n  })\n', start)
    const keys = new Set<string>()
    for (const line of source.slice(start, end).split('\n')) {
      const match = /^    ([A-Za-z_]\w*)(?::|,)/.exec(line)
      if (match !== null) keys.add(match[1]!)
    }
    const sim = createSim(parseLevel(['S..F', '####']), undefined, simRulesFor('1-1'))
    const record = sim as unknown as Record<string, unknown>
    for (const key of MESSAGE_KEYS) if (key in record) record[key] = true
    const state = drawState('1-1', sim, sim.player.x, sim.player.y, 0, new PipAnimator(), new Juice(), new WarpFx(), null, () => 0)
    const produced = new Set(Object.keys(state))
    const missing = [...keys].filter((key) => !produced.has(key) && SHELL_FIELDS[key] === undefined).sort()
    expect(missing, 'fields main.ts draws that the lock neither passes nor explains').toEqual([])
    const stale = Object.keys(SHELL_FIELDS).filter((key) => produced.has(key)).sort()
    expect(stale, 'fields listed as shell-only but passed by the lock').toEqual([])
  })

  const current: Baseline = {}
  // One test per level, so that the time limit is one level's own and does not shrink with every new level.
  for (const id of replayIds) {
    it(`${id} matches its stored baseline for sim, view and drawing`, () => {
      const failures: string[] = []
      const { lock, frames, finished } = runLevel(id)
      if (!finished) failures.push(`${id} replay no longer clears at its recorded finish (frame ${frames})`)
      const idle = lampIds.includes(id) ? runIdleLevel(id) : undefined
      current[id] = idle === undefined ? lock : { ...lock, idle }
      if (RECORD) return
      const was = baseline[id]
      if (was === undefined) {
        expect.fail(`${id} has no baseline entry`)
      }
      compareLock(id, was, lock, frames, failures)
      if (idle !== undefined) {
        const wasIdle = was.idle
        if (wasIdle === undefined) failures.push(`${id} has no idle baseline entry`)
        else if (wasIdle.rooms.length !== idle.rooms.length) {
          failures.push(`${id} idle run changed room count: baseline ${wasIdle.rooms.length}, now ${idle.rooms.length}`)
        } else {
          const roomFrames = idleSchedule().length
          wasIdle.rooms.forEach((roomWas, room) => {
            compareLock(`${id} idle room ${room}`, roomWas, idle.rooms[room]!, roomFrames, failures)
          })
        }
      }
      expect(failures, failures.join('\n')).toEqual([])
    }, 30_000)
  }

  it.runIf(RECORD)('stores the baseline of every level', () => {
    // A level that threw, or a run of this test alone, must not overwrite the baseline with a part of it.
    expect(Object.keys(current), 'recording needs every level').toEqual(replayIds)
    const stored: Record<string, unknown> = {}
    const bare = (draw: readonly DrawSample[]): { frame: number; hash: string }[] =>
      draw.map(({ frame, hash }) => ({ frame, hash }))
    for (const [id, lock] of Object.entries(current)) {
      const { notes: _notes, idle, ...rest } = lock
      const base = { ...rest, draw: bare(lock.draw) }
      stored[id] =
        idle === undefined
          ? base
          : { ...base, idle: { rooms: idle.rooms.map(({ notes: _roomNotes, draw, ...room }) => ({ ...room, draw: bare(draw) })) } }
    }
    writeFileSync(BASELINE_PATH, baselineText(stored as Baseline))
  })
})
