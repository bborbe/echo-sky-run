/**
 * Every live level looks and plays as it did on master — the regression lock for shared drawing, view
 * and shell code. A change meant for one room or one new level must not move a shipped one.
 *
 * For each live level with a recorded replay (`RATING_INPUTS`), the replay plays through the real
 * `stepSim` and is compared with `live-levels-unchanged.baseline.json`:
 *   sim      a hash of Pip, the Echoes, enemies, doors, counters and the level's own room state
 *            every 60 frames, plus the end frame;
 *   view     the camera's x and y every frame at both view widths the game uses (398 px 16:9 and
 *            358 px 16:10), hashed every 60 frames;
 *   drawing  the play-layer frame painted through the level's own `WorldPainter` on the project's
 *            test canvas (`Pixels`) at 12 chosen frames, hashed.
 *
 * The drawing state mirrors the browser shell's assembly in `src/main.ts` (`frame`), which cannot be
 * imported here: it touches the DOM at module load and builds its state inline from shell-local
 * values. The metadata fields come from `levelDrawMeta`, the same helper the shell calls.
 *
 * Re-recording is allowed only when a change to a live level is wanted, and the pull request names
 * it. To re-record on purpose:
 *   RECORD_LIVE_LEVELS=1 npx vitest run --project fast --fsModuleCache=false src/levels/live-levels-unchanged.test.ts
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HarbourWatch } from '../game/harbour-watch.ts'
import { roomEchoLimit, roomLamps } from '../game/echo-rooms.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, lookRight, lookTop, VIEW_H } from '../render/camera.ts'
import { levelDrawMeta } from '../render/draw-meta.ts'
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
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { simRulesFor } from './sim-rules.ts'

/** The two logical view widths the game is checked at: 16:9 (398) and 16:10 (358). */
const VIEW_WIDTHS = [398, 358] as const
/** Frames painted per level, spread evenly over the recorded run. */
const DRAW_COUNT = 12
/** Frames per hash chunk. */
const CHUNK = 60
/** A live level the lock does not cover: no recorded replay fixture exists for it. */
const NOT_COVERED = ['1-B', '1-S', '2-B', '2-S', '3-B', '4-B', '4-S'] as const

const BASELINE_PATH = fileURLToPath(new URL('./live-levels-unchanged.baseline.json', import.meta.url))
const RECORD = process.env.RECORD_LIVE_LEVELS === '1'

interface DrawSample {
  readonly frame: number
  readonly hash: string
}
interface LevelLock {
  readonly sim: readonly string[]
  readonly view: Readonly<Record<string, readonly string[]>>
  readonly draw: readonly DrawSample[]
}
type Baseline = Record<string, LevelLock>

function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12)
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
  ])
}

/** Frames at which the level is painted: 12 spots spread over its recorded run. */
function drawFrames(frames: number): number[] {
  const picks = new Set<number>()
  for (let i = 1; i <= DRAW_COUNT; i++) picks.add(Math.max(1, Math.min(frames, Math.round((i * frames) / DRAW_COUNT))))
  return [...picks].sort((a, b) => a - b)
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
): WorldState {
  const meta = levelDrawMeta(id)
  const lookKeep = lookRight(meta.looks, sim.player.x)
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
    echoRoom: sim.echoRoom,
    glassCases: meta.glassCases,
    throwStrips: meta.throwStrips,
    timedDoors: sim.timedDoors,
    walls: sim.walls,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    cargo: sim.cargo.cargo,
    relicCoins: sim.relicCoins,
    frames: sim.frames,
    ghosts: undefined,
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
    keepTop: lookTop(meta.looks, sim.player.x),
    keepRightMargin: lookKeep === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
  }
}

interface Run {
  readonly lock: LevelLock
  readonly frames: number
  /** True when the replay still clears the level at its recorded frame and finish state. */
  readonly finished: boolean
}

/** Play one level's replay through the real sim, camera and painter, and hash what comes out. */
function runLevel(id: string): Run {
  const entry = RATING_INPUTS.find((r) => r.id === id)
  const replay = entry?.replay
  if (entry === undefined || replay === undefined) throw new Error(`no recorded replay for ${id}`)
  const map = parseLevel(replay.rows)
  const sim = createSim(map, undefined, simRulesFor(id))
  const meta = levelDrawMeta(id)
  const kit = artKitFor(id)
  const animator = new PipAnimator()
  const juice = new Juice()
  const warpFx = new WarpFx()
  warpFx.wakeGateCols = kit?.name === 'prism-hollow' ? (kit.wakeWells ?? []) : []
  const harbour = kit?.name === 'brasswater-harbour' ? new HarbourWatch(kit, sim) : null
  const cameras = VIEW_WIDTHS.map((width) => {
    const camera = new Camera()
    camera.setViewWidth(width)
    return camera
  })
  const viewText = VIEW_WIDTHS.map(() => '')
  const simHashes: string[] = []
  const viewHashes: string[][] = VIEW_WIDTHS.map(() => [])
  const drawHashes: DrawSample[] = []
  const picks = new Set(drawFrames(replay.frames))
  const inputs: readonly SimInput[] = replay.inputs
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE

  let prevX = sim.player.x
  let prevY = sim.player.y
  let chunkSim = ''
  let frames = 0
  for (let f = 1; f <= inputs.length; f++) {
    const input = inputs[f - 1]!
    const before = sim.player
    prevX = before.x
    prevY = before.y
    const deathsBefore = sim.deaths
    const framesBefore = sim.frames
    const inputDir: -1 | 0 | 1 = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0
    stepSim(sim, input)
    frames = f
    const p = sim.player
    animator.update({
      vx: p.vx,
      vy: p.vy,
      grounded: p.grounded,
      inputDir,
      climbing: p.climb,
      finished: sim.goalReached,
    })
    if (sim.frames !== framesBefore) {
      warpFx.step(sim, input, prevX, prevY, animator.pose, animator.facing)
      harbour?.step(sim)
    }
    juice.tick()
    const keepRight = lookRight(meta.looks, p.x)
    const keepTop = lookTop(meta.looks, p.x)
    for (let i = 0; i < cameras.length; i++) {
      const cam = cameras[i]!
      if (sim.deaths > deathsBefore) cam.resetShift()
      cam.update(
        p.x,
        p.y,
        p.h,
        worldW,
        worldH,
        p.vx,
        viewSettles(p, sim.field.echoes, sim.cargo.cargo),
        1,
        undefined,
        keepRight,
        keepTop,
        keepRight === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
      )
      viewText[i] += `${cam.x.toFixed(4)},${cam.y.toFixed(4)};`
    }
    chunkSim += simFingerprint(sim)
    if (f % CHUNK === 0) {
      simHashes.push(hashText(chunkSim))
      chunkSim = ''
      for (let i = 0; i < cameras.length; i++) {
        viewHashes[i]!.push(hashText(viewText[i]!))
        viewText[i] = ''
      }
    }
    if (picks.has(f)) {
      const cam = cameras[0]!
      const px = new Pixels(VIEW_WIDTHS[0], VIEW_H)
      const state = drawState(id, sim, prevX, prevY, f, animator, juice, warpFx, harbour)
      painterForLevel(id).draw(px.ctx, VIEW_WIDTHS[0], Math.round(cam.x), Math.round(cam.y), state)
      drawHashes.push({ frame: f, hash: px.digest() })
    }
  }
  if (chunkSim !== '') simHashes.push(hashText(chunkSim))
  for (let i = 0; i < cameras.length; i++) {
    if (viewText[i] !== '') viewHashes[i]!.push(hashText(viewText[i]!))
    viewText[i] = ''
  }
  const view: Record<string, readonly string[]> = {}
  VIEW_WIDTHS.forEach((width, i) => {
    view[String(width)] = viewHashes[i]!
  })
  const p = sim.player
  const finished =
    sim.goalReached &&
    sim.frames === replay.frames &&
    sim.deaths === replay.deaths &&
    p.x === replay.finishX &&
    p.y === replay.finishY &&
    p.vx === replay.finishVx &&
    p.vy === replay.finishVy
  return { lock: { sim: simHashes, view, draw: drawHashes }, frames, finished }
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
): string | null {
  const n = Math.max(recorded.length, current.length)
  for (let i = 0; i < n; i++) {
    if (recorded[i] !== current[i]) {
      const where = i * CHUNK + 1 > frames ? `after the end (frame ${frames})` : range(i, frames)
      return `${level} ${what} changed at ${where}: baseline ${recorded[i] ?? 'missing'}, now ${current[i] ?? 'missing'}`
    }
  }
  return null
}

describe('every live level looks and plays as on master', () => {
  installPixelCanvas()
  const replayIds = RATING_INPUTS.filter((r) => r.replay !== undefined).map((r) => r.id)
  const baseline: Baseline = RECORD ? {} : (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline)

  it('covers every live level or names the ones without a replay as not covered', () => {
    const live = LEVEL_CATALOGUE.map((level) => level.id)
    const listed = new Set<string>([...replayIds, ...NOT_COVERED])
    expect(live.filter((id) => !listed.has(id))).toEqual([])
    for (const id of NOT_COVERED) expect(live, `${id} is listed as not covered but is not a live level`).toContain(id)
  })

  it('matches the stored baseline for sim, view and drawing', () => {
    const failures: string[] = []
    const current: Baseline = {}
    for (const id of replayIds) {
      const { lock, frames, finished } = runLevel(id)
      current[id] = lock
      if (!finished) failures.push(`${id} replay no longer clears at its recorded finish (frame ${frames})`)
      if (RECORD) continue
      const was = baseline[id]
      if (was === undefined) {
        failures.push(`${id} has no baseline entry`)
        continue
      }
      const sim = compareChunks('sim', id, was.sim, lock.sim, frames)
      if (sim !== null) failures.push(sim)
      for (const width of VIEW_WIDTHS) {
        const view = compareChunks(`view (${width} px)`, id, was.view[String(width)] ?? [], lock.view[String(width)] ?? [], frames)
        if (view !== null) failures.push(view)
      }
      const drawn = new Map(was.draw.map((d) => [d.frame, d.hash]))
      for (const sample of lock.draw) {
        const recorded = drawn.get(sample.frame)
        if (recorded !== sample.hash) {
          failures.push(
            `${id} drawing changed at frame ${sample.frame}: baseline ${recorded ?? 'missing'}, now ${sample.hash}`,
          )
        }
      }
      for (const sample of was.draw) {
        if (!lock.draw.some((d) => d.frame === sample.frame)) {
          failures.push(`${id} drawing no longer paints frame ${sample.frame}`)
        }
      }
    }
    if (RECORD) {
      writeFileSync(BASELINE_PATH, JSON.stringify(current) + '\n')
      return
    }
    expect(failures, failures.join('\n')).toEqual([])
  }, 60_000)
})
