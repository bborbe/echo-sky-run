import { AudioEngine } from './audio/engine.ts'
import { createAgentDriver } from './agent/driver.ts'
import { LEVEL_1_1_MODEL } from './agent/model-level1-1.ts'
import { createAutopilotDriver } from './autopilot-driver.ts'
import { createImperfectDriver } from './toolkit/imperfect.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './levels/imperfect-levels.ts'
import { autopilotDecision, type AutopilotDecision } from './toolkit/autopilot.ts'
import { roomSoundsOf, SoundWatcher } from './audio/events.ts'
import { restartOxRoom, skipOxEnding } from './audio/ox-sounds.ts'
import { HarbourWatch, SIGNAL_NOTE } from './game/harbour-watch.ts'
import { WORLD1_EVENTS } from './audio/recipes.ts'
import { musicTrackFor, roundTrack, type MusicTrack } from './audio/score.ts'
import { nudgeVolume, type Volumes } from './audio/settings.ts'
import { APP_VERSION, BUILD_LABEL, COMMIT_SHA } from './build-info.ts'
import { mountDebugOverlay, readAgent, readAutopilot, readEchoSpot, readFreeze, readGhost, readGhosts, readImperfect, readLead, readLevel, readLoop, readSpawn, readTileRows, spawnQuery } from './debug/overlay.ts'
import { isPracticeStart } from './debug/practice-start.ts'
import { OVERLAY_TEXT } from './render/art/font.ts'
import {
  anyViewLost,
  artFrameIncomplete,
  artLostCount,
  artRestoreCount,
  artStoreStats,
  beginArtFrame,
  forceArtLoss,
  forceArtRestore,
  onArtRestored,
  verifyAllPictures,
} from './render/art-store.ts'
import { CLOCKMAKER_ENDING_IGNORE_SKIP_S, CLOCKMAKER_ENDING_MUSIC, CLOCKMAKER_ENDING_TOTAL_S, CLOCKMAKER_LAST_TICK_S, CLOCKMAKER_MUSIC_START_S, CLOCKMAKER_TICK_S, clockmakerEndingDone, clockmakerEndingSkippable } from './render/clockmaker-ending.ts'
import { mountUnknownLevel } from './debug/unknown-level.ts'
import { EchoHold } from './echo/echo.ts'
import { applyRunStart, hasRunStart, type RunStart } from './game/run-start.ts'
import { FISTS_FIST_LEFT_X, FISTS_FIST_RIGHT_X, FISTS_FIST_W, FISTS_FLOOR_Y } from './boss/fists.ts'
import { keeperEndingCue, keeperEndingInput, type KeeperField } from './boss/keeper-field.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShardsUp, keeperStrikeAnnounce, keeperShutterLeft } from './boss/keeper.ts'
import { KeeperPlayer, type KeeperView } from './boss/keeper-player.ts'
import { keeperEntranceCue, KEEPER_ENTRANCE_RIBBON_F } from './boss/keeper-entrance.ts'
import { FISTS_ENTRANCE_LAND_F } from './boss/fists-entrance.ts'
import { FERRY_DECK_Y } from './boss/ferry.ts'
import { FERRY_AGROUND_F } from './boss/ferry-show.ts'
import { createFistsWinner, fistsFallCue, fistsWinner } from './boss/fists-fall.ts'
import { timedDoorOpen } from './game/timed-door.ts'
import { movingWallX } from './game/walls.ts'
import { createFistsAutopilot } from './boss/fists.autopilot.ts'
import { oxPlayer } from './boss/ox-player.ts'
import { carefulPlayer } from './boss/ferry.autopilot.ts'
import type { FistsField } from './boss/fists-field.ts'
import { FrameWindow, type FrameTimings } from './game/frame-budget.ts'
import { cancelEchoFeedback, createSim, PENDULUM_PASS_F, setTier, simRoomWarp, stepSim, warpReady, type BossHook, type BossStatus, type SimInput, type SimState } from './game/sim.ts'
import { airTouchLineAt, ghostCameHome, lampBox, roomEchoLimit, roomLamps } from './game/echo-rooms.ts'
import { createDeathRecorder, type DeathEvent } from './game/death-record.ts'
import { createSessionLog, isSlowFrame, sessionSettings } from './game/session-log.ts'
import { LEVEL_REVISIONS } from './levels/revisions.ts'
import { createSaveLogButton } from './ui/save-log-button.ts'
import { createFeedbackBox } from './ui/feedback-box.ts'
import { anyAssist } from './game/assists.ts'
import { medalFor } from './game/medals.ts'
import { claimedThisStep, recordSplits, sectionDeltas, sectionDurations } from './game/splits.ts'
import { LEVEL_1_1_REPLAY } from './levels/level1-1.replay.ts'
import { decodeInputs, encodeInputs, encodedFrameCount } from './levels/replay-format.ts'
import { buildMedalGhostTraces } from './levels/medal-ghosts.ts'
import {
  BEST_GHOST_LABEL,
  onlyRequestedGhosts,
  type BestRunGhostRequest,
  type BestRunGhostResponse,
} from './levels/best-run-ghost.ts'
import { buildGhostTrace, ghostFrameAt, type GhostTrace } from './game/ghost.ts'
import { challengeFromSearch, challengeOfRun, challengeQuery, challengeRefusalText, verifyChallenge, type Challenge } from './levels/challenge.ts'
import type { Medal } from './game/medals.ts'
import type { EnemyKind } from './game/enemies.ts'
import type { GhostView } from './render/world.ts'
import { medalTimesFor } from './levels/medal-times.ts'
import { artKitFor, type TileRegion } from './levels/art-kit.ts'
import { captionAt, isCaption, signLineDone, signLineStyle } from './ui/sign-line.ts'
import { isTempest } from './render/art/tempest.ts'
import { surfaceAt } from './render/tempest-afloat.ts'
import { CAMERA_LOOK_MARGIN_X, lookBottomMargin, lookHoldMargin, lookInAir, lookRight, lookTop, lookTopDown, VIEW_H } from './render/camera.ts'
import { levelDrawMeta } from './render/draw-meta.ts'
import { lampHintShown } from './render/lamp-hint.ts'
import { ECHO_MISS_F, stepEchoMiss, type EchoMissState } from './game/echo-miss.ts'
import { captionBoardBox } from './render/closing-draw.ts'
import { TAKE_F } from './render/crown-machines.ts'
import { CLOCKMAKER_LEVEL_ID, clearOutcome, findLevel, isLastLevelOfWorld, levelSet, newestOpenTileIndex, testTileGroups, tileIndexFor, type LevelEntry } from './levels/catalogue.ts'
import { sectionBoundsFor, sectionClaimBoundsFor } from './levels/section-bounds.ts'
import { resolveLevel, rowsFor } from './levels/resolve.ts'
import { simRulesFor } from './levels/sim-rules.ts'
import { showsSignText } from './levels/sign-text.ts'
import { findTestRoom, isTestRoomId } from './levels/test-rooms.ts'
import { LEVEL_BARON_ID } from './levels/levelBaron.level.ts'
import { BONUS_AREA, BONUS_PATH, mapItems, mapNodes, completeLevel, continueLevel, levelHasSecretExit, openedBy, openEarnedWorlds, secretLevelOpen, unlockSecretLevel, WORLD1_AREA, WORLD5_AREA } from './levels/map.ts'
import { openBehindFinished } from './levels/open-finished.ts'
import { bonusWorldUnlocked, recordFoundExit, relicCountWithRun, secretExitFound, tileGroupsWithCompletion, worldCleared, worldCompletion } from './levels/completion.ts'
import { PLAYER_W, TILE } from './physics/constants.ts'
import { FixedStepper } from './physics/loop.ts'
import { atRiggingTop, stepPlayer } from './physics/player.ts'
import { isSolid, parseLevel, tileAt } from './physics/tilemap.ts'
import { fistsJuice } from './render/fists-juice.ts'
import { newOxDeathFlash, oxDrawView, oxHoldTick, oxStepJuice } from './render/ox-juice.ts'
import { Juice, NO_WARP_TEXT, WARP_REFUSED_TEXT, baronHitThisStep, echoRefusedText, type StepFacts, type StompFact } from './render/juice.ts'
import { cueFacts, NO_WARP_CUE_IDLE, stepNoWarpCue, stepSecretNimbus, type NoWarpCueState } from './render/cue-facts.ts'
import { chaserFlashAt, stepChaserFlash, type ChaserFlashMap } from './render/chaser-flash.ts'
import { WarpFx } from './render/warp-fx.ts'
import { skyColourAt } from './render/parallax.ts'
import { PipAnimator } from './render/pose.ts'
import { renderLevelMap, type MapOverlayOptions } from './render/level-map.ts'
import { sprintTrace } from './toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './levels/fun-levels.ts'
import { INK, paletteFor, skyFor } from './render/art/palette.ts'
import { Renderer, PALETTE, type MenuView, type SectionLine, type TileRect } from './render/renderer.ts'
import { TILE_ROW_PITCH, tileRowInView, tileViewportHeight } from './render/menu-layout.ts'
import type { WorldState } from './render/world.ts'
import { focusedLevelId, worldStateOf, type PreviewDraw } from './render/preview.ts'
import { createPreviewRunner } from './game/preview-run.ts'
import { autopilotPlanFor, levelRouteFor, previewBossFightFor } from './levels/autopilot-routes.ts'
import type { FixtureSprite } from './render/world.ts'
import { freshSave, isClockmakerDefeated, isUnlocked, markSkipped, clearBestRun, MAX_BEST_RUN_FRAMES, readSave, recordBaronDefeated, recordBestRun, recordLevelBest, recordRelics, recordSectionBests, relicCountsFor, SAVE_KEY, sectionBests, storeSave, bestRunFor, bestTimeFor, bestTimesFor, unlockLevel, type Save } from './save/save.ts'
import { browserSaveLocks } from './save/save-lock.ts'
import { SaveSession } from './save/save-session.ts'
import { createControlsCard, echoHint } from './ui/controls-card.ts'
import { hintNames, renderHint } from './ui/hint-text.ts'
import { movesOfLevel } from './ui/level-moves.ts'
import { escapeLeavesFullscreen, toggleFullscreen, watchFullscreen } from './ui/fullscreen.ts'
import { controlName, padButtonName } from './ui/gamepad.ts'
import { isPadEvent, isPadJumpEvent, mountGamepad } from './ui/gamepad-shell.ts'
import {
  defaultSettings,
  loadSettings,
  saveSettings,
  SPEEDS,
  type Settings,
} from './settings/settings.ts'
import { backCodes, bindRefusal, isHeld, loadKeyLayout, nextAction, noteKeyLetter, rebind, type Action, keyName } from './ui/bindings.ts'
import { createHeldKeys, pressKey, readLevelInput, releaseKey, type KeyEdge } from './ui/level-input.ts'
import { CONFIRM_CODES, isLevelKey, routeKeyDown } from './ui/key-route.ts'
import { mouseWorksOn, rowAt, toPicture, type RowBox } from './ui/pointer.ts'
import {
  activate,
  backTarget,
  canActivate,
  isVolumeRow,
  menuFor,
  moveFocus,
  moveSelection,
  rowOfIndex,
  scrollToUniformRow,
  scrollUniformBy,
  tileFocusRows,
  TILES_SETTINGS_ROW,
  type FocusDirection,
  type GameScreen,
  type MenuItem,
  type SettingsView,
} from './ui/screens.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#game')
if (!canvas) throw new Error('missing #game canvas')
const skyCanvas = document.querySelector<HTMLCanvasElement>('#sky')
if (!skyCanvas) throw new Error('missing #sky canvas')

/**
 * The save is versioned and migrated on read (`src/save/save.ts`): the key keeps the name G1 wrote,
 * the payload carries the schema version, and G1's unversioned `{ bestSeconds }` store is upgraded in
 * place rather than dropped. Settings are not part of it — they live under their own key.
 */

/** localStorage, or null where reading it throws (private mode, storage disabled). */
function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const params = new URLSearchParams(location.search)

/**
 * The level the URL asked for, resolved before anything is built. A `?level=` id is either a
 * shipped level, a `test-` room, or a typo: the last case mounts a visible error and stops the shell
 * rather than silently opening 1-1, which is what a mistyped debug URL used to do.
 */
/**
 * `?challenge=<level>~<frames>~<inputs>` is a shared run: the level it names, the time it claims and
 * its recorded inputs. It is parsed before anything is built so the level the link names — not
 * `?level=` — is the one resolved and raced. A malformed payload is a rejection, not a crash: it
 * falls back to the level the URL would have opened and refuses the ghost below.
 */
let challengeParseError: string | null = null
const challenge: Challenge | null = (() => {
  try {
    return challengeFromSearch(location.search)
  } catch (error) {
    challengeParseError = (error as Error).message
    return null
  }
})()
/**
 * The level the page will run. A challenge overrides `?level=` only when it names a level that
 * resolves — an unknown id is left to the normal resolution, and `verifyChallenge` then rejects it.
 */
const challengeResolution = challenge === null ? null : resolveLevel(challenge.level)
const challengeLevel =
  challenge !== null && challengeResolution !== null && challengeResolution.kind !== 'unknown'
    ? challenge.level
    : null
const levelId =
  challengeLevel ??
  (readImperfect(location.search) !== null && !new URLSearchParams(location.search).has('level')
    ? IMPERFECT_DEFAULT_LEVEL
    : readLevel(location.search))
const resolution = resolveLevel(levelId)
if (resolution.kind === 'unknown') {
  mountUnknownLevel(document.body, resolution.id)
  throw new Error(`unknown level id "${resolution.id}" — no shipped level and no test room has that id`)
}

/**
 * The stored settings: volumes, speed, assists, reduced motion and the key bindings. Read once at
 * load; every change goes back through `saveSettings`.
 */
let settings: Settings = loadSettings(storage())
void loadKeyLayout(typeof navigator === 'undefined' ? undefined : (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }))

/**
 * Sound. The bank renders in a worker from page load; the context is created right after the first
 * picture and unlocked on the first key, click or tap.
 * `?vol=0` mutes the master for agent-driven browsers, `?audiolog=1` keeps the trace the browser
 * check reads.
 */
const audio = new AudioEngine({
  volumes: settings.volumes,
  muted: params.get('vol') === '0',
  log: params.get('audiolog') === '1',
  worker:
    typeof Worker === 'undefined'
      ? null
      : () => new Worker(new URL('./audio/render.worker.ts', import.meta.url), { type: 'module' }),
  now: () => performance.now(),
})
/** Reads each fixed step for the sounds it raised. */
const sounds = new SoundWatcher()
/** The settings screen's sliders, kept in step with the engine and with localStorage. */
let volumes: Volumes = audio.volumes()
/**
 * The screen that is up. Only `level` steps the simulation. A debug URL (`?level=`, `?x=&y=`,
 * `?echo=`, `?freeze=1`, `?autopilot=1`, `?lead=`) is asking for the level itself, so it starts there
 * and skips the tile view — a camera-lead dial that opened on the menu would never step the camera.
 */
const debugEntry = ['level', 'x', 'y', 'echo', 'freeze', 'autopilot', 'agent', 'imperfect', 'lead', 'fixture', 'challenge'].some((key) => params.has(key))
/**
 * `?ending=1` boots straight onto the ending screen, so `make shots` can capture it without playing
 * the fight. It is a capture entry, not a debug level, so it is separate from `debugEntry`.
 */
const endingEntry = params.get('ending') === '1'
/**
 * `?ending=clockmaker` boots straight onto The Clockmaker’s ending, the debug start for it
 * (his level is 5-B). `?endingAt=<seconds>` holds that ending on one moment for captures.
 */
const clockEndingEntry = params.get('ending') === 'clockmaker'
const clockEndingHoldS = (() => {
  if (!clockEndingEntry) return null
  const raw = params.get('endingAt')
  if (raw === null) return null
  const v = Number.parseFloat(raw)
  return Number.isFinite(v) && v >= 0 ? v : null
})()
/**
 * `?track=1` (with `?record=1` as its old name) turns on the local session log: everything the play
 * session did — build and level info, every frame's inputs, the readable events with frame and
 * position — buffered in memory, saved as one file by the SAVE LOG button and never sent anywhere.
 * The death recorder (E) stays on under the same flag. Off by default: both factories return `null`
 * when the flag is absent, so no buffer exists and the per-step path is one null-check.
 *
 * `track` and `record` are deliberately NOT in `debugEntry`: adding them there would force the level
 * screen for a URL that only wants to carry a flag.
 */
const tracking = params.get('track') === '1' || params.get('record') === '1'
const deathRecorder = createDeathRecorder(tracking)
// The options (including the settings snapshot) are built only while tracking is on: an ordinary
// page reads no extra state and holds no log object at all.
const sessionLog = tracking
  ? createSessionLog(true, {
      commit: COMMIT_SHA,
      version: APP_VERSION,
      window: { w: window.innerWidth, h: window.innerHeight },
      device: 'keyboard',
      settings: sessionSettings(settings),
    })
  : null
let screen: GameScreen = clockEndingEntry ? 'clockending' : endingEntry ? 'ending' : debugEntry ? 'level' : 'tiles'
/**
 * True while the ending on screen is the `?ending=1` capture entry, which boots the screen without a
 * boss win and so offers MAP alone. Leaving that screen clears it, so the real ending a later Baron
 * win shows in the same tab leads with CONTINUE again.
 */
let endingCapture = endingEntry
/** `?map=1` shows the overworld map instead of the catalogue grid on the tile screen. */
const mapMode = params.get('map') === '1'
/**
 * `?bonus=1`: test-only preview of the unlocked bonus world. The grid's BONUS WORLD row and the map's
 * bonus area show as if the 100 % unlock were met, without writing the save; runs started under it
 * are practice starts (no best time, unlock or medal is recorded).
 */
const bonusPreview = params.get('bonus') === '1'
/**
 * True on a test entry that must not touch the shared live save: the bonus preview (`?bonus=1`) and
 * the Clockmaker ending's capture entry (`?ending=clockmaker`). Every write — the boot seed, a
 * migration, the earned unlocks, the save session and the settings — goes through `writeStorage`,
 * a read-through wrapper whose writes do nothing on these entries, so the whole localStorage stays
 * byte for byte as it was.
 */
const readOnlyVisit = bonusPreview || clockEndingEntry

/**
 * The storage the page writes through: localStorage, or on a read-only visit a wrapper that reads
 * through to it and drops every write (see `readOnlyVisit`).
 */
function writeStorage(): Storage | null {
  const real = storage()
  if (real === null || !readOnlyVisit) return real
  return {
    get length(): number {
      return real.length
    },
    clear: () => {},
    getItem: (key: string) => real.getItem(key),
    key: (index: number) => real.key(index),
    removeItem: () => {},
    setItem: () => {},
  }
}
/** `?tileRows=6`: test-only, adds the not-yet-shipped rows so the scrolling check has six. */
const testTileRows = readTileRows(location.search)
/** The selected row on the current menu screen. */
let selected = 0
/** The tile view's vertical scroll offset, in logical pixels; the shell owns it so the wheel can move it. */
let tileScroll = 0
/** The tile screen's row whose music was last asked for. */
let askedRow = -1

/** The camera's look-ahead: `?lead=<px>` dials it, `CAMERA_LEAD_X` when the URL names none. */
const lead = readLead(location.search)

const renderer = new Renderer(canvas, skyCanvas, lead)
// A loss and a restore can both fall between two frames (a hidden tab, a sleeping laptop): the next frame
// still has to set the views' own context state again.
onArtRestored(() => {
  viewsNeedRestore = true
})
window.addEventListener('resize', () => {
  renderer.fit()
  sessionLog?.setWindow(window.innerWidth, window.innerHeight)
})
// Fullscreen changes the window size, so the canvas has to re-fit on every change, not just a resize.
watchFullscreen(() => renderer.fit())

// The SAVE LOG button and the FEEDBACK note box it opens from the pause menu or the results screen.
// Both are DOM overlays beside the controls card (built after `currentLevel` is set) and exist only
// while tracking is on: without ?track=1 nothing is added to the page at all.
const saveLogButton =
  sessionLog === null
    ? null
    : createSaveLogButton(document.body, () => {
        // A click behind the open FEEDBACK box does nothing.
        if (feedback !== null && feedback.isOpen()) return
        exportSessionLog()
      })
const feedback = sessionLog === null ? null : createFeedbackBox(document.body)
// On by default on the dev server, `?debug=1` forces it on and `?debug=0` hides it; a production
// build hides it unless `?debug=1` is set, so a shipped screenshot carries no debug noise. O copies
// the spot Pip is standing on, so a visual bug can be reopened exactly there — P stays the pause.
const overlay = mountDebugOverlay({
  search: location.search,
  spawnLink: () => ({ query: spawnQuery(sim.player.x, sim.player.y), copied: 'Spawn URL copied' }),
  devBuild: import.meta.env.DEV,
})

/**
 * The save, read once at load. The tile view's lock state comes from it, never from a catalogue literal.
 *
 * A first run has no stored key, and `isUnlocked` is default-open, so an untracked save would leave
 * the lock gate inert — every level would open on a brand-new browser. Seed `freshSave()` at boot,
 * but only when the key is missing: `readSave` also returns `EMPTY_SAVE` for a corrupt, contentless
 * or future-version payload, which it deliberately leaves in the store for a later build. Seeding on
 * the returned value would clobber those; seeding on a missing key preserves them.
 */
// `?ending=clockmaker` only shows a picture show, and `?bonus=1` is a preview, both on an address that
// shares its save with the live game: `writeStorage` drops every write on those two entries.
const bootStorage = writeStorage()
const bootRead = readSave(bootStorage)
let save: Save = bootRead.save
if (bootStorage !== null && bootRead.status === 'missing') {
  save = freshSave()
  storeSave(bootStorage, save)
}
// A player who beat the Baron before he opened World 2 finds it open, and a level added behind one they
// had already finished is open too.
const earned = openBehindFinished(openEarnedWorlds(save))
if (earned !== save) {
  save = earned
  storeSave(bootStorage, save)
}
// The Thirteenth Hour's scenery is prepared only when the bonus world is unlocked (or previewed):
// measured about 420 ms of the page load, and a player without the unlock never sees it.
prepareBonusSceneryIfUnlocked()

/** The save-failure notice: progress still counts this visit, but a reload will not keep it. */
const SAVE_NOTICE = 'PROGRESS NOT SAVED - THIS VISIT ONLY'
function showSaveNotice(): void {
  showToast(SAVE_NOTICE, 6000)
}

/**
 * The save's write path: apply one progress change to the screen's save at once, and write it —
 * with every earlier change that has not reached storage yet — to the latest stored save under the
 * save lock, never over a save a newer build wrote. Two open tabs share one store, so each change
 * is merged into what is stored now rather than into the copy read at boot; a full storage keeps
 * every change in memory and the next commit after space returns writes them all. When the write
 * does not land, a short notice says progress is session-only.
 */
const saveSession = new SaveSession(writeStorage, save, browserSaveLocks())

/**
 * Take the save the screen reads. The tile view's selection is re-resolved by identity, because a
 * save change can grow or shrink the catalogue (a secret level unlocked or gone in another tab).
 */
function setSave(next: Save): void {
  if (next === save) return
  save = next
  keepTileSelectionOnNewCatalogue()
  prepareBonusSceneryIfUnlocked()
}

/** Prepare The Thirteenth Hour's scenery the first time the bonus world is unlocked (or previewed). */
function prepareBonusSceneryIfUnlocked(): void {
  if (bonusUnlockedNow()) renderer.prepareBonusScenery()
}

function commitProgress(change: (latest: Save) => Save): void {
  saveSession.commit(change, (result) => {
    // The screen reads `save`; keep it in step with the session's merged save, and say when the
    // write did not land.
    setSave(saveSession.save)
    if (result.status !== 'saved') showSaveNotice()
  })
  setSave(saveSession.save)
}

/**
 * Another tab wrote the save (a storage event), or this tab came back into view: put this visit's
 * changes back if the stored save does not hold them — a write from another tab that read a copy
 * from before they landed can replace them. Writes only when the stored save changes, so two tabs
 * never write back and forth.
 */
function reconcileProgress(): void {
  // Only keeps the screen's save in step with what the store now holds; the notice is for a new
  // change of the player that could not be written, never for this.
  saveSession.reconcile(() => {
    setSave(saveSession.save)
  })
}
window.addEventListener('storage', (event) => {
  // A removed key or a cleared store is not a write to put this visit's changes back into: a removed
  // save stays removed until the player makes a new change.
  if (event.key === null || event.newValue === null) return
  if (event.key !== SAVE_KEY) return
  reconcileProgress()
})

/** When The Clockmaker's ending started (ms), how many of its slowed ticks have sounded, and its last beat. */
let clockEndingStartMs = performance.now()
let clockTicksPlayed = 0
let clockLastTickPlayed = false

/**
 * Seconds into The Clockmaker's ending: held at `?endingAt=` when that is set. While the tab is
 * hidden, or visible again but before its first drawn frame, the clock stands at the moment it was
 * hidden; the first drawn frame resumes it from there.
 */
function clockEndingClock(): number {
  if (clockEndingHoldS !== null) return clockEndingHoldS
  // The clock stands still while the tab is hidden and while the picture is missing.
  const now = hiddenAt !== null ? hiddenAt : graphicsLost ? graphicsLostAt : performance.now()
  return (now - clockEndingStartMs) / 1000
}

/**
 * Begin The Clockmaker's ending. It only shows: the win itself wrote the finished game to the save with the run's
 * times, before this starts. The music is asked for at once and starts after the slowed tick and a silence.
 */
function startClockmakerEnding(): void {
  clockEndingStartMs = performance.now()
  clockTicksPlayed = 0
  clockLastTickPlayed = false
  audio.requestTrack(CLOCKMAKER_ENDING_MUSIC)
  show('clockending')
}

/** True when the run that stands has won all of the Clockmaker's rooms, in his own level. */
function clockmakerBeaten(): boolean {
  return currentLevel === CLOCKMAKER_LEVEL_ID && sim.boss !== null && sim.boss.status().hp === 0
}

/** Leave The Clockmaker's ending for the map (the tile view; the map itself when `?map=1`). */
function finishClockmakerEnding(): void {
  if (screen !== 'clockending') return
  // A looping autopilot starts its next run instead, as it does from the results. The ending's link only shows.
  if (loopAutopilot && !clockEndingEntry) {
    resetGame()
    show('level')
    return
  }
  show('tiles')
}

/** A key pressed during the ending: ignored for the first second, then it skips straight to the map. */
function skipClockmakerEnding(): void {
  if (!clockmakerEndingSkippable(clockEndingClock())) return
  finishClockmakerEnding()
}
// The debug start only shows the ending: the save stays as it is, because nothing was won.
if (clockEndingEntry) startClockmakerEnding()

/**
 * The tile view's rows, grouped under their set headings, and the same rows flattened for selection.
 * A level the save has not unlocked is marked locked: drawn dimmed, and confirming it starts nothing.
 *
 * Resolved against the current save on every read rather than once at load — the same hazard the
 * map's `mapNodesNow()` documents: clearing a level writes an unlock, and the tile view must show it
 * on the next frame without a reload.
 */
type TileGroupsView = NonNullable<MenuView['groups']>
let groupsSave: Save | null = null
let groupsCache: TileGroupsView = []
function levelGroupsNow(): TileGroupsView {
  // The counts are computed once per save object, never per frame: every progress change replaces
  // `save` (`commitProgress`), so the identity is the cache key and the next frame after a change
  // recounts.
  if (groupsSave !== save) {
    const unlocked = (id: string) => isUnlocked(save, id)
    const shipped = tileGroupsWithCompletion(save, unlocked, undefined, bonusUnlockedNow())
    // Test-only rows (`?tileRows=<n>`) sit below the shipped ones; without the parameter this is the
    // shipped catalogue untouched, so no new level can appear in the game's own list.
    groupsCache = testTileRows <= shipped.length ? shipped : [...shipped, ...testTileGroups(testTileRows - shipped.length, unlocked)]
    groupsSave = save
  }
  return groupsCache
}
function tilesNow() {
  return levelGroupsNow().flatMap((group) => group.items)
}
/** Tiles per set, in drawing order — the grid the tile view's focus moves across. */
function tileRowSizesNow() {
  return levelGroupsNow().map((group) => group.items.length)
}

/**
 * True while the map screen is showing the bonus world's own area (`?map=1`). The bonus area is a
 * step off the world map, never a replacement for it: right from the base area's last node enters
 * it and left from B-1 comes back, so World 5 stays reachable after the unlock.
 */
let mapOnBonus = false

/**
 * True when the bonus world is shown as unlocked: the save holds the 100 % unlock, or the test-only
 * `?bonus=1` preview asks to see it without touching the save. The grid's BONUS WORLD row and the
 * map's bonus area read this; nothing writes it to the save.
 */
function bonusUnlockedNow(): boolean {
  return bonusPreview || bonusWorldUnlocked(save)
}

/**
 * The map's nodes, resolved against the current save on every read rather than once at load: clearing
 * a level writes an unlock, and the map must show it on the next frame without a reload. The bonus
 * area's nodes are all open once the bonus world is unlocked: B-1 to B-4 all ship a level module.
 */
function mapNodesNow() {
  const area = mapAreaNow()
  const unlocked = area === BONUS_AREA ? () => true : (id: string) => isUnlocked(save, id)
  return mapNodes(unlocked, undefined, area)
}

/**
 * The world's map the map screen draws: World 5's once The Clockmaker is beaten (the finished game,
 * its last level's tile marked), World 1's otherwise — or the bonus world's own area while the player
 * has stepped into it and the save holds the unlock. Read from the save on every call, so a reload
 * keeps the finished map and every level stays playable.
 */
function mapAreaNow() {
  const base = isClockmakerDefeated(save) ? WORLD5_AREA : WORLD1_AREA
  return mapOnBonus && bonusUnlockedNow() ? BONUS_AREA : base
}

/**
 * The heading over the map being drawn: World 1's own (absent, the default), World 5's with its last
 * level named, and the bonus area's own heading — never a level named after it, since its last level
 * is not built yet.
 */
function mapHeadingNow(): string | undefined {
  const area = mapAreaNow()
  if (area === WORLD1_AREA) return undefined
  if (area === BONUS_AREA) return area.heading
  return `${area.heading} · ${mapFinishedNodeNow()}`
}

/** The node ids of the map being drawn. */
function mapNodeIdsNow(): readonly string[] {
  return mapAreaNow().nodeIds
}

/** The last level of the map being drawn: the finished mark sits on its tile when the game is finished. */
function mapFinishedNodeNow(): string {
  const ids = mapNodeIdsNow()
  return ids[ids.length - 1]
}

/** The map's rows as menu items, so the shell's selection and `canActivate` gate serve it unchanged. */
function mapItemsNow() {
  return mapItems(mapNodesNow())
}

/**
 * The drawn world's collection totals, for the map header's `n/m`. Resolved against the current save
 * on every read for the same reason `mapNodesNow` is: a secret exit found mid-session must move the
 * tally on the next frame. The drawn map is world 1's area, so its own `set` picks the entry; a
 * catalogue that somehow lacks it falls back to the first world rather than drawing nothing.
 */
function mapCompletionNow() {
  // The bonus world has no total: its set stays out of every tally, so its map draws no `n/m` line.
  if (mapAreaNow() === BONUS_AREA) return undefined
  const worlds = worldCompletion(save)
  return worlds.find((world) => world.set === mapAreaNow().heading) ?? worlds[0]
}

/**
 * "Does this node's level hold a secret exit, and has it been found?" — the answer the map's door
 * marker draws. `null` for a level with no switch, so every other node's line stays unchanged.
 */
function secretExitStateNow(id: string): boolean | null {
  const level = findLevel(id)
  if (level === undefined || !levelHasSecretExit(level)) return null
  return secretExitFound(save, level)
}

/**
 * The rows the tile screen is showing: the map's path when `?map=1`, the catalogue grid otherwise.
 * The catalogue screen ends with the fixed SETTINGS entry, so a player finds the settings before
 * starting a level; it is appended after every tile, so no tile's index moves.
 */
function tileScreenItems() {
  return mapMode ? mapItemsNow() : [...tilesNow(), TILES_SETTINGS_ROW]
}

/** The catalogue's set rows — the grid the scroll window and the live preview follow. */
function tileScreenRows() {
  return mapMode ? [mapNodeIdsNow().length] : tileRowSizesNow()
}

/** The rows focus moves across: the set rows, then the fixed SETTINGS row when the screen has it. */
function tileScreenFocusRows() {
  return mapMode ? [mapNodeIdsNow().length] : tileFocusRows(tileRowSizesNow(), true)
}

/** True when the tile screen's selected row is the fixed SETTINGS entry rather than a tile. */
function settingsRowSelected(): boolean {
  return screen === 'tiles' && !mapMode && selected >= tilesNow().length
}

/**
 * What the tile view's selected row points at, by identity rather than by index: the fixed SETTINGS
 * row, or a tile by its level id (the map node id in map mode). A save change from another tab can
 * grow or shrink the catalogue — a secret level found elsewhere — which shifts every index after it.
 */
type TileSelection = { readonly kind: 'settings' } | { readonly kind: 'tile'; readonly level: string }

/**
 * The tile screen's selected row for a level: its map node, or its catalogue tile. With no focused
 * level yet — a fresh page load — the catalogue opens on the newest open level the save names, else
 * the first tile.
 */
function tileScreenIndexFor(level: string | null): number {
  if (!mapMode) return level === null ? newestOpenTileIndex(tilesNow(), save.unlockedLevels) : tileIndexFor(tilesNow(), level)
  const i = level === null ? -1 : mapNodeIdsNow().indexOf(level)
  return i >= 0 ? i : 0
}
/** The tile view's scrolling window, in logical pixels, from the number of rows it is showing. */
function tileViewportNow(): number {
  return tileViewportHeight(tileScreenRows().length)
}

/** Keep the selected row inside the tile view's window; a row already in view does not move it. */
function followTileSelection(): void {
  if (mapMode || settingsRowSelected()) return
  const rows = tileScreenRows()
  tileScroll = scrollToUniformRow(rows.length, TILE_ROW_PITCH, rowOfIndex(rows, selected), tileViewportNow(), tileScroll)
}

/** True when the tile at `index` sits in the tile view's window, so its live preview may play. */
function tileIndexVisible(index: number): boolean {
  if (mapMode || index < 0 || index >= tilesNow().length) return false
  const rows = tileScreenRows()
  return tileRowInView(rowOfIndex(rows, index), tileViewportNow(), tileScroll)
}

/** True when the selected tile's row is in the tile view's window, so its live preview should play. */
function focusedTileVisible(): boolean {
  if (mapMode || settingsRowSelected()) return false
  return tileIndexVisible(selected)
}

/**
 * The last bonus level whose module exists (B-4, all four built): the picture a not-built bonus tile
 * would keep behind the panel, so a bonus tile without a module never jumps to a world's meadow.
 */
function lastBuiltBonusLevel(): LevelEntry | null {
  for (let i = BONUS_PATH.length - 1; i >= 0; i--) {
    const level = findLevel(BONUS_PATH[i])
    if (level !== undefined) return level
  }
  return null
}

/**
 * The level the tile view previews for `id`: the level itself, or — for a bonus tile whose module is
 * not built yet (none today: B-1 to B-4 are built) — the last built bonus level, whose night sky and
 * snow stay behind the panel. Any other unknown id has no preview.
 */
function previewLevelFor(id: string | null): LevelEntry | null {
  if (id === null) return null
  const level = findLevel(id)
  if (level !== undefined) return level
  return BONUS_PATH.includes(id) ? lastBuiltBonusLevel() : null
}

/** The id of the level the preview plays for `id`, or null — `previewLevelFor` as the still's id. */
function previewLevelIdFor(id: string | null): string | null {
  return previewLevelFor(id)?.id ?? null
}

/**
 * The level the menu's live preview plays, or null: the selected tile on the tile view, the last
 * selected tile while SETTINGS has the focus there, and that same last tile as the backdrop of the
 * settings screen when they were opened from the level selection. The map view plays no preview, and
 * settings opened from a level's pause menu keep the level behind them.
 */
function previewTargetLevel() {
  if (mapMode) return null
  if (screen === 'tiles') {
    if (settingsRowSelected()) {
      if (lastTileLevel === null) return null
      const index = tilesNow().findIndex((item) => item.level === lastTileLevel)
      return tileIndexVisible(index) ? previewLevelFor(lastTileLevel) : null
    }
    return focusedTileVisible() ? previewLevelFor(focusedLevelId({ items: menuItems(), index: selected }) ?? null) : null
  }
  if (screen === 'settings' && settingsFrom === 'tiles') {
    // The same level id captured when the settings opened serves the backdrop and the return.
    return previewLevelFor(tileReturnLevel)
  }
  return null
}

/** The level the tile view starts, kept so leaving a run returns to the same tile. */
let focusedLevel: string | null = null
// The list opens where the player is: with no focused level yet, the newest open tile (else the
// first), scrolled into view so its live preview plays.
selected = tileScreenIndexFor(focusedLevel)
followTileSelection()
/** The level id (the map node id in map mode) of the last tile row the tile view selected. */
let lastTileLevel: string | null = tileScreenItems()[selected]?.level ?? null
/** What the tile view's selected row points at, kept by identity so a save change cannot re-target it. */
let selectedIdentity: TileSelection = { kind: 'tile', level: lastTileLevel ?? '' }
rememberTileSelection()
/** The screen the settings were opened from, so BACK and the back key return there. */
let settingsFrom: GameScreen | null = null
/**
 * The tile to reselect when settings close back onto the tile view, by its level id (the map node id
 * in map mode) rather than its index: a tile that appears meanwhile (1-S) shifts every tile after it.
 * Null on every other return to the tile view.
 */
let tileReturnLevel: string | null = null
/**
 * The level the level screen is running, and its parsed map. A test room (`?level=test-<name>`)
 * resolves to its own rows here, so it plays exactly like a shipped level without ever being one.
 */
let currentLevel = resolution.id
let map = parseLevel(resolution.rows)

// The controls card, opened by H, by pad SELECT, and from a menu row. It is not shown on load: the
// title screen is the first thing a player sees, and it carries CONTROLS as a row of its own. Its
// labels are read from the pad's live state on every open, so a card opened while a pad is connected
// never falls back to keyboard codes. It is built after `currentLevel` is set, because its first
// render reads the level's moves (a dev page keeps the `let` in its temporal dead zone).
const controls = createControlsCard(document.body, {
  padConnected: () => gamepad.isConnected(),
  // The card names only the moves the level it opens over has: a level without nets never says
  // "Climb rigging", and the old Spin jump row is on no level.
  moves: () => movesOfLevel((findLevel(currentLevel) ?? findTestRoom(currentLevel))?.rows ?? []),
  // The keys the player really set, read every time the card opens.
  bindings: () => settings.bindings,
})

/** The name tag each tier's ghost carries. Uppercase because the font has no lowercase. */
const GHOST_LABELS: Readonly<Record<Medal, string>> = {
  author: OVERLAY_TEXT.ghostAuthor,
  gold: OVERLAY_TEXT.ghostGold,
  silver: OVERLAY_TEXT.ghostSilver,
  bronze: OVERLAY_TEXT.ghostBronze,
}

/**
 * `?ghosts=gold,silver` (or the older `?ghost=1` for the author tier) races the recorded 1-1 run
 * beside the live attempt. Every tier's trace is built once, here, off the frame loop — rebuilding
 * per frame would allocate every step and fail the structural budget. Only 1-1 has recordings, so
 * another level draws none.
 */
const requestedGhostTiers: readonly string[] = (() => {
  const named = readGhosts(location.search)
  if (named.length > 0) return named
  return readGhost(location.search) ? ['author'] : []
})()

/** The name tag a shared run's ghost carries. Uppercase: the font has no lowercase. */
const CHALLENGE_GHOST_LABEL = 'RIVAL'

/**
 * A challenge is honoured only when its inputs replay to the time it claims on the level the page
 * loaded. The verdict drives both the ghost and the rejection notice below.
 */
const challengeVerdict = challenge === null ? null : verifyChallenge(challenge, map, currentLevel)
const challengeGhost: GhostTrace | null =
  challenge !== null && challengeVerdict?.ok === true ? buildGhostTrace(map, decodeInputs(challenge.inputs), simRulesFor(currentLevel)) : null
if (challenge !== null && challengeVerdict?.ok !== true) {
  challengeParseError = challengeVerdict?.reason ?? 'invalid challenge'
}

/** The medal ghosts `?ghosts=` asks for. */
function buildMedalGhostViews(): readonly GhostView[] | undefined {
  if (levelId !== '1-1' || requestedGhostTiers.length === 0) return undefined
  const traces = buildMedalGhostTraces(map, decodeInputs(LEVEL_1_1_REPLAY.inputs), () => simRulesFor(currentLevel))
  const views: GhostView[] = []
  for (const tier of requestedGhostTiers) {
    const trace = traces.get(tier as Medal)
    if (trace !== undefined) views.push({ trace, label: GHOST_LABELS[tier as Medal] })
  }
  return views
}

/** The level the requested medal ghosts are recorded on (`?ghosts=`/`?ghost=`). */
const REQUESTED_GHOSTS_LEVEL = '1-1'

/**
 * The ghosts the address asks for, each with the level it belongs to: a valid challenge's RIVAL
 * belongs to the challenge's own level (SHARE makes one for every level), the medal and AUTHOR
 * ghosts to 1-1. They are shown only in that level, and belong to the linked run and its retries;
 * a new tile or CONTINUE start clears them.
 */
let urlGhosts: { readonly level: string; readonly views: readonly GhostView[] } | undefined = (() => {
  if (challengeGhost !== null && challenge !== null) return { level: challenge.level, views: [{ trace: challengeGhost, label: CHALLENGE_GHOST_LABEL }] }
  const medalGhosts = buildMedalGhostViews()
  return medalGhosts === undefined ? undefined : { level: REQUESTED_GHOSTS_LEVEL, views: medalGhosts }
})()
/** A page that names its ghosts shows only those, in their own level; the stored BEST ghost stays off there. */
let requestedOnlyGhosts = onlyRequestedGhosts(location.search)

/**
 * A link that only asks for ghosts (`?ghosts=`, `?ghost=`) has no level of its own: it opens the
 * picker, and the first level started there is the linked run and keeps the ghosts.
 */
const ghostOnlyLink = requestedGhostTiers.length > 0 && !debugEntry

/** The worker that validates a stored best run off the main thread, or null when unavailable. */
let bestGhostWorker: Worker | null = null
try {
  bestGhostWorker =
    typeof Worker === 'undefined'
      ? null
      : new Worker(new URL('./levels/best-run-ghost.worker.ts', import.meta.url), { type: 'module' })
} catch {
  bestGhostWorker = null
}

/** The stored run the current BEST ghost belongs to: level, time and encoded inputs. */
let bestGhostKey: string | null = null
let bestGhost: GhostView | null = null
/** True once the current key has a result (a ghost or a rejection), so a rejected run is not rebuilt. */
let bestGhostReady = true
let bestGhostPending: { id: number; key: string } | null = null
let bestGhostRequestId = 0

if (bestGhostWorker !== null) {
  bestGhostWorker.onmessage = (event: MessageEvent<BestRunGhostResponse>) => {
    if (bestGhostPending === null || event.data.id !== bestGhostPending.id) return
    bestGhostPending = null
    bestGhost = event.data.trace === null ? null : { trace: event.data.trace, label: BEST_GHOST_LABEL }
    bestGhostReady = true
    refreshGhostViews()
  }
  // A worker that cannot start must not stall gameplay on a full replay: fail closed (no BEST
  // ghost) and keep the frame loop free. The worker is the only place a stored run is validated.
  bestGhostWorker.onerror = () => {
    bestGhostWorker = null
    bestGhostPending = null
    bestGhost = null
    bestGhostReady = true
    refreshGhostViews()
  }
}

/**
 * The player's stored best run on this level as a ghost view, built from the save's encoded inputs
 * through the simulation's own step. Null when the page asked for specific ghosts, no best run is
 * stored, the stored value cannot be decoded, or the replay does not finish at the stored best time.
 * BEST is published only after that validation succeeds; a rejected run is cached as no ghost.
 */
function bestGhostViewNow(): GhostView | null {
  if (requestedOnlyGhosts && urlGhosts !== undefined && currentLevel === urlGhosts.level) return null
  const encoded = bestRunFor(save, currentLevel)
  if (encoded === null) {
    bestGhostKey = null
    bestGhost = null
    bestGhostReady = true
    bestGhostPending = null
    return null
  }
  const bestTime = bestTimeFor(save, currentLevel)
  const key = `${currentLevel}\u0000${String(bestTime)}\u0000${encoded}`
  if (key !== bestGhostKey) {
    bestGhostKey = key
    bestGhost = null
    bestGhostReady = false
    bestGhostPending = null
    let frames = 0
    try {
      frames = encodedFrameCount(encoded, MAX_BEST_RUN_FRAMES)
    } catch {
      frames = 0
    }
    const expectedFrames = bestTime === null ? 0 : Math.round(bestTime * 60)
    const validShape =
      bestTime !== null &&
      frames > 0 &&
      Number.isSafeInteger(expectedFrames) &&
      expectedFrames > 0 &&
      expectedFrames === frames &&
      expectedFrames / 60 === bestTime
    if (validShape) {
      const rules = simRulesFor(currentLevel)
      if (bestGhostWorker !== null) {
        const id = ++bestGhostRequestId
        const request: BestRunGhostRequest = {
          id,
          rows: rowsFor(currentLevel) ?? [],
          rules,
          encoded,
          bestTime,
        }
        try {
          bestGhostPending = { id, key }
          bestGhostWorker.postMessage(request)
        } catch {
          bestGhostWorker = null
          bestGhostPending = null
          bestGhost = null
          bestGhostReady = true
        }
      } else {
        // No worker: fail closed instead of replaying a stored run on the main thread.
        bestGhost = null
        bestGhostReady = true
      }
    } else {
      bestGhostReady = true
    }
  }
  return bestGhostReady ? bestGhost : null
}

/**
 * The ghosts the level races: the address's own ghosts when this is the level they belong to, or
 * the player's stored best run as BEST on a plain page. `?ghosts=` and `?challenge=` are exclusive;
 * the legacy `?ghost=1` AUTHOR ghost still shows beside BEST. Rebuilt when a run starts so a retry
 * after a faster clear races the new best.
 *
 * A ghost-only link (`?ghosts=`) has no level of its own, and its requested medal ghosts are 1-1's
 * recordings: they are raced only in 1-1. Another level started from that picker is a normal run of
 * its own, with its own stored BEST ghost and none of the requested ones.
 */
let ghostViews: readonly GhostView[] | undefined = urlGhosts?.views

function refreshGhostViews(): void {
  const linked = urlGhosts !== undefined && currentLevel === urlGhosts.level ? urlGhosts.views : undefined
  if (requestedOnlyGhosts && linked !== undefined) {
    ghostViews = linked
    return
  }
  const views: GhostView[] = linked === undefined ? [] : [...linked]
  const best = bestGhostViewNow()
  if (best !== null) views.push(best)
  ghostViews = views.length === 0 ? undefined : views
}
refreshGhostViews()

/**
 * `?autopilot=1`: the level plays itself. The driver replaces the keyboard's input for every fixed
 * step, so the run goes through the same `advance()` a player's does — no simulation shortcut.
 */
let autopilot = readAutopilot(location.search)
  ? (levelRouteFor(currentLevel)?.driver() ?? createAutopilotDriver(autopilotPlanFor(currentLevel)))
  : null

/**
 * `?agent=1`: the level plays itself from the *learned* policy. The driver turns the trained weights
 * into the same `SimInput` the keyboard produces, so the run goes through the same `advance()` a
 * player's does — no simulation shortcut, and no scripted decision anywhere in the loop. The model is
 * the one `make train` produces for level 1-1, so this is the playback half of the learned agent.
 */
let agent = readAgent(location.search) ? createAgentDriver(LEVEL_1_1_MODEL) : null

/**
 * `?imperfect=<seed>`: the level plays itself from the *imperfect runner* for that seed — the
 * scripted autopilot with seeded reaction delay, mistimed jumps, dropped presses and hesitation. The
 * runner is deterministic, so the seed replays the identical input stream a test measured, and the
 * run can be recorded with `make agent-video`. Casual pace (no sprint), matching `make imperfect`.
 * Without a `level=` it plays the old 1-1. A level it cannot play gets no driver and says so.
 */
const imperfectSeed = readImperfect(location.search)
let imperfect =
  imperfectSeed === null || !imperfectPlays(currentLevel)
    ? null
    : createImperfectDriver({ seed: imperfectSeed, echoPlacements: imperfectPlacementsFor(currentLevel), sprint: false })

/**
 * A looping run restarts itself after the results screen, so the operator opens one URL and watches
 * the level play over and over. Looping is opt-in via `?loop=1`; a plain `?autopilot=1` stays on its
 * results screen as the single recorded clear. The hold keeps the results screen's time and best
 * time readable before the next run starts.
 */
let loopAutopilot = readLoop(location.search)
const RESULTS_HOLD_MS = 1500
let loopRestartTimer = 0

// The pad presses the game's own keys, so nothing downstream knows a controller exists — and the
// card switches to pad labels the moment one connects.
const gamepad = mountGamepad(navigator, {
  onConnect: (connected) => {
    controls.setPad(connected)
    // A pad that disconnects mid-hold is not the player letting go: the waiting refusal is dropped,
    // not said.
    if (!connected) cancelWaitingRefusal()
    sessionLog?.setDevice(connected ? 'pad' : 'keyboard', logPlace())
  },
  // Read live, so a rebind in the settings screen moves the pad on the next frame.
  bindings: () => settings.bindings,
})

/** Set once the sign's hint has been shown for this run, so walking past twice does not repeat it. */
let signShown = false
/** The sign's line while it is up, for a room that takes it down early (`hintGoneAtCol`). */
let signHintEl: HTMLDivElement | null = null
/** That line hangs under its board, so it belongs to this run of the level and goes with it. */
let signHintIsCaption = false
/** The hint stone's popup, kept between frames so it can follow Pip instead of timing out. */
let hintEl: HTMLDivElement | null = null

/** The running level's own sign text: a shipped level's, or a test room's; undefined when it declares none. */
function levelHint(): string | undefined {
  return findLevel(currentLevel)?.hint ?? findTestRoom(currentLevel)?.hint
}

/** The hint line as shown: its key placeholders filled with the controls the player has set. */
function levelHintLine(): string {
  const names = hintNames(controls.isPad(), settings.bindings)
  const own = levelHint()
  return own === undefined ? echoHint(names.echo) : renderHint(own, names)
}

/**
 * The sign's hint. It sits over the level rather than pausing it: the player is about to attempt the
 * gap, and a modal at that moment is a worse interruption than a line at the bottom of the screen.
 */
function showSignHint(): void {
  const el = document.createElement('div')
  el.id = 'echo-hint'
  // The level's own lesson when it declares one; 1-1's platform hint otherwise.
  el.textContent = levelHintLine()
  el.style.cssText = signLineStyle(artKitFor(currentLevel))
  document.body.append(el)
  signHintEl = el
  signHintIsCaption = isCaption(artKitFor(currentLevel))
  setTimeout(() => el.remove(), 6000)
}

/**
 * When the sign's line comes down early: the shipped level's own columns, or a test room's. A shipped
 * level and its room declare the same ones, so the line reads the same in both.
 */
function signLineEnds(): { readonly hintGoneAtCol?: number; readonly hintGoneBeforeCol?: number; readonly hintGoneAtGhost?: TileRegion; readonly hintGoneAtEnemy?: EnemyKind } | undefined {
  const level = findLevel(currentLevel)
  const room = findTestRoom(currentLevel)
  if (level === undefined && room === undefined) return undefined
  return {
    hintGoneAtCol: level?.hintGoneAtCol ?? room?.hintGoneAtCol,
    hintGoneBeforeCol: level?.hintGoneBeforeCol ?? room?.hintGoneBeforeCol,
    hintGoneAtGhost: level?.hintGoneAtGhost ?? room?.hintGoneAtGhost,
    hintGoneAtEnemy: level?.hintGoneAtEnemy ?? room?.hintGoneAtEnemy,
  }
}

/** Take the sign's line down once Pip has reached the column the level names, or the enemy it speaks of is dead; every other level keeps its 6 s. */
function updateSignHint(sim: SimState): void {
  if (signHintEl === null) return
  if (!signLineDone(signLineEnds(), sim.player.x, sim.field.echoes, sim.enemies.enemies)) return
  signHintEl.remove()
  signHintEl = null
}

/** Take the sign's line down at once: it belongs to the run, and leaving the level or starting over ends it. */
function dropSignHint(): void {
  signHintEl?.remove()
  signHintEl = null
  signHintIsCaption = false
}

/** Keep a caption under its board on the frame just drawn, and off a menu. Every other level's line stands still. */
function placeSignHint(sim: SimState): void {
  if (signHintEl === null || sim.sign === null || !signHintIsCaption) return
  const kit = artKitFor(currentLevel)
  if (kit?.name !== 'prism-hollow') return
  signHintEl.style.visibility = isPaused() ? 'hidden' : 'visible'
  const at = captionAt(
    captionBoardBox(kit, sim.sign.x, sim.sign.y + TILE),
    { x: renderer.drawnCameraX, y: renderer.drawnCameraY },
    { w: signHintEl.offsetWidth, h: signHintEl.offsetHeight },
    { w: window.innerWidth, h: window.innerHeight },
    VIEW_H,
  )
  signHintEl.style.transform = `translate(${at.x}px,${at.y}px)`
}

/**
 * The hint stone's one line, up while Pip is near the `?` he jumped into and gone once he walks away.
 * It is a visual layer only — the simulation never reads it, so it cannot pause, block or delay a
 * clear, which is what keeps the autopilot and the browser check untouched by it.
 */
function updateHintStone(sim: SimState): void {
  const stone = sim.hintStone
  const near =
    stone !== null &&
    Math.abs(sim.player.x - stone.x) <= 4 * TILE &&
    Math.abs(sim.player.y - stone.y) <= 5 * TILE
  if (!sim.hintSeen || !near) {
    if (hintEl !== null) {
      hintEl.remove()
      hintEl = null
    }
    return
  }
  if (hintEl === null) {
    hintEl = document.createElement('div')
    hintEl.id = 'echo-hint'
    hintEl.style.cssText =
      'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
      'background:rgba(20,30,40,.92);color:#5dbb63;font:13px ui-monospace,monospace;z-index:10;max-width:80vw'
    document.body.append(hintEl)
  }
  hintEl.textContent = levelHintLine()
}

/** The lamp hint's line: after a wasted ghost the lamp holds the ghost again and the way back is open. */
const LAMP_HINT = 'the ghost is back in its lamp — walk back and take it'
/**
 * The lamp hint's line for this frame: the shell's walk-back line, unless the level declares a retry
 * hint from this column on (B-1's far landing, where the walk back is impossible and the pit retries).
 */
function lampHintText(sim: SimState): string {
  const retry = (findLevel(currentLevel) ?? findTestRoom(currentLevel))?.retryHint
  return retry !== undefined && sim.player.x >= retry.fromCol * TILE ? retry.text : LAMP_HINT
}
/** The lamp hint's popup, kept between frames while it applies. */
let lampHintEl: HTMLDivElement | null = null

/**
 * The lamp hint: the same line at the bottom of the screen as the sign's and the hint stone's, up
 * while `sim.lampHint` applies (the room's lamp holds its ghost again, no Echo is out, and Pip has
 * made no progress for `LAMP_HINT_F` frames) and gone the moment he moves on or takes the ghost.
 * Visual only: the simulation never reads it.
 */
function updateLampHint(sim: SimState): void {
  // The line belongs on the play field only: never over the pause menu, the settings, the results, the
  // ending or the controls card.
  if (!lampHintShown(sim.lampHint, screen, controls.visible())) {
    if (lampHintEl !== null) {
      lampHintEl.remove()
      lampHintEl = null
    }
    return
  }
  if (lampHintEl === null) {
    lampHintEl = document.createElement('div')
    lampHintEl.id = 'echo-lamp-hint'
    lampHintEl.style.cssText =
      'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
      'background:rgba(20,30,40,.92);color:#5dbb63;font:13px ui-monospace,monospace;z-index:10;max-width:80vw'
    document.body.append(lampHintEl)
  }
  lampHintEl.textContent = lampHintText(sim)
}

/** A transient line at the bottom of the screen: the share link's fate, or a rejected challenge. */
let toastEl: HTMLDivElement | null = null
let toastTimer = 0
function showToast(message: string, ms = 4000, top: number | null = null): void {
  if (toastEl === null) {
    toastEl = document.createElement('div')
    toastEl.id = 'echo-toast'
    toastEl.style.cssText =
      'position:fixed;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:8px;' +
      'background:rgba(20,30,40,.92);color:#f2f2f2;font:13px ui-monospace,monospace;z-index:12;' +
      'max-width:80vw;overflow-wrap:anywhere'
    document.body.append(toastEl)
  }
  toastEl.textContent = message
  // Default is the bottom line; a caller may place it just below a panel instead.
  if (top === null) {
    toastEl.style.top = ''
    toastEl.style.bottom = '48px'
  } else {
    toastEl.style.bottom = 'auto'
    toastEl.style.top = `${Math.round(top)}px`
  }
  toastEl.style.display = 'block'
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    if (toastEl !== null) toastEl.style.display = 'none'
  }, ms)
}

/**
 * The key refusal sits just below the settings panel's drawn box so it never covers the panel's
 * footer line, in 16:9 and 4:3 alike; with no box drawn it uses the bottom line.
 */
function showKeyRefusal(message: string): void {
  const box = renderer.overlayBox
  const rect = canvas === null ? null : canvas.getBoundingClientRect()
  const top =
    box === null || rect === null || rect.height <= 0 || canvas === null || canvas.height <= 0
      ? null
      : rect.top + ((box.y + box.h) * rect.height) / canvas.height + 4
  showToast(message, 4000, top)
}

// A link whose payload did not parse, or whose inputs do not replay to its claimed time, is refused
// visibly — the level still opens, but without the ghost the link promised.
if (challengeParseError !== null) showToast(challengeRefusalText(challengeParseError), 7000)
if (imperfectSeed !== null && imperfect === null) showToast(imperfectRefusal(currentLevel), 7000)

/**
 * Download the recorded deaths as a file. The module serialises; this is the only place that touches
 * a Blob and an object URL, which keeps `src/game/death-record.ts` DOM-free and unit-testable.
 *
 * Nothing is sent anywhere: the URL is a `blob:` handle to an in-memory string, revoked as soon as
 * the click is dispatched.
 */
function exportDeaths(): void {
  if (deathRecorder === null) return
  const blob = new Blob([deathRecorder.serialise()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `echo-sky-run-deaths-${currentLevel}.json`
  link.click()
  URL.revokeObjectURL(url)
  showToast(`DEATHS EXPORTED: ${deathRecorder.events.length}`, 4000)
}

/** Where the session log's marks and events are stamped, from the live sim. */
function logPlace(): { frame: number; x: number; y: number } {
  return { frame: sim.frames, x: sim.player.x, y: sim.player.y }
}

/**
 * The session log's revision at the last SAVE LOG (or -1 before any save): any change recorded after
 * it — a frame, an event, a note, a mark — makes the log unsaved again and brings the leave question back.
 */
let savedRevision = -1

/**
 * Save the whole-session log as one file. The module serialises; this is the only place that touches
 * a Blob and an object URL, which keeps `src/game/session-log.ts` DOM-free and unit-testable.
 * Nothing is sent anywhere: the URL is a `blob:` handle to an in-memory string, revoked as soon as
 * the click is dispatched, and the game goes on afterwards.
 */
function exportSessionLog(): void {
  if (sessionLog === null) return
  const blob = new Blob([sessionLog.serialise(sim)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `echo-sky-run-session-${COMMIT_SHA.slice(0, 7)}-${sessionLog.frames}.json`
  link.click()
  URL.revokeObjectURL(url)
  savedRevision = sessionLog.revision
  showToast(`LOG SAVED: ${sessionLog.frames} FRAMES`, 4000)
}

/** The level section a note was written in: how many of the level's section bounds the spot is past. */
function sectionIndexAt(x: number): number {
  let index = 0
  for (const bound of sectionBounds) if (x >= bound) index += 1
  return index
}

/**
 * The moment the FEEDBACK box was opened (level, section, frame, position): the note keeps this
 * moment whatever happens while the box is open, so a remark can never attach to a later spot.
 */
let feedbackMoment: { frame: number; x: number; y: number; section: number; run: number } | null = null

/** Open the FEEDBACK note box over the paused screen; only while a session log is recording. */
function openFeedback(): void {
  if (sessionLog === null || feedback === null) return
  // The run the box was opened in: the note belongs to it, whatever happens while the box is open.
  feedbackMoment = { ...logPlace(), section: sectionIndexAt(sim.player.x), run: sessionLog.run }
  feedback.open()
}

/** Keep the typed note: it goes into the log at the moment the box was opened. */
function keepFeedback(): void {
  if (sessionLog === null || feedback === null) {
    feedback?.close()
    return
  }
  const text = feedback.text()
  // An empty note is not kept and the box stays open, so a stray Enter never closes it.
  if (text === '') return
  feedback.close()
  const moment = feedbackMoment ?? { ...logPlace(), section: sectionIndexAt(sim.player.x), run: sessionLog.run }
  feedbackMoment = null
  sessionLog.event({
    kind: 'note',
    frame: moment.frame,
    x: moment.x,
    y: moment.y,
    text,
    section: moment.section,
    run: moment.run,
  })
  showToast('NOTED', 2500)
}

/** Record that the help card opened (H or the CONTROLS row), with the current frame and position. */
function logHelp(): void {
  sessionLog?.event({ kind: 'help', ...logPlace() })
}

/**
 * A `?level=1-1&x=&y=` URL starts Pip where it says, which is what the debug overlay's P copies.
 * A property of the linked run and its retries: a new tile or CONTINUE start clears it.
 */
let spawnPoint = readSpawn(location.search)

/** `?freeze=1` starts paused, so a screenshot from a spawn URL is a still frame, not a moving one. */
let frozenAtLoad = readFreeze(location.search)

/** `?echo=x,y` starts the level with an Echo standing there — the screenshot tool's Echo poses. */
let echoSpot = readEchoSpot(location.search)

/** `?phase=2` jumps a boss fight to that phase; it belongs to the linked run and its retries. */
let linkedPhase: string | null = params.get('phase')

/**
 * `?fixture=world1-new`: a test-only debug scene that draws one of every new world-1 sprite at a fixed
 * spot, so the screenshot review and readability check can measure art the shipped levels do not place
 * yet. Debug-only and additive — no level layout, and `src/boot.ts` is untouched.
 */
const fixtureKind = params.get('fixture')
let fixtureMode = fixtureKind === 'world1-new' || fixtureKind === 'world2'

/** The fixture scene's sprites: the eight entities, the Echo switch and door, and the map art. */
function world1FixtureSprites(): readonly FixtureSprite[] {
  return [
    // Ground row, feet on the floor at y = 178.
    { name: 'spike-beetle-walk', x: 120, y: 160, w: 18, h: 18 },
    { name: 'chaser-bot-walk', x: 150, y: 160, w: 18, h: 18 },
    { name: 'echo-switch', x: 180, y: 162, w: 16, h: 16 },
    { name: 'map-path', x: 205, y: 162, w: 16, h: 16 },
    { name: 'map-node', x: 230, y: 162, w: 16, h: 16 },
    { name: 'relic-coin-2', x: 255, y: 162, w: 16, h: 16 },
    // Upper row, clear of the ground row.
    { name: 'gust-wing-fly', x: 120, y: 106, w: 18, h: 18 },
    { name: 'nimbus-fly', x: 150, y: 106, w: 18, h: 18 },
    { name: 'echo-door', x: 190, y: 104, w: 16, h: 48 },
    { name: 'piston-head', x: 225, y: 120, w: 36, h: 32 },
    { name: 'windmill-spin', x: 262, y: 4, w: 144, h: 144 },
  ]
}

/**
 * World 2's fixture: the Drift Relay's marker post at a fixed spot, so the screenshot review and
 * readability check can measure art the shipped build does not place yet — the same seam
 * `world1-new` uses, and the reason it exists.
 */
function world2FixtureSprites(): readonly FixtureSprite[] {
  return [
    // Inside the camera's view at the fixture spawn (Pip at x = 300): a sprite left of the view is
    // clamped to zero width by the readability check and silently not measured.
    { name: 'setpiece-drift-post', x: 236, y: 152, w: 16, h: 24 },
  ]
}

const fixtureSprites: readonly FixtureSprite[] = fixtureMode
  ? fixtureKind === 'world2'
    ? world2FixtureSprites()
    : world1FixtureSprites()
  : []

/** The harbour's buoys and shallows for this run, or null on a level that is not in the harbour. */
function newHarbourWatch(): HarbourWatch | null {
  const kit = artKitFor(currentLevel)
  return kit?.name === 'brasswater-harbour' ? new HarbourWatch(kit, sim) : null
}

/** The music a level or test room plays. */
function trackOfLevel(id: string): MusicTrack {
  return musicTrackFor(id, findLevel(id)?.music ?? findTestRoom(id)?.music)
}

/** An entrance has begun to play since the player came into this level; a restart leaves it, a choice on the map clears it. */
let entranceSeen = false

/** Every run is built here, whatever route starts it, so this is where its level's music is asked for. */
function newSim(): SimState {
  audio.requestTrack(trackOfLevel(currentLevel))
  // The last round's track is rendered ahead, so that the change falls on the burst and not into silence.
  audio.requestTrack(roundTrack(trackOfLevel(currentLevel), 2))
  const next = createSim(map, settings.assists, simRulesFor(currentLevel))
  const kit = artKitFor(currentLevel)
  sounds.way = kit?.name === 'windmill-meadows' ? kit.guardedWay : undefined
  sounds.room = roomSoundsOf(kit)
  // The link's start values (spawn, Echo, phase, freeze, fixture), applied through the shared
  // initializer the rebuild command calls too, so a log recorded from a debug link rebuilds exactly.
  applyRunStart(next, map, currentRunStart())
  // The Stormwright's entrance is for whoever comes into his hall, not for each new try there.
  if (entranceSeen && next.boss?.status().ox !== undefined) next.boss.entranceStep?.(true)
  next.boss?.setReducedMotion?.(settings.reducedMotion)
  return next
}

/** The resolved start values of a debug link for this page, or undefined on a plain play. */
function currentRunStart(): RunStart | undefined {
  // The boss phase belongs to the linked run and its retries (`linkedPhase`, cleared on a new start),
  // like the spawn, the Echo pose, freeze and the fixture: the linked run's start ends with it.
  const phase = linkedPhase === null ? undefined : Number.parseInt(linkedPhase, 10)
  const start: RunStart = {
    ...(spawnPoint === null ? {} : { x: spawnPoint.x, y: spawnPoint.y }),
    ...(echoSpot === null ? {} : { echoX: echoSpot.x, echoY: echoSpot.y }),
    ...(phase === undefined || !Number.isFinite(phase) ? {} : { phase }),
    ...(frozenAtLoad ? { frozen: true } : {}),
    ...(fixtureMode ? { fixture: true } : {}),
  }
  return hasRunStart(start) ? start : undefined
}

/** Pip's pose, advanced once per fixed step. */
const animator = new PipAnimator()
/** Squash, dust, hit-stop, shake and the rest — advanced once per fixed step. */
const juice = new Juice()
juice.reducedMotion = settings.reducedMotion
/** The Stormwright's killing blow, latched for one frame's draw: the hold can clear its record before the frame draws. */
const oxFlash = newOxDeathFlash()
/** True when the last fixed step moved nothing (hit-stop, a finished run): cargo then rests where it is. */
let worldHeld = false
/** The rope to the ghost, the trip back and the hint. */
const warpFx = new WarpFx()
/** Fixed steps the loop held for juice (hit-stop, death pop). The browser check reads it. */
let heldSteps = 0

/** What a step did, rebuilt every step for the juice. The stomp list is reused. */
const stompFacts: StompFact[] = []
/** FISTS: the short clear ending has begun, and it has finished. Reset with the run. */
let fistsEndingStarted = false
let fistsEndingDone = false
/** FISTS: a key was pressed while he falls; the next step shortens the fall. */
let fistsFallSkipped = false
/** What Pip does while the Baron falls: he steps aside, looks on and cheers. */
const fistsPip = createFistsWinner()

/** The ferry's ending has Pip in its hands: the last burst throws him to the stern, and there he cheers. */
function carryThroughEnding(boss: BossHook): void {
  const at = boss.endingPip?.() ?? null
  if (at === null) return
  const pip = sim.player
  prevX = pip.x
  prevY = pip.y
  pip.x = at.x
  pip.y = at.feet - pip.h
  pip.vx = 0
  pip.vy = pip.y - prevY
  pip.grounded = pip.vy === 0
  animator.update({ vx: 0, vy: pip.vy, grounded: pip.grounded, inputDir: 1, climbing: false, cheering: at.cheers })
}

/** Whether Pip rested on a piston head on the previous fixed step: the spent-Echo sign shows when he lands. */
let onLiftBefore = false

/**
 * One fixed step of the game plus everything drawn off it: the pose, then the juice. The frame loop
 * and the browser check's seam both come through here, so a seam-driven run shows the same effects.
 */
function advance(input: SimInput): void {
  // One session-log input per advance call while the run is live: entrance frames included, so the
  // rebuild replays the boss entrance with the same keys. A finished run is not recorded.
  if (!sim.goalReached) sessionLog?.input(input)
  if (anyAssist(sim.assists)) runUsedAssists = true
  // FISTS: while the entrance plays the fight is held. Any key skips it; after that the fight starts.
  if (sim.boss !== null) {
    const entrance = sim.boss.status()
    if (entrance.entrance === true) {
      entranceSeen = true
      const skip = input.left || input.right || input.jump || input.jumpPressed || input.sprint || input.echoPressed
      const keeper = entrance.endingKind === 'keeper'
      const fists = !keeper && entrance.bossX !== undefined
      if (fists && (entrance.entranceFrame ?? 0) === 0) audio.play('fists-entrance')
      sim.boss.entranceStep?.(skip)
      const after = sim.boss.status()
      if (after.entrance === true && after.cue) audio.play(after.cue)
      if (keeper && !skip && after.entrance === true) {
        const cue = keeperEntranceCue(after.entranceFrame ?? 0)
        if (cue !== null) audio.play(cue)
      }
      if (fists && !skip && after.entrance === true && after.entranceFrame === FISTS_ENTRANCE_LAND_F) {
        juice.fistsLand(FISTS_FIST_LEFT_X + FISTS_FIST_W / 2, FISTS_FIST_RIGHT_X + FISTS_FIST_W / 2, FISTS_FLOOR_Y)
      }
      worldHeld = true
      return
    }
  }
  // FISTS: the short clear ending after the winning hit, before the results screen.
  if (sim.goalReached && fistsEndingStarted && sim.boss !== null && sim.boss.stepEnding !== undefined) {
    const skipping = fistsFallSkipped
    if (!sim.boss.stepEnding(fistsFallSkipped)) fistsEndingDone = true
    fistsFallSkipped = false
    // The sim is held from here on, so the rope is over; a trip back that landed the winning hit is still seen to its end.
    warpFx.rope.on = false
    warpFx.ageTrip()
    if (warpFx.arrived()) juice.warpArrival(warpFx.trip.toX, warpFx.trip.toY)
    const fall = sim.boss.status()
    const fallFrame = fall.endingFrame ?? -1
    const pip = sim.player
    prevX = pip.x
    prevY = pip.y
    if (fall.endingKind === 'keeper') {
      // The Keeper's end in plain shapes: Pip comes down from the winning jump and stands; the boss
      // draws the whole scene and its few sounds are the game's existing ones.
      const cue = keeperEndingCue(fallFrame)
      if (cue !== null) audio.play(cue)
      // The player keeps control of Pip through the end scene; an idle player's Pip steps clear of the mole.
      stepPlayer(pip, keeperEndingInput(fallFrame, input), map)
      animator.update({ vx: pip.vx, vy: pip.vy, grounded: pip.grounded, inputDir: 0, climbing: false, cheering: false })
      juice.tick()
      return
    }
    if (fall.bossX === undefined) {
      carryThroughEnding(sim.boss)
      // The ox's ending: a key that skips it silences his still-sounding effects (the yawn) and drops
      // queued ones before the cue of the frame it lands on (the snore); otherwise the cue just plays.
      if (skipping && fall.ox !== undefined) skipOxEnding(audio, fall.cue)
      else if (fall.cue) audio.play(fall.cue)
      // Only the ferry runs aground: the Stormwright's ending has no ship to shake the picture.
      if (fallFrame === FERRY_AGROUND_F && fall.viewRight !== undefined) juice.fistsLand(fall.viewRight - 120, fall.viewRight - 30, FERRY_DECK_Y + 24)
      juice.tick()
      return
    }
    const bossX = fall.bossX
    const cue = fistsFallCue(fallFrame)
    if (cue !== null) audio.play(cue)
    if (cue === 'fists-win') juice.fistsBurst(bossX, FISTS_FLOOR_Y)
    // The run is over, but Pip still comes down from the winning jump, and he has something to cheer about.
    fistsWinner(fallFrame, bossX, pip.x + PLAYER_W / 2, pip.vx, pip.grounded, settings.reducedMotion, fistsPip)
    stepPlayer(pip, fistsPip.input, map)
    animator.update({ vx: pip.vx, vy: pip.vy, grounded: pip.grounded, inputDir: fistsPip.look, climbing: false, cheering: fistsPip.cheers })
    juice.tick()
    return
  }
  // Record the input this step consumes, so a finished run can be replayed and shared. A step after
  // the flag does nothing, so it is not recorded.
  if (!sim.goalReached) runInputs.push(input)
  const before = sim.player
  const roomBefore = sim.echoRoom
  lampsBefore.length = sim.lampGhosts.length
  for (let i = 0; i < sim.lampGhosts.length; i++) lampsBefore[i] = sim.lampGhosts[i]!
  const echoBefore = sim.field.echoes[0]
  const echoBeforeX = echoBefore?.x ?? 0
  const echoBeforeY = echoBefore?.y ?? 0
  // The newest ghost before the step: the one a Royal Chaser chases, and so the one the miss mark
  // points at when Pip is caught or the ghost fades.
  const ghostBefore = sim.field.echoes[sim.field.echoes.length - 1]
  const ghostBeforeX = ghostBefore?.x ?? 0
  const ghostBeforeY = ghostBefore?.y ?? 0
  const wasGrounded = before.grounded
  const wasClimbing = before.climb
  const prevVy = before.vy
  const deathBox = { x: before.x, y: before.y, w: PLAYER_W, h: before.h }
  const deathsBefore = sim.deaths
  // The Echoes alive before the step: the warp block runs before the Echoes age, so this is the
  // count at the moment a refused warp is decided — not after a death or expiry cleared the field.
  const echoesBeforeStep = sim.field.echoes.length
  const roomRestartsBefore = sim.roomRestarts
  const powerBefore = sim.power
  const goalBefore = sim.goalReached
  const switchBefore = sim.secretSwitchTouched
  const nimbusBefore = sim.nimbus.mounted
  const relicsBefore = sim.relicCoins.collected
  const warpFiredBefore = sim.warpFired
  const blocksBefore = sim.usedBlocks.size
  const framesBefore = sim.frames
  // A bob passing through an airborne Pip: the dull pass sound on the pass's first frame.
  const pendulumPassBefore = sim.pendulumPassF
  // The Baron's hit count is the only read that tells a landed hit from a refused one; the status
  // before the step also carries what the FISTS juice compares against.
  const bossBefore = sim.boss === null ? null : sim.boss.status()
  const bossHitsBefore = bossBefore === null ? 0 : bossBefore.hitsLanded

  prevX = before.x
  prevY = before.y
  worldHeld = sim.goalReached
  // Captured before the step: `before` is the live player object, which stepSim mutates in place.
  const fromX = sim.player.x
  const checkpointBefore = sim.checkpoint
  const checkpointIndexBefore = sim.nextCheckpointIndex
  // A roped warp (5-3's chain) swallows the Echo key: the session log names a press as refused only
  // when the rope is not carrying it.
  const roped = warpFx.rope.on
  sounds.before(sim, input)
  stepSim(sim, input)
  if (sim.cameraStop) cameraStopPending = true
  sessionLog?.frame(sim)
  let taken = false
  let tookFromHome = false
  let cameHome = -1
  if (roomBefore === sim.echoRoom) {
    for (let i = 0; i < sim.lampGhosts.length; i++) {
      // A lamp taken back from a dark one (out -> carried) plays the same take sound as home -> carried.
      if (lampsBefore[i] !== 'carried' && sim.lampGhosts[i] === 'carried') {
        taken = true
        if (lampsBefore[i] === 'home') tookFromHome = true
      }
      if (cameHome < 0 && ghostCameHome(lampsBefore[i]!, sim.lampGhosts[i]!, roomBefore, sim.echoRoom)) cameHome = i
    }
  }
  if (taken) audio.play('lamp-take')
  // The ghost just taken out of a lamp, on its way to Pip (from home only; a dark lamp taken back has none).
  if (tookFromHome) lampTake = { room: lampNearest(sim.player.x), frames: 0 }
  else if (lampTake !== null && (++lampTake.frames >= TAKE_F || !sim.lampGhosts.includes('carried'))) lampTake = null
  if (cameHome >= 0) {
    audio.play('lamp-home')
    const lamp = roomLamps(sim.rules.echoRooms, sim.echoRoom)[cameHome]
    if (lamp !== undefined) {
      const box = lampBox(lamp)
      lampFly = { fromX: echoBeforeX + PLAYER_W / 2, fromY: echoBeforeY + 8, toX: box.x + TILE / 2, toY: box.y + box.h - 24, frames: 0 }
    }
  } else if (lampFly !== null) {
    lampFly.frames += 1
    if (lampFly.frames >= 24) lampFly = null
  }
  for (const sound of sounds.after(sim, input)) audio.play(sound)
  // Nothing took hold when the bob pushed the airborne Pip sideways: a short dull breath, played once on the pass.
  if (pendulumPassBefore === 0 && sim.pendulumPassF > 0) audio.play('bob-pass')
  if (sim.frames !== framesBefore) {
    harbour?.step(sim)
    if (harbour !== null && harbour.rang !== null) audio.play('buoy', harbour.rang)
    if (harbour?.signalled === true) audio.play('buoy', SIGNAL_NOTE)
    if (harbour?.whistled === true) audio.play('ship-whistle')
    if (harbour?.splashed === true) audio.play('splash')
    // The curtain of spray: the water lets go as the container lifts, and splashes as Pip passes through it.
    if (harbour?.poured === true) audio.play('splash', -4)
    if (harbour?.sprayed === true) audio.play('splash')
    // A gull that dived past the ghost goes into the sea: deeper than Pip's own splash.
    if (harbour?.plunged === true) audio.play('splash', -5)
  }
  // A landed Baron hit: its clang, and the juice the facts below carry. FISTS raises its own bright
  // hit cue through the sound watcher, so the Baron's is skipped for a boss that owns its hit sound.
  const bossAfter = sim.boss === null ? null : sim.boss.status()
  const baronHit = sim.boss !== null && baronHitThisStep(bossHitsBefore, bossAfter === null ? 0 : bossAfter.hitsLanded)
  if (baronHit && bossAfter?.ownHitSound !== true) audio.play('baron-hit')
  if (bossAfter !== null && bossBefore !== null) fistsJuice(juice, bossBefore, bossAfter)

  // Record the section splits this step crossed. Both the frame loop and the browser check's seam
  // come through here, so a seam-driven run splits the same way a played one does.
  recordSplits(sectionSplits, sectionBounds, fromX, sim.player.x, sim.frames / 60, claimedThisStep({ checkpoint: checkpointBefore, nextCheckpointIndex: checkpointIndexBefore }, sim), sectionClaimBounds)

  const p = sim.player
  const inputDir: -1 | 0 | 1 = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0
  animator.update({ vx: p.vx, vy: p.vy, grounded: p.grounded, inputDir, climbing: p.climb, finished: sim.goalReached })
  if (sim.frames !== framesBefore) warpFx.step(sim, input, prevX, prevY, animator.pose, animator.facing)
  // A finished run does not step; there is nothing for the juice to read (the step's tick still runs).
  if (sim.frames === framesBefore) {
    juice.tick()
    return
  }

  stompFacts.length = 0
  for (const e of sim.stomped) stompFacts.push({ kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h })
  // The life the step gave it, the level's own where it has one (1-S) or the lamp's own where the
  // room gives one (B-1 step 5's first lamp, 330 f), less the step it has aged. Read from the Echo's
  // own `maxLife`, so one number for the whole level is not assumed.
  const placed = sim.field.echoes.find((e) => e.maxLife !== undefined && e.life === e.maxLife - 1) ?? null
  let blockHit: { col: number; row: number } | null = null
  if (sim.usedBlocks.size > blocksBefore) {
    let last = ''
    for (const key of sim.usedBlocks) last = key
    const [col, row] = last.split(',').map(Number)
    blockHit = { col, row }
  }
  const died = sim.deaths > deathsBefore
  // The miss mark: after the Chaser catches Pip (or the room restarts), remember where the ghost was
  // — the ghost that was out at that moment, or where the last one faded in this room — for a few
  // seconds so the player sees where the ghost was when it was needed. A new room clears it; a new
  // ghost placed leaves the mark to fade.
  stepEchoMiss(echoMissState, {
    roomChanged: sim.echoRoom !== roomBefore,
    diedOrRestarted: died || sim.roomRestarts > roomRestartsBefore,
    // Only a room that declares the miss mark shows it (5-4 step 2): other rooms keep their look.
    missMark: sim.rules.echoRooms?.[sim.echoRoom]?.missMark === true,
    ghostBefore: ghostBefore !== undefined ? { x: ghostBeforeX, y: ghostBeforeY } : undefined,
    ghostOutAfter: sim.field.echoes.length > 0,
  })
  // The Royal Chaser's eye flash is aged by the game step, never by the draw: frozen in pause, started on
  // the step his prey turns to a ghost, ended the step it leaves, forgotten on a death, restart or room change.
  stepChaserFlash(chaserFlashes, sim.enemies.enemies, died || sim.roomRestarts > roomRestartsBefore || sim.echoRoom !== roomBefore || sim.goalReached)
  // A respawn starts from Pip's own framing: the shift over to a boss does not carry across a death.
  if (died) {
    renderer.resetCameraShift()
    cameraStopPending = false
  }
  // A warp or a room restart cuts any glide at once: the view lands on today's place, never gliding
  // across the jump (the warp's own animation still plays).
  if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
    renderer.resetCameraLag()
    cameraStopPending = false
  }
  // A limited room that ran out of Echoes restarts at once; say so, so the restart reads as a rule
  // rather than a glitch.
  if (sim.roomRestarts > roomRestartsBefore) {
    renderer.resetCameraLag()
    cameraStopPending = false
    showToast('NOT ENOUGH ECHOES - ROOM RESTARTED', 2500)
    sessionLog?.event({ kind: 'room-restart', frame: sim.frames, x: deathBox.x, y: deathBox.y })
  }
  // The recorder reads the box captured *before* the step: `respawnPlayer` moves Pip to the
  // checkpoint in place, so `sim.player` after the step is the respawn point, not the death site.
  if (died && deathRecorder !== null) {
    deathRecorder.record({
      level: currentLevel,
      x: deathBox.x,
      y: deathBox.y,
      cause: sim.lastDeath ?? 'hazard',
      frame: sim.frames,
    })
  }
  // The session log's readable events, each with the frame and the spot the player saw (the box
  // captured before the step, so a death names the death site rather than the respawn point).
  if (sessionLog !== null) {
    const frame = sim.frames
    // The simulation's own outcome decides, not the shell's pre-step guess: a press that placed an
    // Echo on the step a death cleared the field still placed it (`sim.placingHold` is set by the
    // placement), and an exhausted World 5 supply is the sim's `echoLimitRefused`/`echoLimitBlocked`
    // rather than the shell's generic ground/charge read.
    // The sim's own placement flag: it survives a released key and a respawn on the same step, where
    // `placingHold` is cleared.
    const placedByStep = input.echoPressed && !roped && sim.echoPlacedThisStep
    const warpRefusalReason = echoesBeforeStep === 0 ? 'warp-no-echo' : 'warp-no-room'
    if (placed !== null) sessionLog.event({ kind: 'echo', frame, x: placed.x, y: placed.y })
    else if (placedByStep) sessionLog.event({ kind: 'echo', frame, x: deathBox.x, y: deathBox.y })
    else if (input.echoPressed && !roped) {
      // The simulation's own reason for the press: shown now, or held back while a warp hold is on
      // offer (the reason the release will show).
      const reason =
        sim.echoLimitRefused || sim.echoLimitBlocked
          ? 'no-echoes'
          : sim.warpRefused
            ? warpRefusalReason
            : (sim.echoRefusal?.reason ?? sim.pendingRefusal?.reason ?? 'refused')
      sessionLog.event({ kind: 'refused', reason, frame, x: deathBox.x, y: deathBox.y })
    } else if (sim.warpRefused) {
      // A long press refused at the warp threshold: the press edge was frames ago.
      sessionLog.event({ kind: 'refused', reason: warpRefusalReason, frame, x: deathBox.x, y: deathBox.y })
    }
    if (died) sessionLog.event({ kind: 'death', cause: sim.lastDeath ?? 'hazard', frame, x: deathBox.x, y: deathBox.y })
    if (!died && powerBefore === 'super' && sim.power === 'small') sessionLog.event({ kind: 'hit', frame, x: deathBox.x, y: deathBox.y })
    if (powerBefore !== 'super' && sim.power === 'super') sessionLog.event({ kind: 'grow', frame, x: deathBox.x, y: deathBox.y })
    for (let i = relicsBefore; i < sim.relicCoins.collected; i++) {
      sessionLog.event({ kind: 'coin', frame, x: deathBox.x, y: deathBox.y })
    }
    if (!goalBefore && sim.goalReached) sessionLog.event({ kind: 'flag', frame, x: deathBox.x, y: deathBox.y })
    if (!switchBefore && sim.secretSwitchTouched) sessionLog.event({ kind: 'switch', frame, x: deathBox.x, y: deathBox.y })
    if (sim.warpFired && !warpFiredBefore && !sim.warpRefused) {
      sessionLog.mark('warp', { frame, x: deathBox.x, y: deathBox.y })
    }
  }
  const cues = cueFacts(sim, { relicsBefore, died, onLiftBefore })
  // A room that declares no warp (5-4 step 5) but follows the rooms that warp: holding the Echo key past
  // the warp hold says NO WARP HERE in the refusal bubble, once for that press, through the same text path
  // a refused warp uses; a tap's refusal (NO ECHOES) waits for the release, as in the rooms with a warp.
  // The sim is untouched: the shell holds back its press-step refusal and speaks on its behalf.
  const roomOff = sim.rules.echoRooms?.[sim.echoRoom]?.warpOffCue === true && !simRoomWarp(sim)
  const noWarp = stepNoWarpCue(noWarpCueState, {
    roomOff,
    echoPressed: input.echoPressed && !roped,
    echoHeldF: input.echoHeldF ?? 0,
    placed: sim.placingHold,
    simLimitRefused: sim.echoLimitRefused,
    reset: died || sim.roomRestarts > roomRestartsBefore || sim.echoRoom !== roomBefore || sim.goalReached,
  })
  noWarpCueState = noWarp.state
  // The secret switch's first touch of the run: its golden flash plays, and the SECRET LEVEL FOUND
  // message only when this touch really opens the secret level — the save has no secret level open
  // yet, and this is no practice start (a practice start records nothing as before). Nimbus's glide
  // hint shows when Pip gets on, naming the jump control of the device in use.
  const secretNimbus = stepSecretNimbus(
    { switchTouched: switchBefore, nimbusMounted: nimbusBefore },
    { switchTouched: sim.secretSwitchTouched, nimbusMounted: sim.nimbus.mounted, secretKnown: secretLevelOpen(save) || practiceStartRun() },
  )
  const { secretTouched, secretFound, nimbusMounted } = secretNimbus
  const facts: StepFacts = {
    inputDir,
    grounded: p.grounded,
    wasGrounded: died ? true : wasGrounded,
    prevVy,
    vx: p.vx,
    vy: p.vy,
    player: { x: p.x, y: p.y, w: PLAYER_W, h: p.h },
    stomps: stompFacts,
    died,
    deathBox,
    deathSuper: powerBefore === 'super',
    deathSupported: wasGrounded,
    bigHit: !died && powerBefore === 'super' && sim.power === 'small',
    baronHit,
    echoPlaced: placed,
    // The placement's own decision: null when nothing was refused, otherwise the reason and (for a
    // wall) the box where the Echo would have stood and the parts in the way. The bubble shows this
    // and never works the reason out a second time.
    echoRefused: sim.echoRefusal !== null,
    echoRefusal: sim.echoRefusal?.reason ?? null,
    echoKey: controlName(controls.isPad(), settings.bindings, 'echo'),
    echoWall:
      sim.echoRefusal !== null && sim.echoRefusal.reason === 'wall' && sim.echoRefusal.box !== undefined
        ? { box: sim.echoRefusal.box, parts: sim.echoRefusal.parts ?? [] }
        : null,
    flagGrew: sim.flagGrew,
    secretTouched,
    secretFound,
    nimbusMounted,
    nimbusRiding: sim.nimbus.mounted,
    // The coin cue and the spent-Echo lift sign, from the shared pure facts (cue-facts.ts): a coin
    // taken this step; the sign on landing on a lift with a spent Echo or on the game's own charge
    // refusal there, and its state while he rests on that lift.
    relicTaken: cues.relicTaken,
    liftSpent: cues.liftSpent,
    onSpentLift: cues.onSpentLift,
    echoPressed: input.echoPressed,
    // A press queued while the death pop held the world: its edge is the one this step consumes.
    echoQueuedDuringHold: echoQueuedInHold && input.echoPressed === true,
    onNet: wasClimbing,
    echoLimitRefused: noWarp.limitRefused,
    roomRestarted: sim.roomRestarts > roomRestartsBefore,
    lampBurns: sim.lampGhosts.includes('home'),
    // A bob touching an airborne Pip in 5-3 3b's chambers: pushed sideways, never lifted — the short
    // line, named per chamber: STAND ON YOUR GHOST where the Echo is at hand, STAND ON THE GROUND where
    // none can be had (the right chamber, room 3's won place).
    airTouch:
      pendulumPassBefore === 0 && sim.pendulumPassF > 0
        ? airTouchLineAt(sim.rules.echoRooms, sim.echoRoom, sim.player.x, sim.player.y, sim.player.h)
        : undefined,
    plateRefused: sim.plateRefused,
    ghostHint: bossAfter?.ghostHint === true,
    // World 3's refused warp carries its own words: an Echo that is gone wants "jump then C", an
    // Echo whose spot something moved into wants "no room". Both raise the same bubble.
    warpRefusedText: sim.warpRefused
      ? sim.field.echoes.length === 0
        ? echoRefusedText(controlName(controls.isPad(), settings.bindings, 'echo'))
        : WARP_REFUSED_TEXT
      : noWarp.warpOffCue
        ? NO_WARP_TEXT
        : null,
    blockHit,
    pose: animator.pose,
    poseFrame: animator.frame,
    facing: animator.facing,
    superForm: sim.power === 'super',
    wading: harbour?.wading === true,
    afloat: isTempest(artKitFor(currentLevel)) ? surfaceAt(sim.map, { x: p.x, y: p.y, w: PLAYER_W, h: p.h }) : null,
  }
  onLiftBefore = cues.onLift
  oxStepJuice(juice, bossBefore, bossAfter, facts, oxFlash)
  for (const well of sim.wells) if (well.sinceF === 0 && well.spec.light !== undefined) juice.rumble()
  if (warpFx.arrived()) juice.warpArrival(warpFx.trip.toX, warpFx.trip.toY)
  // FISTS: the winning hit starts the short clear ending; the results screen waits for it.
  if (sim.goalReached && !fistsEndingStarted && sim.boss !== null && sim.boss.beginEnding !== undefined) {
    fistsEndingStarted = true
    sim.boss.beginEnding()
    // The sim is frozen while the ending plays, so an Echo still alive keeps the last `prevX`/`prevY`
    // it had: stamp them to its own place so it does not shiver between two spots.
    for (const echo of sim.field.echoes) {
      echo.prevX = echo.x
      echo.prevY = echo.y
    }
  }
}

/** A finished run's results, captured at the flag so the results screen can draw it. */
interface RunSummary {
  readonly frames: number
  /** The medal label, null when the run missed bronze, undefined when the level has no medal table or the start was practice. */
  readonly medal: string | null | undefined
  /** True when the run did not start from the level's own start: the results show the practice line, not a medal. */
  readonly practiceStart: boolean
  readonly sections: readonly SectionLine[]
}

const stepper = new FixedStepper()
stepper.setSpeed(settings.speed)

/**
 * The tile view's live preview: one autopilot run of the focused level, behind the menu. It has its
 * own stepper because it must keep running while the game's own loop is halted on the menu screen.
 * Reconciled every frame, so a focus move cancels the run before it and a menu exit cancels the last
 * — the runner holds at most one run, which is what makes that guarantee structural.
 */
const previewRunner = createPreviewRunner(
  autopilotPlanFor,
  simRulesFor,
  (levelId) => levelRouteFor(levelId)?.driver(),
  previewBossFightFor,
)
const previewStepper = new FixedStepper()
/** The level of the last logged run, so the next run's mark reads `start`, `restart` or `level`. */
let loggedLevel: string | null = null
let sim: SimState = newSim()
beginLoggedRun()
let harbour: HarbourWatch | null = newHarbourWatch()
let prevX = sim.player.x
let prevY = sim.player.y
/** True when a fixed step since the last draw lost Pip's speed at once (`sim.cameraStop`). */
let cameraStopPending = false
/** Display only: the small blue light flying from a faded Echo back to its lamp. */
/** Each lamp's ghost state before the step, refilled in place, to see which one was taken or came home. */
const lampsBefore: ('home' | 'carried' | 'out')[] = []
let lampFly: { fromX: number; fromY: number; toX: number; toY: number; frames: number } | null = null
/** Display only: the ghost Pip has just taken out of a room's lamp, on his way to him. */
let lampTake: { room: number; frames: number } | null = null
/**
 * Display only: where the ghost was when the Chaser caught Pip in the room that restarted (or where
 * the last ghost faded in that room), shown for a few seconds so the player sees where the ghost was
 * when it was needed (5-4 step 2). Its state machine lives in `src/game/echo-miss.ts`.
 */
const echoMissState: EchoMissState = { echoMiss: null, ghostFade: null }
/**
 * Display only: the press followed in a room with `warpOffCue` (5-4 step 5): the tap's refusal waits for the
 * release and a held key raises NO WARP HERE once (`src/render/cue-facts.ts`). Reset with the run.
 */
let noWarpCueState: NoWarpCueState = NO_WARP_CUE_IDLE
/**
 * Display only: each Royal Chaser's one-shot eye flash, aged by the game step (`src/render/chaser-flash.ts`).
 * Reset with the run.
 */
const chaserFlashes: ChaserFlashMap = new Map()
/** The room whose lamp stands nearest to `x`: the one Pip has just touched. */
function lampNearest(x: number): number {
  let nearest = 0
  let best = Number.POSITIVE_INFINITY
  sim.rules.echoRooms?.forEach(({ lamp }, room) => {
    if (lamp === undefined) return
    const away = Math.abs(lampBox(lamp).x - x)
    if (away < best) [nearest, best] = [room, away]
  })
  return nearest
}
/** The boundaries this level's run is split at, and the cumulative time it reached each one. */
let sectionBounds: readonly number[] = sectionBoundsFor(currentLevel)
let sectionClaimBounds: readonly number[] = sectionClaimBoundsFor(currentLevel)
let sectionSplits: (number | null)[] = sectionBounds.map(() => null)
/** The finished run's results, or null until a run reaches the flag. Reset with the run. */
let runSummary: RunSummary | null = null
/** Every fixed step's input this run has taken, so a finished run can be shared as a challenge link. */
let runInputs: SimInput[] = []
/** The inputs of the finished run, frozen at the flag. Null until a run reaches it. */
let finishedInputs: readonly SimInput[] | null = null
/** The last challenge URL the share button produced, for the browser check. */
let lastChallengeUrl: string | null = null
/**
 * `?freeze=1`: hold the simulation on the frame the page loaded. It is not a player pause — a
 * screenshot needs a still frame with no menu drawn over the game.
 */
let frozen = frozenAtLoad
/**
 * A new tile or CONTINUE start is a normal run of the selected level: the linked page's spawn,
 * freeze, Echo pose, ghosts, challenge RIVAL, autoplay, loop and boss phase belong to the linked
 * run and its retries (RETRY, restart, R), never to the next start.
 */
function clearLinkOptions(): void {
  spawnPoint = null
  frozenAtLoad = false
  frozen = false
  echoSpot = null
  urlGhosts = undefined
  requestedOnlyGhosts = false
  autopilot = null
  agent = null
  imperfect = null
  loopAutopilot = false
  linkedPhase = null
  fixtureMode = false
}
/** A ghost-only link's first start is the linked run and keeps the ghosts; the start after clears them. */
let ghostLinkPending = ghostOnlyLink
let tabHidden = false
/** Set on visibility resume: the first visible frame advances nothing, whatever its timestamp says. */
let skipVisibleFrame = false
/** When the tab went hidden, to exclude the hidden time from the credits' wall clock. */
let hiddenAt: number | null = document.hidden ? performance.now() : null
/**
 * Set while a test-seam step is driving. The frame loop must not step alongside it, but the screen
 * stays where it is — a seam run is a run of the level, not a pause.
 */
let seamHalted = false
/** A menu screen stops the game as surely as a pause does; the hidden tab is tracked apart. */
const isPaused = (): boolean => screen !== 'level' || tabHidden
/**
 * The browser took the graphics memory away and the pictures are being painted again. The game waits
 * with no step and no half picture; after half a second a plain DOM line says so.
 */
let graphicsLost = false
let graphicsLostAt = 0
let graphicsPauseLine: HTMLDivElement | null = null
/** A context was restored since the last frame: the two views need their state (smoothing) set again. */
let viewsNeedRestore = false
/** The restore count at the last recovery attempt, so an incomplete frame is retried only on a new restore. */
let recoveryAttemptAt = -1
/** How many lost pictures the shell has already dealt with: an off-screen picture left lost never re-pauses. */
let acknowledgedLost = 0
/** The run's state when the picture was lost and when it was back (the test's proof that nothing stepped). */
let graphicsLostSnapshot: ReturnType<typeof snapshot> | null = null
let graphicsResumeSnapshot: ReturnType<typeof snapshot> | null = null
const GRAPHICS_PAUSE_TEXT = 'THE PICTURE IS COMING BACK'
const GRAPHICS_RELOAD_TEXT = 'RELOAD THE PAGE'
function showGraphicsPauseLine(text: string): void {
  if (graphicsPauseLine !== null) {
    if (graphicsPauseLine.textContent !== text) graphicsPauseLine.textContent = text
    return
  }
  const el = document.createElement('div')
  el.id = 'graphics-pause'
  el.textContent = text
  el.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#ffffff;font:16px monospace;letter-spacing:1px;pointer-events:none;z-index:20'
  document.body.appendChild(el)
  graphicsPauseLine = el
}
function hideGraphicsPauseLine(): void {
  if (graphicsPauseLine === null) return
  graphicsPauseLine.remove()
  graphicsPauseLine = null
}
/** Everything that stops the fixed step. A frozen page still renders; that is what the shot captures. */
const isHalted = (): boolean => isPaused() || frozen || seamHalted || graphicsLost
let tick = 0
/** Set once the tally for this run has been recorded, so a finished level is not saved every frame. */
let recorded = false
/** Set once this run's secret switch has been recorded, so its latch is not committed every frame. */
let secretSwitchRecorded = false
/** Set if any fixed step of this run ran with an assist on, so an assisted clear drops the stored ghost. */
let runUsedAssists = false

const held = createHeldKeys()
const edge: KeyEdge = { jump: false, echo: false }
/**
 * The Echo key went down while the shell held the world for a death pop: the press is queued and its
 * edge lands on the first step after the hold. Only a queued press stays quiet — a fresh press on that
 * same step shows its mark and its reason at once (juice `echoQueuedDuringHold`).
 */
let echoQueuedInHold = false
/** Set while a test-seam step is driving; null means the renderer uses the stepper's own alpha. */
let renderAlpha: number | null = null

/** The ox's room (the Stormwright's fight): the only room that reuses the two fist sounds. */
const oxRoom = (id: string): boolean => (findLevel(id) ?? findTestRoom(id))?.bossId === 'ox'

/**
 * Open a run in the session log: its level and layout revision, the settings it starts with and the
 * input device, and a `start` / `restart` / `level` mark for how it began.
 */
function beginLoggedRun(): void {
  if (sessionLog === null) return
  const kind = loggedLevel === null ? 'start' : loggedLevel === currentLevel ? 'restart' : 'level'
  loggedLevel = currentLevel
  const start = currentRunStart()
  sessionLog.beginRun({
    level: currentLevel,
    layoutRev: LEVEL_REVISIONS[currentLevel] ?? 1,
    kind,
    settings: sessionSettings(settings),
    device: gamepad.isConnected() ? 'pad' : 'keyboard',
    ...(start === undefined ? {} : { start }),
    // The Stormwright's entrance is skipped for every retry after the first: `newSim` skips it, so
    // the run starts with the entrance already done and the log says so.
    ...(entranceSeen && sim.boss?.status().ox !== undefined ? { entranceSkipped: true } : {}),
  })
}

function resetGame(): void {
  // Close the old run first: its final key frame is the old sim's last frame.
  sessionLog?.endRun(sim)
  map = parseLevel(rowsFor(currentLevel) ?? [])
  sim = newSim()
  refreshGhostViews()
  harbour = newHarbourWatch()
  // `held` survives a reset on purpose, so a still-held Echo key must not keep a hold start measured
  // against the old sim's clock: `sim.frames` restarts at 0 and the count would go negative, which
  // silently suppresses the warp for as long as the old frame count.
  echoHold.reset()
  onLiftBefore = false
  prevX = sim.player.x
  prevY = sim.player.y
  lampFly = null
  lampTake = null
  echoMissState.echoMiss = null
  echoMissState.ghostFade = null
  noWarpCueState = NO_WARP_CUE_IDLE
  chaserFlashes.clear()
  // `held` mirrors the physical keyboard, not the game, and is deliberately left alone: a key still
  // down after R keeps the player moving, which is what the player is asking for. Clearing it would
  // strand that key, because the browser only re-sends repeat events for keys it still holds and the
  // handler ignores repeats.
  edge.jump = false
  edge.echo = false
  edge.jumpShared = false
  echoQueuedInHold = false
  tick = 0
  recorded = false
  secretSwitchRecorded = false
  runUsedAssists = false
  signShown = false
  dropSignHint()
  fistsEndingStarted = false
  fistsEndingDone = false
  fistsFallSkipped = false
  sectionBounds = sectionBoundsFor(currentLevel)
  sectionClaimBounds = sectionClaimBoundsFor(currentLevel)
  sectionSplits = sectionBounds.map(() => null)
  runSummary = null
  runInputs = []
  finishedInputs = null
  lastChallengeUrl = null
  // A restarted run starts with the Echo unplaced, or the autopilot would never place it again.
  autopilot?.reset()
  // A restarted learned run starts with the button edges clear, for the same reason.
  agent?.reset()
  // A restarted imperfect run restarts from its seed, so the same URL replays the same stream.
  imperfect?.reset()
  // A new run starts the music from the top; a death inside a run never does.
  audio.restartMusic()
  // A coin chime or a secret-switch chime still waiting for the unlock or its buffer belonged to
  // the old run: drop them with the old run's Echoes, so a retry never sounds one taken a run ago.
  audio.stopEvents(['coin', 'secret-found'])
  // A restart silences the ox's still-sounding effects and queued ones: no haul or slam over the fresh room.
  // From his own room it also silences the two fist sounds his fight reuses (the Baron's too, so only there).
  restartOxRoom(audio, oxRoom(currentLevel))
  stepper.reset()
  animator.reset()
  juice.reset()
  oxFlash.view = null
  renderer.startCameraRun()
  renderer.resetRun()
  cameraStopPending = false
  // A new run starts the machine and storm edges over (4-4's lightning is reset the same way).
  sounds.reset()
  warpFx.reset()
  beginLoggedRun()
}

/**
 * True when this run did not start from the level's own start: a debug spawn, an Echo pose, a
 * frozen page, a fixture scene, a boss phase jump, or a driver playing the level (autopilot, agent,
 * imperfect). A clear, medal, secret switch or relic from such a run is practice only — nothing is
 * recorded, in any level. `?level=` alone, `?ghosts=` and a challenge link are the level's own start
 * and count. The rule itself is `isPracticeStart` in `src/debug/practice-start.ts`.
 */
function practiceStartRun(): boolean {
  return isPracticeStart({
    spawn: spawnPoint !== null,
    echoPose: echoSpot !== null,
    freeze: frozenAtLoad,
    fixture: fixtureMode,
    phase: linkedPhase !== null,
    autopilot: autopilot !== null,
    agent: agent !== null,
    imperfect: imperfect !== null,
    bonusPreview,
  })
}

/**
 * Schedule the next run of a looping autopilot. The results screen holds for `RESULTS_HOLD_MS` so its
 * time and best time can be read, then the run starts again through the same `resetGame()` a manual
 * RETRY uses. A manual RETRY, TITLE or reset in the meantime wins: the timer only restarts a run whose
 * results screen is still up, so it can never pull a player off a menu they chose.
 */
function scheduleLoopRestart(): void {
  clearTimeout(loopRestartTimer)
  loopRestartTimer = window.setTimeout(() => {
    if (screen !== 'results' || (feedback !== null && feedback.isOpen())) return
    resetGame()
    show('level')
  }, RESULTS_HOLD_MS)
}

/** The input for this step: the imperfect runner's, the learned agent's, the autopilot's, or the keyboard's. */
function readInput(): SimInput {
  if (imperfect !== null) return imperfect.input(sim)
  if (agent !== null) return agent.input(sim)
  return autopilot === null ? readKeys() : autopilot.input(sim)
}

/** How long the Echo key has been down. World 3's warp is a hold, so the sim needs the count and not just the edge. */
const echoHold = new EchoHold()

function readKeys(): SimInput {
  return {
    ...readLevelInput(held, settings.bindings, edge, sim.player.climb, () => atRiggingTop(sim.player, map)),
    echoHeldF: echoHold.frames(isHeld(held, settings.bindings, 'echo'), edge.echo, sim.frames),
  }
}

/** Go to a screen. Entering a menu plays `ui-open`; going back into the game plays `ui-close`. */
function show(next: GameScreen): void {
  if (next === screen) return
  // The session log's real-time marks: the pause and its resume, and every menu that opened.
  if (next === 'pause' && screen === 'level') sessionLog?.mark('pause', logPlace())
  if (screen === 'pause' && next === 'level') sessionLog?.mark('resume', logPlace())
  if (next !== 'level') sessionLog?.event({ kind: 'menu', screen: next, ...logPlace() })
  // Leaving the level — skip, quit, the results, the endings, a level change — takes the sign's line down with it.
  // A pause and the settings screen are still the level: the line stays (a caption hides itself there).
  if (next === 'tiles' || next === 'results' || next === 'ending' || next === 'clockending') dropSignHint()
  // The capture entry owns only the ending it booted; a real ending shown later in the same tab is not it.
  if (screen === 'ending') endingCapture = false
  // The settings remember where they were opened from, so BACK and the back key return there — and
  // coming back to the tile view from them restores the tile that was selected before they opened.
  if (next === 'settings') settingsFrom = screen
  if (screen === 'tiles' && next === 'settings') {
    // The tile to come back to is kept by its level id (map node id in map mode): a tile that
    // appears meanwhile (1-S) shifts every tile after it, so an index would land on another level.
    tileReturnLevel = menuItems()[selected]?.level ?? lastTileLevel
  }
  screen = next
  // In map mode, returning from a bonus level (or from the settings opened on the bonus map) reopens
  // the bonus area; returning from a world's level reopens the world map. The bonus area is a step
  // off the world map, so the world's own map stays where the player left it.
  if (next === 'tiles' && mapMode) {
    // Coming back from the settings reopens the map on the node the settings were opened on (so
    // World 5's map stays World 5's after a bonus level was played); coming back from a level
    // reopens the area that level belongs to.
    const target = tileReturnLevel ?? focusedLevel
    mapOnBonus = bonusUnlockedNow() && target !== null && BONUS_PATH.includes(target)
  }
  // The tile view reopens on the level that was last started, so leaving a run returns to its tile;
  // its scroll starts at the top and then follows that selection so it is in view at once. Coming
  // back from the settings restores the tile selected before they opened, resolved by its id.
  selected = next === 'tiles' ? (tileReturnLevel !== null ? tileIndexFor(menuItems(), tileReturnLevel) : tileScreenIndexFor(focusedLevel)) : 0
  if (next === 'tiles') {
    tileReturnLevel = null
    rememberTileSelection()
  }
  tileScroll = 0
  if (next === 'tiles') followTileSelection()
  // A screen change is a natural moment to write anything still unsaved — a store that has space
  // again gets every change here, even before the next clear.
  saveSession.flush()
  if (next !== 'clockending') audio.play(next === 'level' ? 'ui-close' : 'ui-open')
}

/**
 * The level the results and ending screens' `CONTINUE` starts, or undefined when they offer none: what
 * the finished level's win opens, gated on the save's own unlock list — the tile view's lock rule,
 * applied to the results and ending screens.
 *
 * Read from the live `save` on every call rather than from a tile row: the completion path writes the
 * unlock before the screen is shown, so a normal clear offers exactly the level it unlocked — after a
 * world's boss the first level of the next world — and a save that has not reached it offers nothing.
 */
/**
 * The bonus levels the `?bonus=1` preview has opened in memory this visit: clearing B-1 under the
 * preview opens B-2 for CONTINUE on the results screen, and nothing is written to the save.
 */
const previewOpened = new Set<string>()

function continueTarget(): string | undefined {
  return continueLevel(currentLevel, (id) => isUnlocked(save, id) || previewOpened.has(id))
}

/** The rows of the screen that is up. The tile view's rows are the catalogue's, or the map's. */
function menuItems(): readonly MenuItem[] {
  if (screen === 'tiles') return tileScreenItems()
  if (screen === 'results') return menuFor('results', tilesNow(), { next: continueTarget(), feedback: sessionLog !== null })
  if (screen === 'ending') {
    // `?ending=1` is the capture entry: it boots this screen without a boss win, so it keeps the MAP
    // exit alone. The real ending follows the Baron's win and leads with CONTINUE.
    return menuFor('ending', tilesNow(), { next: endingCapture ? undefined : continueTarget() })
  }
  return menuFor(screen, tilesNow(), { assistSkip: anyAssist(settings.assists), settings: settingsView(), feedback: sessionLog !== null })
}

/**
 * The menu keys. Only reached while a menu screen is up, and every key it sees is swallowed — an
 * unknown press on the title does nothing rather than falling through to the game's own handler.
 */
function menuKey(code: string): void {
  // The Clockmaker's ending takes any key as its skip (the key route sends it to `skip-ending`; this
  // covers a click or pad path reaching the menu keys directly).
  if (screen === 'clockending') {
    skipClockmakerEnding()
    return
  }
  // Esc, P and the pad's B (KeyX) are all "back": P is the spec's pause key, so it has to close the
  // pause it opened rather than doing nothing. The set follows a rebind of pause or spin. On the tile
  // view the back key opens the settings, so a player reaches them without starting a level first.
  // Esc is a fixed menu key there and in the settings opened from there, whatever Pause and Spin are
  // bound to, so rebinding Pause can never lock a player out of the settings or out of the menu.
  const fixedMenuBack = code === 'Escape' && (screen === 'tiles' || (screen === 'settings' && settingsFrom === 'tiles'))
  if (backCodes(settings.bindings).has(code) || fixedMenuBack) {
    if (screen === 'tiles') {
      show('settings')
      return
    }
    const back = backTarget(screen, settingsFrom)
    if (back !== null) show(back)
    return
  }
  // The tile view is a grid, so its arrows move focus in two dimensions rather than down a flat list.
  if (screen === 'tiles') {
    const dir = tileFocusDirection(code)
    if (dir !== null) return moveFocusBy(dir)
  }
  if (code === 'ArrowUp' || code === 'KeyW' || code === 'PadUp') return moveSelectionBy(-1)
  if (code === 'ArrowDown' || code === 'KeyS' || code === 'PadDown') return moveSelectionBy(1)
  if (code === 'ArrowLeft' || code === 'KeyA') return adjustValue(-1)
  if (code === 'ArrowRight' || code === 'KeyD') return adjustValue(1)
  if (CONFIRM_CODES.has(code)) return confirm(menuItems()[selected])
}

function moveSelectionBy(dir: -1 | 1): void {
  const items = menuItems()
  const next = moveSelection(items.length, selected, dir)
  if (next === selected) return
  selected = next
  if (screen === 'tiles') {
    rememberTileSelection()
    followTileSelection()
  }
  audio.play('ui-tick')
}

/**
 * Keep what the tile view's selected row points at — the fixed SETTINGS row or a tile's level id —
 * and the last tile row selected, so settings opened from its row returns to that tile and keeps
 * previewing it while SETTINGS has focus.
 */
function rememberTileSelection(): void {
  if (screen !== 'tiles') return
  const item = menuItems()[selected]
  if (item?.id === 'settings') {
    selectedIdentity = { kind: 'settings' }
    return
  }
  if (item?.level !== undefined) {
    selectedIdentity = { kind: 'tile', level: item.level }
    lastTileLevel = item.level
  }
}

/**
 * Re-resolve the tile view's selection by identity when the save changes: the catalogue can grow or
 * shrink under another tab's write (1-S unlocked or gone), so the selected row must stay the SETTINGS
 * entry or the same level rather than the same index. A selected level that is gone falls back to
 * the usual default — the newest open level, else the first tile.
 */
function keepTileSelectionOnNewCatalogue(): void {
  if (screen !== 'tiles') return
  const items = menuItems()
  const identity = selectedIdentity
  if (identity.kind === 'settings') {
    const index = items.findIndex((item) => item.id === 'settings')
    selected = index >= 0 ? index : 0
  } else {
    const index = items.findIndex((item) => item.level === identity.level)
    selected = index >= 0 ? index : tileScreenIndexFor(focusedLevel)
  }
  rememberTileSelection()
  followTileSelection()
}

/** The tile view's directional keys: arrows/WASD, plus the pad's own up/down codes. */
function tileFocusDirection(code: string): FocusDirection | null {
  if (code === 'ArrowLeft' || code === 'KeyA') return 'left'
  if (code === 'ArrowRight' || code === 'KeyD') return 'right'
  if (code === 'ArrowUp' || code === 'KeyW' || code === 'PadUp') return 'up'
  if (code === 'ArrowDown' || code === 'KeyS' || code === 'PadDown') return 'down'
  return null
}

/**
 * Show the bonus area (`onBonus`) or the base area on the map, selecting its first node (B-1) or its
 * last node. The keyboard's step and the map's arrow both land here.
 */
function showMapArea(onBonus: boolean): void {
  mapOnBonus = onBonus
  selected = onBonus ? 0 : mapItemsNow().length - 1
  rememberTileSelection()
  audio.play('ui-tick')
}

/**
 * On the map (`?map=1`) with the bonus world unlocked, the bonus area is one step off the world map:
 * right from the base area's last node steps into it at B-1, and left from B-1 steps back to the
 * base area's last node. Returns true when the press moved between the two areas.
 */
function stepMapArea(dir: FocusDirection): boolean {
  if (!mapMode || !bonusUnlockedNow()) return false
  const onBonus = mapAreaNow() === BONUS_AREA
  if (dir === 'right' && !onBonus && selected === mapItemsNow().length - 1) {
    showMapArea(true)
    return true
  }
  if (dir === 'left' && onBonus && selected === 0) {
    showMapArea(false)
    return true
  }
  return false
}

/** Move the tile view's focus one step, wrapping per `moveFocus`'s rule, the SETTINGS row included. */
function moveFocusBy(dir: FocusDirection): void {
  if (stepMapArea(dir)) return
  const next = moveFocus(tileScreenFocusRows(), selected, dir)
  if (next === selected) return
  selected = next
  rememberTileSelection()
  followTileSelection()
  audio.play('ui-tick')
}

/** The action the REBIND row will capture next, and whether it is waiting for a press. */
let rebindAction: Action = 'echo'
let capturing = false

/** The settings screen's live values, for its row labels. */
function settingsView(): SettingsView {
  return {
    speed: settings.speed,
    invincible: settings.assists.invincible,
    longEcho: settings.assists.longEcho,
    recharge: settings.assists.recharge,
    reducedMotion: settings.reducedMotion,
    rebindAction,
    // Read from the live bindings every time the rows are built: a captured key shows at once.
    rebindKey: keyName(settings.bindings[rebindAction][0] ?? ''),
    capturing,
  }
}

/** Write the settings and push the ones the running game reads right now. */
function applySettings(next: Settings): void {
  settings = next
  volumes = next.volumes
  stepper.setSpeed(next.speed)
  juice.reducedMotion = next.reducedMotion
  if (sim.boss !== null) sim.boss.setReducedMotion?.(next.reducedMotion)
  // The assists are read by the simulation every step; the live sim takes them immediately so a
  // change made in the pause menu applies to the run in progress.
  sim.assists = next.assists
  audio.setVolume('music', next.volumes.music)
  audio.setVolume('effects', next.volumes.effects)
  saveSettings(writeStorage(), next)
  // A settings change made while a run is live is stamped at the current frame, so the rebuild
  // applies the same assists at the same step.
  sessionLog?.setSettings(sessionSettings(next), logPlace())
}

/**
 * ←/→ change the selected row: a slider moves one step, the speed row steps through its four values,
 * and the rebind row cycles the action it will capture. Any other row ignores the press, so a
 * left/right on the settings screen never moves the selection.
 */
function adjustValue(dir: -1 | 1): void {
  const item = menuItems()[selected]
  if (item === undefined) return
  if (isVolumeRow(item)) {
    const row = item.id === 'music' ? 'music' : 'effects'
    const next = nudgeVolume(volumes, row, dir)
    if (next === volumes) return
    applySettings({ ...settings, volumes: next })
    audio.play('ui-tick')
    return
  }
  if (item.id === 'speed') {
    const index = SPEEDS.indexOf(settings.speed)
    const next = SPEEDS[(index + dir + SPEEDS.length) % SPEEDS.length]
    if (next === settings.speed) return
    applySettings({ ...settings, speed: next })
    audio.play('ui-tick')
    return
  }
  if (item.id === 'rebind') {
    rebindAction = nextAction(rebindAction)
    audio.play('ui-tick')
  }
}

/**
 * Confirm a settings row. Returns true when the row was a setting, so the caller stops there — the
 * screen never changes and no level starts. Speed steps forward on confirm as well as on →, so a
 * player who only presses space still reaches every value.
 */
function applySettingRow(id: MenuItem['id']): boolean {
  switch (id) {
    case 'speed': {
      const index = SPEEDS.indexOf(settings.speed)
      const next = SPEEDS[(index + 1) % SPEEDS.length]
      applySettings({ ...settings, speed: next })
      audio.play('ui-tick')
      return true
    }
    case 'invincible':
    case 'longEcho':
    case 'recharge': {
      const assists = { ...settings.assists, [id]: !settings.assists[id] }
      applySettings({ ...settings, assists })
      audio.play('ui-tick')
      return true
    }
    case 'reducedMotion':
      applySettings({ ...settings, reducedMotion: !settings.reducedMotion })
      audio.play('ui-tick')
      return true
    case 'rebind':
      capturing = true
      audio.play('ui-open')
      return true
    case 'reset':
      applySettings(defaultSettings())
      audio.play('ui-tick')
      return true
    default:
      return false
  }
}

/**
 * Skip the current level: mark it skipped in the save, unlock its successor, and return to the tile
 * view. No best time is recorded — a skipped level is not cleared — and the level stays skipped
 * across a reload.
 */
function skipLevel(): void {
  sessionLog?.mark('skip-level', logPlace())
  const levelId = currentLevel
  const successors = openedBy(levelId)
  // A practice start's skip is the menu only: a practice run records nothing, not even a skip or the
  // unlock it would carry.
  if (!practiceStartRun()) {
    commitProgress((latest) => {
      let next = markSkipped(latest, levelId)
      for (const successor of successors) next = unlockLevel(next, successor)
      return next
    })
  }
  focusedLevel = successors[0] ?? levelId
  audio.play('ui-close')
  show('tiles')
}

/**
 * Confirm the selected row. A run that starts or restarts begins from a clean level.
 *
 * A locked tile is refused here and nowhere else: the press does not start the level and does not
 * leave the tile view, so the still preview behind the focused locked tile keeps showing.
 */
/**
 * Build the challenge link for the finished run and put it on the clipboard. The link is only built
 * when its inputs replay to the run's own time — so the share button can never emit a link the loader
 * would reject — and the URL is kept for the browser check to read.
 */
function shareRun(): void {
  if (runSummary === null || finishedInputs === null) {
    showToast('NO RUN TO SHARE')
    return
  }
  const shared = challengeOfRun(currentLevel, runSummary.frames, finishedInputs)
  const verdict = verifyChallenge(shared, map, currentLevel)
  if (!verdict.ok) {
    showToast(`RUN NOT REPRODUCIBLE: ${verdict.reason}`, 7000)
    return
  }
  lastChallengeUrl = `${location.origin}${location.pathname}${challengeQuery(shared)}`
  const url = lastChallengeUrl
  const clipboard = navigator.clipboard
  if (clipboard === undefined) {
    showToast(url, 8000)
    return
  }
  clipboard.writeText(url).then(
    () => showToast('CHALLENGE LINK COPIED'),
    () => showToast(url, 8000),
  )
}

function confirm(item: MenuItem | undefined): void {
  if (item === undefined) return
  // A selected tile scrolled out of view comes back into view on the first press, locked or not,
  // and starts nothing; the next press starts it when it is open. The fixed SETTINGS row is never
  // scrolled, so its press opens the settings at once.
  if (screen === 'tiles' && !mapMode && item.level !== undefined && !focusedTileVisible()) {
    followTileSelection()
    audio.play('ui-tick')
    return
  }
  if (!canActivate(item)) return
  // SHARE acts on the finished run without leaving the results screen; `activate` below is for rows
  // that change the screen.
  if (item.id === 'share') {
    shareRun()
    return
  }
  // FEEDBACK opens the note box over the paused screen, only while a session log is recording.
  if (item.id === 'feedback') {
    openFeedback()
    return
  }
  // The settings rows edit a value in place and never leave the screen.
  if (screen === 'settings' && applySettingRow(item.id)) return
  // Skipping leaves the level and marks the save; it is not a screen transition the model owns.
  if (item.id === 'skip') {
    skipLevel()
    return
  }
  const outcome = activate(screen, item.id, settingsFrom)
  if (outcome.controls) {
    controls.show()
    logHelp()
    audio.play('ui-open')
    return
  }
  // A tile and the results screen's CONTINUE both carry the level they start; every other row leaves
  // the current level alone. Either one starts the selected level normally, without the linked
  // page's spawn, freeze, Echo pose, ghosts or autoplay — except that a ghost-only link's first
  // start is the linked run and keeps its ghosts.
  if (item.level !== undefined) {
    if (ghostLinkPending) ghostLinkPending = false
    else clearLinkOptions()
    currentLevel = item.level
    focusedLevel = item.level
    entranceSeen = false
  }
  if (outcome.restart) resetGame()
  show(outcome.screen)
}

/**
 * The live preview's frame as the renderer reads it, or null when the tile view holds no run — then
 * the renderer falls back to the cached still.
 */
/** The preview level's drawing metadata (puff, cases, rattle, sign boards), resolved once per level: the menu draws every frame. */
let previewDrawOf: { readonly id: string; readonly draw: PreviewDraw } | null = null
function previewWorld(levelId: string | null): WorldState | null {
  const run = previewRunner.current()
  if (run === null) return null
  if (levelId !== null && (previewDrawOf === null || previewDrawOf.id !== levelId)) {
    const meta = levelDrawMeta(levelId)
    previewDrawOf = { id: levelId, draw: { returnPuff: meta.returnPuff === true, glassCases: meta.glassCases, doorRattle: meta.doorRattle === true, gateFlashOnPress: meta.gateFlashOnPress === true, echoSpeedLines: meta.echoSpeedLines === true, signs: meta.signs, roomPictures: meta.roomPictures, holeLamps: meta.holeLamps, sawWarningOutline: meta.sawWarningOutline === true, cableEdge: meta.cableEdge === true } }
  }
  return worldStateOf(run.sim, run.prevX, run.prevY, settings.reducedMotion, run.hideGoal, levelId === null ? {} : previewDrawOf!.draw)
}

/** The menu the renderer draws: the screen's rows, the selection, and the numbers it shows. */
function menuView(): MenuView | null {
  if (screen === 'level') return null
  return {
    screen,
    items: menuItems(),
    index: selected,
    music: volumes.music,
    effects: volumes.effects,
    runSeconds: sim.frames / 60,
    bestSeconds: bestTimeFor(save, currentLevel),
    medal: screen === 'results' && runSummary !== null ? runSummary.medal : undefined,
    practiceStart: screen === 'results' && runSummary?.practiceStart === true ? true : undefined,
    sections: screen === 'results' && runSummary !== null ? runSummary.sections : [],
    // The clear's Relic Coin line, from the same per-level source the level selection draws (so the
    // two cannot disagree), the larger of the save's count and this run's. A level without coins,
    // and every test room, draws no line.
    coins:
      screen === 'results'
        ? (() => {
            const level = findLevel(currentLevel)
            if (level === undefined) return undefined
            const tally = relicCountWithRun(save, level, sim.relicCoins.collected)
            return tally.total > 0 ? tally : undefined
          })()
        : undefined,
    // A world's last level hands the screen its world, so the clear reads as an ending. Derived
    // from the catalogue, never a level id: the moment 1-4 ships, 1-3 stops reading as the end.
    world: screen === 'results' && isLastLevelOfWorld(currentLevel) ? levelSet(currentLevel) : undefined,
    groups: screen === 'tiles' && !mapMode ? levelGroupsNow() : undefined,
    tileScroll: screen === 'tiles' && !mapMode ? tileScroll : undefined,
    // The preview's level when the shell knows it rather than reading the selected row: the last
    // tile while SETTINGS has the focus, and the backdrop of the settings opened from the tile view
    // (the map view's still backdrop too: the map node's own level).
    previewLevel:
      screen === 'tiles' && !mapMode
        ? previewLevelIdFor(settingsRowSelected() ? lastTileLevel : (focusedLevelId({ items: menuItems(), index: selected }) ?? null))
        : screen === 'settings' && settingsFrom === 'tiles'
          ? previewLevelIdFor(tileReturnLevel)
          : undefined,
    // The test-only bonus preview says so on its one footer line: nothing played under it is saved.
    hint: bonusPreview ? OVERLAY_TEXT.bonusPreview : undefined,
    tileBackdrop: screen === 'settings' && settingsFrom === 'tiles' ? true : undefined,
    endingClock: screen === 'clockending' ? clockEndingClock() : undefined,
    keys: {
      controls: controls.isPad() ? padButtonName('controls') : controlName(false, settings.bindings, 'controls'),
      back: controls.isPad() ? padButtonName('spin') : controlName(false, settings.bindings, 'pause'),
      pad: controls.isPad(),
    },
    capturing,
    // The tile screen a player really sees: once the game is finished, the finished mark sits by its
    // title and on the Clockmaker's tile (5-B, drawn as soon as that level is in the catalogue).
    finished: screen === 'tiles' && !mapMode && isClockmakerDefeated(save) ? true : undefined,
    finishedNode: CLOCKMAKER_LEVEL_ID,
    map:
      screen === 'tiles' && mapMode
        ? {
            nodes: mapNodesNow(),
            area: mapAreaNow(),
            counts: {
              relics: relicCountsFor(save, mapNodeIdsNow()),
              bestTimes: bestTimesFor(save, mapNodeIdsNow()),
              baronDefeated: save.baronDefeated,
            },
            // World 1 keeps its own heading; a finished game draws World 5 with its last level named;
            // the bonus area draws its own heading alone.
            heading: mapHeadingNow(),
            finished: mapAreaNow() === WORLD5_AREA && isClockmakerDefeated(save),
            finishedNode: mapAreaNow() === WORLD5_AREA ? mapFinishedNodeNow() : undefined,
            cleared: mapAreaNow() === WORLD1_AREA ? worldCleared(save) : undefined,
            completion: mapCompletionNow(),
            bonusUnlocked: bonusUnlockedNow(),
            // The step arrow is drawn only when the bonus world is open: `in` on the base map,
            // `out` on the bonus area.
            bonusStep: bonusUnlockedNow() ? (mapAreaNow() === BONUS_AREA ? 'out' : 'in') : undefined,
            secretExit: secretExitStateNow,
          }
        : undefined,
  }
}

window.addEventListener('keydown', (event) => {
  // Remember the real letter a real key press produces on this keyboard (German KeyY gives z, KeyZ
  // gives y), so the key names shown follow the layout in use. A synthetic pad press is ignored.
  if (event.isTrusted && !event.ctrlKey && !event.metaKey && !event.altKey) noteKeyLetter(event.code, event.key)
  // While the FEEDBACK note box is open every key belongs to it: Enter keeps the note, Esc goes back
  // without it, and any other key types into the field — none reaches the game (no movement, no
  // shortcut, no pause toggle).
  if (feedback !== null && feedback.isOpen()) {
    const outcome = feedback.keyDown(event)
    if (outcome === 'keep') keepFeedback()
    else if (outcome === 'cancel') feedback.close()
    // The controller's B (a pad's synthetic key, the back code of the menu) goes back like Esc.
    else if (!event.isTrusted && backCodes(settings.bindings).has(event.code)) {
      event.preventDefault()
      feedback.close()
    }
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return

  // The picture is being painted again: no key is the game's until it is back, so nothing pressed or
  // held during the wait fires afterwards. Keys the game does not use (F5, F11, F12, Tab, …) stay the
  // browser's.
  if (graphicsLost) {
    const gameKey =
      isLevelKey(settings.bindings, event.code) ||
      event.code === 'KeyH' ||
      event.code === 'KeyF' ||
      event.code === 'KeyR' ||
      event.code === 'KeyE' ||
      event.code === 'Backquote' ||
      event.code === 'KeyO'
    if (gameKey) event.preventDefault()
    return
  }

  // The browser starts audio only inside a real gesture. Unlock first, so the sound this very press
  // raises plays. A pad's synthetic key is not a gesture and cannot unlock.
  if (event.isTrusted) audio.unlock()

  // What one keydown does is the pure `routeKeyDown` decision; this listener only performs it.
  const route = routeKeyDown(
    {
      screen,
      controlsVisible: controls.visible(),
      capturing,
      bindings: settings.bindings,
      deathRecorder: deathRecorder !== null,
      entrance: sim.boss !== null && sim.boss.status().entrance === true,
      // The Keeper's end is not skipped by a key press: keys keep controlling Pip, so the scene plays out.
      fall: sim.goalReached && fistsEndingStarted && !fistsEndingDone && sim.boss?.status().endingKind !== 'keeper',
      settingsOrigin: settingsFrom,
    },
    event.code,
    {
      repeat: event.repeat,
      dedicatedJump: isPadJumpEvent(event),
      pad: isPadEvent(event),
      escapeLeavesFullscreen:
        event.code === 'Escape' && escapeLeavesFullscreen(document.fullscreenElement !== null, performance.now()),
    },
  )

  switch (route.kind) {
    case 'dismiss-controls':
      event.preventDefault()
      controls.hide()
      audio.play('ui-close')
      return
    case 'capture': {
      event.preventDefault()
      // A key another action owns, or one the shell keeps fixed, is refused and the row keeps
      // waiting, so a capture can never make an action unreachable.
      const refusal = bindRefusal(settings.bindings, rebindAction, route.code)
      if (refusal !== null) {
        showKeyRefusal(refusal === 'reserved' ? 'KEY RESERVED - CHOOSE ANOTHER' : 'KEY ALREADY IN USE - CHOOSE ANOTHER')
        return
      }
      capturing = false
      applySettings({ ...settings, bindings: rebind(settings.bindings, rebindAction, [route.code]) })
      audio.play('ui-tick')
      return
    }
    case 'cancel-capture':
      event.preventDefault()
      capturing = false
      audio.play('ui-close')
      return
    case 'skip-entrance':
      // The press is spent on the skip, so it does not also move Pip; a level key held through the skip
      // is held from then on (no press edge), so it works at once.
      event.preventDefault()
      sim.boss?.entranceStep?.(true)
      sessionLog?.mark('entrance-skip', logPlace())
      if (isLevelKey(settings.bindings, event.code)) held.add(event.code, isPadEvent(event) ? 'pad' : 'keyboard')
      return
    case 'skip-fall':
      event.preventDefault()
      fistsFallSkipped = true
      return
    case 'skip-ending':
      // The Clockmaker's ending: ignored for its first second, then any key goes straight to the map.
      event.preventDefault()
      overlay.onKeyDown(event)
      skipClockmakerEnding()
      return
    case 'controls':
      event.preventDefault()
      controls.show()
      logHelp()
      audio.play('ui-open')
      return
    case 'fullscreen':
      event.preventDefault()
      toggleFullscreen()
      return
    case 'export-deaths':
      event.preventDefault()
      exportDeaths()
      return
    case 'menu':
      // The debug overlay owns the backtick and O; it sees menu keys and level keys alike.
      overlay.onKeyDown(event)
      event.preventDefault()
      menuKey(route.code)
      return
    case 'pause':
      overlay.onKeyDown(event)
      event.preventDefault()
      releaseAll()
      show('pause')
      return
    case 'reset':
      overlay.onKeyDown(event)
      event.preventDefault()
      resetGame()
      return
    case 'repeat':
      overlay.onKeyDown(event)
      event.preventDefault()
      return
    case 'ignore':
      overlay.onKeyDown(event)
      return
    case 'game': {
      overlay.onKeyDown(event)
      event.preventDefault()
      const echoWasDown = edge.echo
      pressKey(held, edge, settings.bindings, route.code, route.dedicatedJump, isPadEvent(event) ? 'pad' : 'keyboard')
      if (juice.holding() && edge.echo && !echoWasDown) echoQueuedInHold = true
      return
    }
  }
})

window.addEventListener('keyup', (event) => {
  releaseKey(held, event.code, isPadEvent(event) ? 'pad' : 'keyboard')
})

/** Where the mouse was last seen on the screen. Null until its first event, which selects nothing. */
let mouseAt: { x: number; y: number } | null = null
/** The menu row the mouse button went down on. A click counts only when it comes up on that row again. */
let mousePress: { screen: GameScreen; index: number } | null = null

/** The menu row under the mouse, or -1: only on the menus it works on, and only as they were drawn last. */
function rowUnderMouse(event: PointerEvent | MouseEvent): number {
  // The FEEDBACK box is modal: a click behind it does nothing.
  if (feedback !== null && feedback.isOpen()) return -1
  if (!mouseWorksOn(screen) || controls.visible() || !canvas || event.target !== canvas) return -1
  if (renderer.menuRows.screen !== screen) return -1
  const { x, y } = toPicture(event.clientX, event.clientY, canvas.getBoundingClientRect(), canvas.width, canvas.height)
  return rowAt(renderer.menuRows.rows, x, y)
}

/**
 * The bonus map area's step arrow under the pointer (mouse or touch), or null: its direction when the
 * click or tap lands on the chip the renderer drew last frame. The arrow is the map's own control, so
 * it answers before the row hit-test and works for a tap, which carries no pressed row.
 */
function mapStepUnder(event: PointerEvent | MouseEvent): 'in' | 'out' | null {
  if (feedback !== null && feedback.isOpen()) return null
  if (screen !== 'tiles' || !mapMode || controls.visible() || !canvas || event.target !== canvas) return null
  if (renderer.menuRows.screen !== screen) return null
  const step = renderer.mapStep
  if (step === null) return null
  const { x, y } = toPicture(event.clientX, event.clientY, canvas.getBoundingClientRect(), canvas.width, canvas.height)
  return x >= step.x && x < step.x + step.w && y >= step.y && y < step.y + step.h ? step.dir : null
}

/**
 * Select a row with the mouse. Pointing at a partly visible tile leaves the list where it is, so the
 * tile stays under the mouse and a click starts it; keyboard and gamepad moves still scroll the row
 * fully into view.
 */
function selectRow(index: number): void {
  if (index === selected) return
  selected = index
  rememberTileSelection()
  audio.play('ui-tick')
}

// The wheel scrolls the tile list and nothing else: outside the tile view it is left alone, and
// inside it the page never scrolls under the menu. A positive deltaY moves the list down.
window.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) return
    if (screen !== 'tiles' || controls.visible()) return
    event.preventDefault()
    if (mapMode) return
    const rect = canvas.getBoundingClientRect()
    if (rect.height <= 0) return
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
    const delta = event.deltaY * unit * (canvas.height / rect.height)
    const rows = tileScreenRows()
    const next = scrollUniformBy(rows.length, TILE_ROW_PITCH, tileViewportNow(), tileScroll, delta)
    if (next !== tileScroll) tileScroll = next
  },
  { passive: false },
)

// A mouse that lies still never takes the selection from the keyboard or the gamepad. A browser also sends a
// move when only the picture under the mouse has changed, so the position itself has to be a new one: the one on
// the screen, because the page can also shift under a still mouse, into fullscreen for example.
window.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return
  const moved = mouseAt !== null && (mouseAt.x !== event.screenX || mouseAt.y !== event.screenY)
  mouseAt = { x: event.screenX, y: event.screenY }
  if (!moved) return
  const index = rowUnderMouse(event)
  if (index !== -1) selectRow(index)
})

// A click is a gesture too: a player who clicks the page before pressing a key hears the game.
window.addEventListener('pointerdown', (event) => {
  if (feedback !== null && feedback.isOpen()) return
  if (event.isTrusted) audio.unlock()
  const index = event.pointerType === 'mouse' && event.button === 0 ? rowUnderMouse(event) : -1
  mousePress = index === -1 ? null : { screen, index }
})

// The click is the last event of a press, so nothing of it is left for the screen it opens. The second click of a
// double click is nothing: the first may have opened a menu with a row of its own under the mouse.
window.addEventListener('click', (event) => {
  const press = mousePress
  mousePress = null
  if (feedback !== null && feedback.isOpen()) return
  // The bonus map area's arrow answers a click or a tap (a tap carries no pressed row of its own).
  const step = mapStepUnder(event)
  if (step !== null) {
    // The arrow works from wherever the selection is: it steps to the other area and selects its
    // first (B-1) or last node.
    if (event.detail <= 1 && bonusUnlockedNow()) showMapArea(step === 'in')
    return
  }
  const index = rowUnderMouse(event)
  if (event.detail > 1 || press === null || press.screen !== screen || press.index !== index) return
  selectRow(index)
  confirm(menuItems()[index])
})

// A key still physically down when the tab loses focus never delivers keyup, so the player would
// keep running after refocus. Drop every held key and any latched edge. A hold cut off this way (or
// by a pause) is not the player letting go: the refusal it was holding back is dropped, not said.
function releaseAll(): void {
  held.clear()
  edge.jump = false
  edge.echo = false
  edge.jumpShared = false
  echoQueuedInHold = false
  cancelWaitingRefusal()
}

/**
 * A hold cut off by a pause, a lost window focus or a lost gamepad is not the player letting go: the
 * refusal the press was holding back (the sim's and the shell's warp-off cue) is dropped, not said when
 * the key comes back as a release.
 */
function cancelWaitingRefusal(): void {
  cancelEchoFeedback(sim)
  noWarpCueState = NO_WARP_CUE_IDLE
}
window.addEventListener('blur', releaseAll)
document.addEventListener('visibilitychange', () => {
  // The spec pauses on a hidden tab. Without this a player who switches away comes back to a run
  // that carried on without him — and a run timer that kept counting. The else branch matters just
  // as much: without it the pause is a one-way latch and the game never resumes. It lifts only the
  // tab's own pause, never one the player asked for.
  if (document.hidden) {
    hiddenAtMs = performance.now()
    sessionLog?.mark('hidden', logPlace())
    releaseAll()
    tabHidden = true
    // The start of the hidden span; cleared on the first drawn frame after the tab is visible again.
    if (hiddenAt === null) hiddenAt = performance.now()
    // A hidden tab may never run another commit: write anything unsaved now.
    saveSession.flush()
  } else {
    // Animation frames stopped while hidden and the credits' wall clock ran on. The first visible
    // frame advances nothing, whatever its timestamp carries, and the credits' clock resumes on that
    // frame (see `frame`): neither the hidden time nor a gap before the first draw counts.
    skipVisibleFrame = true
    sessionLog?.mark('visible', logPlace(), { gapMs: Math.round(performance.now() - hiddenAtMs) })
    tabHidden = false
    // A storage event may have been missed while hidden; the stored save still owes this visit its changes.
    reconcileProgress()
  }
  audio.setHidden(document.hidden)
})
// A closing tab writes anything unsaved before it goes.
window.addEventListener('pagehide', () => {
  saveSession.flush()
})
/** When the page went hidden, for the session log's real-time gap mark. */
let hiddenAtMs = 0
// A page closed before its session log was saved asks first, so an unsaved play is not lost by a
// stray close. The question depends on whether anything was recorded since the last SAVE LOG (frames,
// events, notes or marks — a note written before any input counts too); the handler exists only
// while tracking is on, so an ordinary page registers nothing.
if (sessionLog !== null) {
  window.addEventListener('beforeunload', (event) => {
    const log = sessionLog
    // Unsaved when anything was recorded since the last save — frames, events, or marks beyond the
    // run's own start mark — or when the open FEEDBACK box holds typed text that was never kept.
    const recorded =
      log.revision !== savedRevision && (log.frames > 0 || log.events.length > 0 || log.marks.length > 1)
    const draft = feedback !== null && feedback.isOpen() && feedback.text() !== ''
    if (recorded || draft) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
}

/** The time between frames, for the debug overlay's p99, and the game's own work in each. */
const frameGaps = new FrameWindow()
const frameWork = new FrameWindow()
/** Test seam: extra milliseconds every frame burns, so the browser check can prove it sees a slow one. */
let slowFrameMs = 0

function frameStats(frameMs: number, steps: number) {
  frameGaps.push(frameMs)
  const { meanMs, p99Ms } = frameGaps.summary()
  return { fps: meanMs > 0 ? 1000 / meanMs : 0, frameMs, frameP99Ms: p99Ms, steps }
}

/**
 * The overlay's view of the world, pushed from both the frame loop and the browser check's `step`
 * seam — a seam run never yields a frame, so without this the readout would lag a scripted play by
 * however many steps it took between animation frames.
 */
function pushOverlay(stats: { fps: number; frameMs: number; frameP99Ms: number; steps: number }): void {
  const oldest = sim.field.echoes.reduce((min, e) => Math.min(min, e.life), Number.POSITIVE_INFINITY)
  overlay.update({
    ...stats,
    x: sim.player.x,
    y: sim.player.y,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    power: sim.power,
    meter: sim.player.meter,
    echoes: sim.field.echoes.length,
    charge: sim.field.airCharges,
    life: Number.isFinite(oldest) ? oldest : 0,
    level: currentLevel,
    lead,
    checkpoint: {
      exists: sim.checkpoint !== null,
      claimed:
        sim.checkpoint !== null &&
        sim.respawn.x === sim.checkpoint.x &&
        sim.respawn.y === sim.checkpoint.y,
    },
    // A finished run outranks the death pop: the flag is reached, the tally is up, and reporting
    // DEAD there would send a bug report after the wrong state.
    runState: sim.goalReached ? 'clear' : juice.dying() ? 'dead' : 'playing',
  })
}

let last = performance.now()
/** The first animation frame's gap carries the page load, not the game; it is never a slow-frame mark. */
let firstFrame = true

function frame(now: number): void {
  const workStart = performance.now()
  let elapsed = (now - last) / 1000
  const frameMs = elapsed * 1000
  last = now
  const skippedAfterHidden = skipVisibleFrame
  // The first frame after a hidden tab advances nothing, whatever timestamp it carries: the hidden
  // time is not play time for the run, the previews or the credits' clock. The credits' wall clock
  // resumes on this first drawn frame, leaving out the hidden time and any gap before the draw.
  if (skipVisibleFrame) {
    skipVisibleFrame = false
    elapsed = 0
    if (hiddenAt !== null) {
      const hiddenMs = now - hiddenAt
      clockEndingStartMs = Math.min(clockEndingStartMs + hiddenMs, now)
      // The loss's own clock moves along with the hidden time, so a tab hidden during a loss does not
      // count twice and RELOAD THE PAGE does not show at once on return.
      if (graphicsLost) graphicsLostAt = Math.min(graphicsLostAt + hiddenMs, now)
      hiddenAt = null
    }
  }
  const first = firstFrame
  if (firstFrame) firstFrame = false
  // A slow frame is a real-time mark in the session log; the recorder caps how many it keeps. The
  // first frame and the one skipped after a hidden tab are not slow frames: the skipped frame's
  // elapsed time is the whole hidden span, which the `visible` mark already carries as `gapMs`.
  if (sessionLog !== null && isSlowFrame(frameMs, { firstFrame: first, skippedAfterHidden })) {
    sessionLog.slowFrame(frameMs, logPlace())
  }
  // The SAVE LOG button is shown during play, in the pause menu and on the results screen, only
  // while a session log is recording.
  saveLogButton?.setVisible(sessionLog !== null && (screen === 'level' || screen === 'pause' || screen === 'results'))

  // The browser can take the graphics memory away: every pre-drawn picture comes back blank. The game
  // waits, with no step and no half picture, until the screen's pictures are painted again.
  const lostCount = artLostCount()
  // A picture restored off screen lowers what was acknowledged, so a later loss counts as new.
  if (lostCount < acknowledgedLost) acknowledgedLost = lostCount
  if (lostCount > acknowledgedLost && !graphicsLost) {
    graphicsLost = true
    graphicsLostAt = now
    recoveryAttemptAt = -1
    graphicsLostSnapshot = snapshot()
    releaseAll()
  }

  let steps = 0
  if (!isHalted() && !controls.visible()) {
    steps = stepper.advance(elapsed, () => {
      // Hit-stop and the death pop hold the world still for a few fixed steps. A press made
      // meanwhile stays latched and lands on the first step after the hold.
      if (juice.holding()) {
        oxHoldTick(juice, sim.boss)
        prevX = sim.player.x
        prevY = sim.player.y
        worldHeld = true
        heldSteps += 1
        return
      }
      advance(readInput())
      // An edge is consumed by the first fixed step that sees it.
      edge.jump = false
      edge.echo = false
      echoQueuedInHold = false
      edge.jumpShared = false
      tick += 1
    })
  }

  // The Clockmaker's ending runs on its own clock: the tick slows to one last beat, a short silence,
  // then its music; when the credits have run out it returns to the map by itself.
  if (screen === 'clockending' && !graphicsLost) {
    const clock = clockEndingClock()
    // Over first: a page that slept through the end must not sound its last beats over the map.
    const over = clockEndingHoldS === null && clockmakerEndingDone(clock)
    while (!over && clockTicksPlayed < CLOCKMAKER_TICK_S.length && clock >= CLOCKMAKER_TICK_S[clockTicksPlayed]) {
      audio.play('clock-tick')
      clockTicksPlayed += 1
    }
    if (!over && !clockLastTickPlayed && clock >= CLOCKMAKER_LAST_TICK_S) {
      clockLastTickPlayed = true
      audio.play('clock-last')
    }
    if (over) finishClockmakerEnding()
  }
  // The music sounds only while the game runs: not paused, not behind the controls card, not frozen,
  // not after the flag. The ending screens carry their own track; every other screen keeps the
  // level's own music, and only a new run rewinds it. The Ferrier's last round has a track of its own.
  const clockEndingMusic = screen === 'clockending' && !graphicsLost && clockEndingClock() >= CLOCKMAKER_MUSIC_START_S
  const musicOn = !controls.visible() && (screen === 'ending' || clockEndingMusic || (screen !== 'clockending' && !isHalted() && !sim.goalReached))
  audio.setMusic(
    musicOn,
    screen === 'ending' ? 'ending' : screen === 'clockending' ? CLOCKMAKER_ENDING_MUSIC : roundTrack(trackOfLevel(currentLevel), sim.boss?.status().phase),
  )
  // A newly highlighted level's music is asked for before it starts. The row changes rarely, so most
  // frames stop at the comparison.
  if (screen === 'tiles' && selected !== askedRow) {
    askedRow = selected
    const level = menuItems()[selected]?.level
    if (level !== undefined) audio.requestTrack(trackOfLevel(level))
  }

  // The sign's hint, once per run.
  if (sim.signSeen && !signShown) {
    signShown = true
    if (showsSignText(currentLevel)) showSignHint()
  }
  updateSignHint(sim)
  // The hint stone's line, up while Pip is near it.
  updateHintStone(sim)
  // The lamp hint's line: the lamp holds its ghost again and Pip has made no progress for 3 s.
  updateLampHint(sim)

  // Record the run once it is finished: the level's best time, and the next node unlocked, through
  // the map's own completion path — so the map reads them on the next frame and a reload keeps them.
  if (sim.goalReached && !recorded) {
    recorded = true
    // Freeze the run's inputs at the flag so the share button replays exactly what was played.
    finishedInputs = runInputs.slice(0, sim.frames)
    const finish = sim.frames / 60
    const durations = sectionDurations(sectionSplits, finish)
    // The deltas describe this run against the best it was trying to beat, so the bests are read
    // before the run's own improved splits are written.
    const previous = sectionBests(save, currentLevel, durations.length)
    const deltas = sectionDeltas(durations, previous)
    const times = medalTimesFor(currentLevel)
    // A practice start earns no medal, in any level.
    const medal = practiceStartRun() || times === null ? undefined : (medalFor(sim.frames, times)?.toUpperCase() ?? null)
    // The level clear with its section times, in the session log's readable events.
    sessionLog?.event({
      kind: 'clear',
      frame: sim.frames,
      x: sim.player.x,
      y: sim.player.y,
      sections: durations.map((seconds, index) => ({ label: `S${index + 1}`, seconds })),
    })
    runSummary = {
      frames: sim.frames,
      medal,
      practiceStart: practiceStartRun(),
      sections: durations.map((seconds, index) => ({
        label: `S${index + 1}`,
        seconds,
        delta: deltas[index] ?? null,
      })),
    }
    // A test room is not a shipped level: it has no place in the save. A practice start is not a run
    // of the level from its own start either, in any level, and the Clockmaker's flag touched without
    // his fight is no clear of his level (his time stands for the win): all three leave the save
    // untouched — no best time, no unlock, no relic, no section bests and no Baron defeat.
    const wonNothing = currentLevel === CLOCKMAKER_LEVEL_ID && !clockmakerBeaten()
    if (!isTestRoomId(currentLevel) && !practiceStartRun() && !wonNothing) {
      // The write merges into the latest stored save, so everything the change needs is captured now,
      // before the lock callback can run against a newer run's state.
      const levelId = currentLevel
      const inputs = finishedInputs
      const warp = sim.rules.warp === true
      const usedAssists = runUsedAssists
      const relicsCollected = sim.relicCoins.collected
      const baronDown = levelId === LEVEL_BARON_ID && sim.boss !== null && sim.boss.defeated()
      // 1-1 stores its best run's inputs beside the best time so a retry can race it as a ghost.
      // An assisted clear still counts as a clear and keeps its best time, but its inputs need the
      // assist state the save does not carry, so a new assisted best drops the stored ghost.
      commitProgress((latest) => {
        let base = latest
        if (levelId === '1-1' && recordLevelBest(latest, levelId, finish) !== latest) {
          if (
            !usedAssists &&
            inputs !== null &&
            inputs.length > 0 &&
            inputs.length <= MAX_BEST_RUN_FRAMES
          ) {
            base = recordBestRun(base, levelId, finish, encodeInputs(inputs, warp))
          } else {
            base = clearBestRun(base, levelId)
          }
        }
        // One write carries the improved section bests, the level best/unlock, the run's Relic Coins,
        // the best run's inputs (1-1 only), and the Baron's defeat. The time in 5-B is the finished game.
        let next = completeLevel(
          recordRelics(recordSectionBests(base, levelId, durations), levelId, relicsCollected),
          levelId,
          finish,
        )
        // Other worlds' bosses are not the Baron: only his fall opens what he opens.
        if (baronDown) next = recordBaronDefeated(next)
        return next
      })
      // Start validating the next BEST ghost while the results screen is up; the next attempt waits
      // at tick 0 until the replay is validated or rejected.
      if (levelId === '1-1') refreshGhostViews()
    } else if (bonusPreview && BONUS_PATH.includes(currentLevel)) {
      // The preview writes nothing: clearing B-1 opens B-2 in memory only, so CONTINUE leads on.
      for (const id of openedBy(currentLevel)) previewOpened.add(id)
    }
  }

  // A secret switch unlocks the secret level the first time Pip touches one, and records the exit on
  // the level that holds the switch — one write carries both, so the map's door and the `1-S` unlock
  // can never disagree. The sim latches the touch for the rest of the run; this records it once per
  // run, so the latch is not committed on every later frame.
  if (sim.secretSwitchTouched && !secretSwitchRecorded) {
    secretSwitchRecorded = true
    // A practice start's switch touch is practice too: no secret exit and no 1-S unlock.
    if (!practiceStartRun()) {
      const levelId = currentLevel
      commitProgress((latest) => unlockSecretLevel(recordFoundExit(latest, levelId)))
    }
  }

  // The flag hands the run to the results screen, which carries the time and the best time. A
  // world's last level hands it to the ending instead, which returns to the map. A looping run
  // (`?loop=1`) restarts from there; the default one-shot run stays on the screen.
  const fistsEndingRunning =
    sim.boss !== null && sim.boss.stepEnding !== undefined && fistsEndingStarted && !fistsEndingDone
  if (sim.goalReached && screen === 'level' && !fistsEndingRunning) {
    // The level is cleared: the coin cue and the spent-Echo sign end with it (never left frozen
    // behind the results panel).
    juice.clearOnLevelClear()
    const outcome = clearOutcome(currentLevel)
    if (outcome !== 'clockmaker-ending') show(outcome)
    else if (clockmakerBeaten()) startClockmakerEnding()
    // A debug start behind his last room touches the flag without a fight: an ordinary clear.
    else show('results')
    if (loopAutopilot) scheduleLoopRestart()
  }

  // The tile view runs its focused level live behind the menu. Reconciled every frame, so a focus
  // move cancels the run before it and leaving the view cancels the last. A finished run restarts,
  // so the preview keeps playing instead of freezing on the flag.
  // Only a tile in view plays itself: scrolling the selected row out of the window cancels its run.
  const previewLevel = previewTargetLevel()
  // A locked tile's preview stays the plain arena: a boss fight would show how the boss is beaten
  // before the level is open.
  const previewUnlocked = previewLevel === null || isUnlocked(save, previewLevel.id)
  previewRunner.focus(previewLevel, previewUnlocked)
  if (previewLevel !== null && previewRunner.finished()) {
    previewRunner.focus(null)
    previewRunner.focus(previewLevel, previewUnlocked)
  }
  if (previewLevel === null) previewStepper.reset()
  else if (!graphicsLost) previewStepper.advance(elapsed, () => previewRunner.step())

  // Every boss draws through its own sprite list (`bossSprites`); the status also carries the
  // entrance and the hidden goal the shell reads below.
  const bossStatus = sim.boss === null ? null : sim.boss.status()
  // The level's drawing metadata, resolved the same way for the shell and the live-level lock: the
  // strips, the room pictures, the openings, the beetle fold cue and the camera looks.
  const drawMeta = levelDrawMeta(currentLevel)
  // A level's look holds the view further over than the boss's `keepRight` does, so it lets Pip nearer the edge.
  const lookKeep = bossStatus?.viewRight === undefined ? lookRight(drawMeta.looks, sim.player.x, sim.player.y) : undefined

  // The game waits until the two view canvases and the pictures this screen needs are back. A frame is
  // drawn only when the views are back; a still-lost picture it needs makes the frame incomplete and it
  // is cleared and retried on the next restore — never shown half.
  const viewLost = graphicsLost && anyViewLost()
  const restoreCount = artRestoreCount()
  const recovering = graphicsLost && !viewLost && recoveryAttemptAt !== restoreCount
  const drawing = recovering || !graphicsLost
  if (drawing) {
    if (viewsNeedRestore || recovering) {
      renderer.restoreContexts()
      viewsNeedRestore = false
    }
    beginArtFrame()
    renderer.draw({
    level: currentLevel,
    map,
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
    echoMouths: sim.rules.echoMouths,
    signs: drawMeta.signs,
    echoFlashF: sim.echoLampFlashF,
    echoRelightF: sim.echoRelightF,
    lampGhost: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampGhost,
    lampGhosts: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampGhosts,
    lampEchoes: roomLamps(sim.rules.echoRooms, sim.echoRoom).length === 0 ? undefined : sim.lampEchoes,
    echoRoom: sim.echoRoom,
    checkpoints: sim.checkpoints,
    gateCues: sim.rules.gateCues,
    returnPuff: drawMeta.returnPuff,
    glassCases: drawMeta.glassCases,
    roomPictures: drawMeta.roomPictures,
    holeLamps: drawMeta.holeLamps,
    sawWarningOutline: drawMeta.sawWarningOutline,
    cableEdge: drawMeta.cableEdge,
    openings: drawMeta.openings,
    throwStrips: drawMeta.throwStrips,
    lureCue: drawMeta.lureCue,
    launchStrips: drawMeta.launchStrips,
    jumpStrips: drawMeta.jumpStrips,
    beetleFold: drawMeta.beetleFold,
    gazeDeckOnly: drawMeta.gazeDeckOnly,
    doorRattle: drawMeta.doorRattle,
    gateFlashOnPress: drawMeta.gateFlashOnPress,
    echoSpeedLines: drawMeta.echoSpeedLines,
    chaserFlash: (enemy) => chaserFlashAt(chaserFlashes, enemy),
    lampFly:
      lampFly === null
        ? undefined
        : { fromX: lampFly.fromX, fromY: lampFly.fromY, toX: lampFly.toX, toY: lampFly.toY, t: lampFly.frames / 24 },
    lampTake: lampTake === null ? undefined : { room: lampTake.room, t: lampTake.frames / TAKE_F },
    echoMiss:
      echoMissState.echoMiss === null
        ? undefined
        : { x: echoMissState.echoMiss.x, y: echoMissState.echoMiss.y, t: echoMissState.echoMiss.frames / ECHO_MISS_F },
    bobPass:
      sim.pendulumPassF > 0
        ? {
            x: sim.pendulumPassX,
            y: sim.pendulumPassY,
            dir: sim.pendulumPassDir,
            t: (PENDULUM_PASS_F - sim.pendulumPassF) / PENDULUM_PASS_F,
          }
        : undefined,
    lampHint: sim.lampHint,
    timedDoors: sim.timedDoors,
    keeperClock: bossStatus?.keeperClock,
    keeperLook: bossStatus?.keeperLook,
    walls: sim.walls,
    enemies: sim.enemies.enemies,
    mushrooms: sim.powers.mushrooms,
    switches: sim.switches,
    nimbus: sim.nimbus,
    props: sim.props,
    cargo: sim.cargo.cargo,
    relicCoins: sim.relicCoins,
    // The save's Relic Coin count for this level, normalised by the one shared rule (completion.ts),
    // so the coin cue, the clear panel and the level selection count the same coins.
    relicFound: (() => {
      const level = findLevel(currentLevel)
      return level === undefined ? 0 : relicCountWithRun(save, level).found
    })(),
    frames: sim.frames,
    fanClock: bossStatus?.fanClock,
    beltsFlipped: bossStatus?.ox?.beltsFlipped,
    beltsStopped: bossStatus?.ox?.beltsStopped,
    ox: oxDrawView(oxFlash, bossStatus),
    clockmaker: bossStatus?.clockmaker,
    pendulumFrame: sim.boss?.pendulumClock?.frame,
    ghosts: ghostViews,
    usedBlocks: sim.usedBlocks,
    paused: isPaused(),
    runSeconds: sim.frames / 60,
    bestSeconds: bestTimeFor(save, currentLevel),
    tick,
    // A seam-driven step has no stepper phase, so it draws the current state rather than blending
    // back towards the previous one.
    alpha: renderAlpha ?? stepper.alpha,
    cargoAlpha: worldHeld ? 1 : (renderAlpha ?? stepper.alpha),
    power: sim.power,
    invuln: sim.invuln,
    checkpointClaimed:
      sim.checkpoint !== null && sim.respawn.x === sim.checkpoint.x && sim.respawn.y === sim.checkpoint.y,
    respawnX: sim.respawn.x,
    superCheckpoint: sim.superCheckpoint,
    secretSwitchDown: sim.secretSwitchTouched,
    // The vault's own grant: 1-S carries `goggles` on its metadata, every other level does not.
    goggles: drawMeta.goggles,
    pose: animator.pose,
    poseFrame: animator.frame,
    facing: animator.facing,
    juice,
    echoKey: controlName(controls.isPad(), settings.bindings, 'echo'),
    runKey: controlName(controls.isPad(), settings.bindings, 'run'),
    jumpKey: controlName(controls.isPad(), settings.bindings, 'jump'),
    // A pad's stick and D-pad have no name the picture font can write; the way itself is the key.
    leftKey: controls.isPad() ? '<' : keyName(settings.bindings.left[0]),
    rightKey: controls.isPad() ? '>' : keyName(settings.bindings.right[0]),
    buoysRungAt: harbour?.rungAt,
    gullPlunge: harbour?.plunge ?? undefined,
    gullGuards: sim.rules.gullGuards,
    fixture: fixtureMode ? fixtureSprites : undefined,
    bossSprites: sim.boss?.status().sprites ?? [],
    // The ribbon goes up only from its own frame of the Keeper's entrance (60 to 96); the Baron's is up at once.
    fistsEntrance:
      bossStatus?.entrance === true &&
      (bossStatus.endingKind !== 'keeper' || (bossStatus.entranceFrame ?? 0) >= KEEPER_ENTRANCE_RIBBON_F),
    ribbon: bossStatus?.ribbon,
    bossShows: (bossStatus?.endingFrame ?? -1) >= 0,
    viewAt: bossStatus?.viewAt,
    viewShare: bossStatus?.viewShare,
    hideGoal: sim.boss?.hidesGoal === true,
    keepY: sim.boss?.keepsInView,
    keepRight: bossStatus?.viewRight ?? lookKeep,
    keepTop: lookTop(drawMeta.looks, sim.player.x, sim.player.y),
    keepTopDown: lookTopDown(drawMeta.looks, sim.player.x, sim.player.y),
    keepTopInAir: lookInAir(drawMeta.looks, sim.player.x, sim.player.y),
    keepRightMargin: lookKeep === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
    keepRightHold: lookKeep === undefined ? false : lookHoldMargin(drawMeta.looks, sim.player.x, sim.player.y),
    keepBottomMargin: lookBottomMargin(drawMeta.looks, sim.player.x, sim.player.y),
    dusk: bossStatus?.dusk,
    // The card is a DOM overlay over a canvas panel; the two cannot share the screen without the
    // settings text ghosting through. While the card is up it replaces the menu, and dismissing it
    // brings the screen back unchanged.
    menu: controls.visible() ? null : menuView(),
    preview: previewWorld(previewLevel?.id ?? null),
    cameraStop: cameraStopPending,
  })
    if (recovering) {
      recoveryAttemptAt = artRestoreCount()
      if (artFrameIncomplete()) {
        // A picture this screen needs is still lost: clear the half frame and wait for its restore.
        renderer.clearViews()
      } else {
        graphicsLost = false
        graphicsResumeSnapshot = snapshot()
        // Any picture still lost off screen is not needed on this screen: it stays dirty until it is drawn,
        // and only a new loss pauses the game again.
        acknowledgedLost = artLostCount()
        releaseAll()
        // The ending's clock stood still while the picture was missing.
        clockEndingStartMs = Math.min(clockEndingStartMs + (now - graphicsLostAt), now)
        // The repaint time is not play time: the next frame starts from now, not from the restore's start.
        last = performance.now()
      }
    } else if (artFrameIncomplete()) {
      // A picture this frame needs is still lost (it was off screen when the loss happened): pause at once,
      // clear the half frame, and retry on the next restore.
      graphicsLost = true
      graphicsLostAt = now
      recoveryAttemptAt = artRestoreCount()
      graphicsLostSnapshot = snapshot()
      releaseAll()
      renderer.clearViews()
    }
  }
  cameraStopPending = false
  placeSignHint(sim)
  if (graphicsLost) {
    if (now - graphicsLostAt >= 10000) showGraphicsPauseLine(GRAPHICS_RELOAD_TEXT)
    else if (now - graphicsLostAt >= 500) showGraphicsPauseLine(GRAPHICS_PAUSE_TEXT)
  } else hideGraphicsPauseLine()

  pushOverlay(frameStats(frameMs, steps))

  if (slowFrameMs > 0) {
    const until = performance.now() + slowFrameMs
    while (performance.now() < until);
  }
  frameWork.push(performance.now() - workStart)

  requestAnimationFrame(frame)
}

requestAnimationFrame(frame)

// The first AudioContext of a page is slow to create (a few hundred ms on a loaded laptop). Create it
// once the first picture is on screen, so the picture is not late and the first key, click or tap only
// resumes the context. A gesture before this runs prepares it in the handler instead.
requestAnimationFrame(() => setTimeout(() => audio.prepare(), 0))

function snapshot() {
  return {
    x: sim.player.x,
    y: sim.player.y,
    vx: sim.player.vx,
    vy: sim.player.vy,
    grounded: sim.player.grounded,
    meter: sim.player.meter,
    echoes: sim.field.echoes.length,
    airCharges: sim.field.airCharges,
    enemies: sim.enemies.enemies.length,
    power: sim.power,
    invuln: sim.invuln,
    mushrooms: sim.powers.mushrooms.length,
    combo: sim.combo,
    score: sim.score,
    frames: sim.frames,
    deaths: sim.deaths,
    /** World 5's Echo limit: Echoes left in this room, the room's limit, and rooms restarted spent. */
    echoesLeft:
      sim.rules.echoLimit !== undefined || sim.rules.echoRooms !== undefined ? sim.echoesLeft : null,
    echoLimit:
      sim.rules.echoLimit !== undefined
        ? sim.rules.echoLimit
        : (roomEchoLimit(sim.rules.echoRooms, sim.echoRoom) ?? null),
    echoRoom: sim.echoRoom,
    lampGhost: sim.lampGhost,
    lampGhosts: sim.lampGhosts,
    roomRestarts: sim.roomRestarts,
    signSeen: sim.signSeen,
    goalReached: sim.goalReached,
    /** Relic Coins collected this run, so the browser check can compare them with the save. */
    relics: sim.relicCoins.collected,
    /** The pose being drawn, so the browser check can assert what Pip looks like. */
    pose: animator.pose,
    poseFrame: animator.frame,
    /** Frames left on the air-touch cue, and where it is drawn: the browser check reads the cue. */
    pendulumPassF: sim.pendulumPassF,
    pendulumPassX: sim.pendulumPassX,
    pendulumPassY: sim.pendulumPassY,
  }
}

/**
 * Test seam. The browser check drives the same `stepSim` the frame loop uses, one fixed step at a
 * time, so the playthrough does not depend on frame timing.
 *
 * It is deliberately present in the production bundle: the check runs against the built `vite
 * preview` output, where a dev-only gate would make it unreachable. It is inert unless called.
 */
interface EchoSkyRunTestApi {
  readonly echoAtX: number | null
  readonly palette: Record<keyof typeof PALETTE, string>
  pause(): void
  resume(): void
  reset(): void
  /** End a boss's entrance at once, as any key does: a script that expects the fight at frame 0 skips it. */
  skipEntrance(): void
  /** The screen that is up. Only `level` steps the simulation. */
  screen(): GameScreen
  /** Where the rows of the menu were drawn last, in the picture's pixels, and on which screen. */
  menuRows(): { screen: GameScreen; rows: readonly RowBox[] }
  /** The menu on screen: its rows, the selected index, and which tile rows are locked. Null while the level plays. */
  menu(): { screen: GameScreen; index: number; items: string[]; locked: boolean[] } | null
  /**
   * The settings the game has applied right now: the running sim's assists, the step pace and reduced
   * motion. A setting changed on the settings screen is read back here from the level it is playing.
   */
  appliedSettings(): { speed: number; invincible: boolean; longEcho: boolean; recharge: boolean; reducedMotion: boolean }
  /** The still preview the tile view is showing: its focused level and whether a frame is cached. */
  preview(): { level: string | null; ready: boolean }
  /** The bonus map area's step arrow as drawn last frame, or null: its direction and clickable box. */
  mapStep(): { dir: 'in' | 'out'; x: number; y: number; w: number; h: number } | null
  /** Pip's box in the live preview, in view pixels, or null when no live run is drawn. */
  previewPipBox(): { x: number; y: number; w: number; h: number } | null
  /** The tile view's scroll signs and its title and hint boxes, for the browser check's clearance. */
  scrollSigns(): {
    up: readonly { x: number; y: number; w: number; h: number }[]
    down: { x: number; y: number; w: number; h: number } | null
    title: { x: number; y: number; w: number; h: number }
    hint: { x: number; y: number; w: number; h: number }
  }
  /**
   * The tile view's live run behind the menu: the level it is playing, how many fixed steps it has
   * taken, and the single-run counters — started, cancelled, and how many runs are active right now.
   */
  previewRun(): {
    level: string | null
    frames: number
    activeRuns: number
    started: number
    cancelled: number
    finished: boolean
  }
  /** The tile view's tiles as drawn: each tile's box, its thumbnail box, and whether it is locked. */
  tileBoxes(): readonly TileRect[]
  /** The tile view's scroll window and offset, for the browser check. */
  tileScroll(): {
    offset: number
    max: number
    viewport: number
    rows: number
    pitch: number
    selectedRow: number
    selectedVisible: boolean
  }
  /** Go to a screen the way a player would, without the sound — the screenshot tool's shortcut. */
  openScreen(name: GameScreen): void
  step(input: Partial<SimInput>): ReturnType<typeof snapshot>
  /** The scripted route of the level being played as per-frame inputs, empty when it has none, for the browser playthrough's deterministic clear. */
  routeInputs(): readonly SimInput[]
  state(): ReturnType<typeof snapshot>
  /** The live Echoes' boxes, in level px (a test driver's read of the ghost's place). */
  echoBoxes(): readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly life: number; readonly pendulumSide: number | null }[]
  /** Set Pip's power tier directly (the grown start the room tests use; no player input does this). */
  setPower(power: 'small' | 'super'): void
  /**
   * The fight's live state, or null on a level with no boss. Every field advances with the fixed
   * step, so a check that reads it twice and sees identical values is looking at a stalled sim.
   */
  boss(): BossStatus | null
  /**
   * Play the fight to its last hit with the scripted player through the real step, so a check can
   * assert the ending the game shows without playing the fight frame by frame.
   */
  winBoss(): boolean
  /**
   * Win the Prism Keeper's fight through the real step with the scripted `KeeperPlayer`, skipping the
   * entrance first. Returns true only when the sim's goal is reached and the Keeper is defeated.
   */
  winKeeper(): boolean
  /**
   * The level's doors in level order, so a check can assert a door's own state rather than infer it
   * from the aggregate `echo-door` cue, which is one count across every door in the level.
   */
  doors(): { x: number; w: number; open: boolean; latched: boolean; latches: boolean }[]
  /** The controls card, so the browser check asserts its labels and its dismissal. */
  controls(): { visible: boolean; pad: boolean; labels: string[] }
  showControls(): void
  hideControls(): void
  /** True while the sign's hint overlay is on screen. */
  hintShown(): boolean
  autopilot(echoAtX: number | null, echoUsed: boolean): AutopilotDecision
  lipMissingAt(x: number): boolean
  /** True when a solid tile sits at Pip's body height just ahead — the climb's jump trigger. */
  wallAheadAt(): boolean
  enemyXs(): number[]
  spawnX(): number
  /** The pad the shell sees, and how many keys it is holding. */
  pad(): { id: string | null; held: number }
  /** The recorded deaths, or `null` when `?record=1` is absent — the browser check's read of the recorder. */
  deaths(): readonly DeathEvent[] | null
  /** The whole-session log, or `null` when `?track=1` / `?record=1` is absent — the browser check's read of the recorder. */
  sessionLog(): { frames: number; events: number } | null
  /** The debug overlay's state: visibility, each field's rendered value, and the last spawn URL. */
  debug(): { visible: boolean; fields: Record<string, string>; spawnUrl: string | null }
  paused(): boolean
  /** True while `?freeze=1` holds the simulation — the screenshot tool's own still-frame check. */
  frozen(): boolean
  /**
   * The pictures drawn in advance and kept (art-store): how many, how much memory, which still wait to
   * be painted after a graphics reset, and whether the plain pause line is up.
   */
  graphics(): ReturnType<typeof artStoreStats> & { pauseLine: boolean; pauseLineText: string | null }
  /** The automatic test's way to produce a graphics reset where no graphics card can lose its context. */
  forceGraphicsLoss(): void
  forceGraphicsRestore(): void
  /** The run's state at the moment the picture was lost and at the moment it was back. */
  graphicsResume(): { lost: ReturnType<typeof snapshot> | null; resumed: ReturnType<typeof snapshot> | null }
  /**
   * Every live picture is painted again from its recipe and compared with its current pixels: the check
   * for pictures first shown later, which a start-view digest never covers.
   */
  verifyPictures(): ReturnType<typeof verifyAllPictures>
  /**
   * The recent window: the time between frames, and under `work` the time the game itself spent in
   * each. The browser check holds `work` to the budget, `make frame-check` both.
   */
  frameTimings(): FrameTimings
  /** Make every frame burn this many extra milliseconds; `0` ends it. */
  slowFrames(ms: number): void
  /**
   * Empty the frame-time window. A check that opens a screen after resuming a run otherwise measures
   * the resume's own stall: the window is 120 frames and a slow runner still carries the stall two
   * seconds later, so the reading is of the run, not of the screen under test.
   */
  resetFrameTimings(): void
  /** Turn a seam pause into a freeze: the sim stays still and no PAUSED plate is drawn (screenshots). */
  hold(): void
  /** Play every new world-1 entity's sound once — the fixture scene's trigger for the trace check. */
  fixtureSounds(): void
  /** The juice the loop is running: holds, shake, and fixed steps held so far. */
  juice(): {
    hitStop: number
    deathHold: number
    shake: number
    shakeX: number
    shakeY: number
    heldSteps: number
    sx: number
    sy: number
    dust: number
    /** Frames left on the refusal cue — nonzero means the "JUMP THEN C" bubble is up. */
    refusedCue: number
  }
  /** Opaque pixels per parallax layer above and below the haze line. */
  layers(): { name: string; above: number; below: number }[]
  /** The level's tile rows, for the seam and gap probes. */
  tiles(): readonly string[]
  /** The timed doors this frame: their boxes, whether open, and whether a switch starts them. */
  timedDoors(): { x: number; y: number; open: boolean; switched: boolean }[]
  /** The moving walls this frame: their left edge, their track and their box. */
  walls(): { x: number; minX: number; maxX: number; y: number; w: number; h: number }[]
  /** The overlay panel (tally or pause) on the play canvas, or null when none is up. */
  overlayBox(): { x: number; y: number; w: number; h: number } | null
  /** The inks the overlay panel may contain: panel, rim and the font's colours. */
  overlayInks(): string[]
  /** The lines the overlay panel drew on the last frame. */
  overlayLines(): string[]
  /** The current level's medal thresholds, or null when it has no calibrated table. */
  medalTimes(): { author: number; gold: number; silver: number; bronze: number } | null
  /** The finished run's results as the results screen shows them, or null before a run reaches the flag. */
  results(): {
    frames: number
    medal: string | null
    sections: { label: string; seconds: number; delta: number | null }[]
  } | null
  /** The ghosts racing the level: each one's name tag, its frame count, and its x and y at the current frame. */
  ghosts(): { label: string; frames: number; x: number | null; y: number | null }[]
  /** The challenge the page loaded and whether it verified, or null when the URL carried none. */
  challenge(): { level: string; frames: number; inputs: string; valid: boolean } | null
  /** The last challenge URL the results SHARE button produced. */
  shareUrl(): string | null
  /** The camera's integer scroll, for the flicker probe. */
  cameraX(): number
  /** The camera's integer vertical scroll, for the flicker probe. */
  cameraY(): number
  /** The camera the current canvas was drawn at — race-free reference for the flicker probe. */
  drawnCameraX(): number
  /** The vertical camera the current canvas was drawn at. */
  drawnCameraY(): number
  /** The sky gradient's colour at a screen row — what a gap must show. */
  skyAt(y: number): [number, number, number]
  /** World boxes of what the readability check measures: Pip, the ground under him, enemies, ? blocks, Echoes and their rings. */
  elements(): { name: string; x: number; y: number; w: number; h: number }[]
  /**
   * The refusal cue as drawn: its text, whether it is active, and its world box. Null when none is
   * up. The browser check proves a grounded press raises it and a mid-air press does not.
   */
  refusalCue(): { text: string; active: boolean; x: number; y: number; w: number; h: number } | null
  /** The flag-growth bubble as drawn: its text, whether it is active, and its world box. Null when none is up. */
  grewCue(): { text: string; active: boolean; x: number; y: number; w: number; h: number } | null
  /** The SECRET LEVEL FOUND bubble as drawn: its text, whether it is active, and its world box. Null when none is up. */
  secretCue(): { text: string; active: boolean; x: number; y: number; w: number; h: number } | null
  /** The Nimbus glide hint as drawn: its text, whether it is active, and its world box. Null when none is up. */
  nimbusCue(): { text: string; active: boolean; x: number; y: number; w: number; h: number } | null
  /** The sign of an Echo a wall refused: where the Echo would have stood and the parts in the wall. Null when none is up. */
  wallSign(): { left: number; box: { x: number; y: number; w: number; h: number }; parts: { x: number; y: number; w: number; h: number }[] } | null
  /** World 3: true while a warp is available. The rope is drawn on exactly this predicate. */
  tetherVisible(): boolean
  /** The warp as it looks now: the rope, how tight it is, the trip's age (-1 when none) and the hint. */
  warp(): { rope: boolean; tension: number; fraying: boolean; trip: number; hint: string | null }
  /**
   * The sound engine as the browser check sees it: lock state, the `?audiolog=1` trace, the volumes
   * the settings hold and the gains the audio graph holds, the bus levels read before the volume,
   * the music position, and the pause panel's volume rows.
   */
  audio(): {
    state: string
    unlocked: boolean
    ready: boolean
    log: { t: number; event: string; recipe: string; played: boolean }[] | null
    volumes: { music: number; effects: number }
    gains: { music: number; effects: number } | null
    levels: { music: number; effects: number }
    musicTime: number
    /** The music tracks started since the page loaded, in order. Filled with `?audiolog=1` only. */
    tracksStarted: string[]
    menu: { open: boolean; row: string }
  }
  /**
   * The Clockmaker's ending, while its screen is up: its clock in seconds, the picture drawn last
   * frame, its total length and the seconds its skip guard ignores keys. Null on every other screen.
   */
  ending(): { clock: number; picture: number; total: number; ignoreSkip: number } | null
  /**
   * Begin The Clockmaker's ending now through the shell's own start path (the debug start's path):
   * starts the clock at once and leaves the save alone, so the browser check can test the first
   * second's skip guard without a page load racing it. True when the ending screen is now up.
   */
  startEnding(): boolean
  /** Finished marks drawn on the screen last frame (title and level tile), for the browser check. */
  finishedMarks(): number
  /**
   * The whole-level map for one level, as PNG data URLs: the overview and its overlapping section
   * crops. `rendererSha` and `levelRev` are stamped on it — the caller reads both from git, because
   * the page cannot know the revision its own code came from.
   */
  levelMap(
    id: string,
    rendererSha: string,
    levelRev: string,
    overlays?: MapOverlayOptions,
    deaths?: readonly { x: number; y: number; cause: string }[],
  ): {
    cols: number
    rows: number
    overview: string
    crops: { index: number; fromCol: number; toCol: number; png: string }[]
  } | null
}

/** The Keeper's view for the scripted player, read straight off the sim and the field (as the unit tests do). */
function keeperViewOf(sim: SimState, field: KeeperField): KeeperView {
  const s = field.state
  const echoes = sim.field.echoes
  return {
    px: sim.player.x, py: sim.player.y, pw: PLAYER_W, ph: sim.player.h, vx: sim.player.vx, vy: sim.player.vy,
    grounded: sim.player.grounded, frames: sim.frames, echoes: echoes.length,
    echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1,
    phase: s.phase, dir: s.dir, bodyX: s.bodyX, wallX: s.wallX, wallOn: s.wallOn, domeX: keeperDomeCenterX(s),
    domeLit: keeperDomeLit(s), shardsUp: keeperShardsUp(s), strikeAnnounce: keeperStrikeAnnounce(s), hits: s.hitsLanded,
    round: s.round, shutterLeft: keeperShutterLeft(s),
    ringX: s.ringX, ringOn: s.ringOn, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
  }
}

const api: EchoSkyRunTestApi = {
  echoAtX: null,
  /** The colours of the level being played — the browser check reads these, not the base table. */
  get palette(): Record<keyof typeof PALETTE, string> {
    const ink = paletteFor(currentLevel)
    return {
      sky: skyFor(currentLevel).top,
      ground: ink.earth,
      groundTop: ink.grass,
      pip: ink.fur,
      echoFill: ink.echo,
      echoOutline: ink.echoEdge,
    }
  },
  pause() {
    screen = 'pause'
    selected = 0
    renderAlpha = 1
  },
  resume() {
    screen = 'level'
    frozen = false
    seamHalted = false
    tabHidden = false
    renderAlpha = null
  },
  reset() {
    resetGame()
    screen = 'level'
    selected = 0
    renderAlpha = null
  },
  skipEntrance() {
    sim.boss?.entranceStep?.(true)
    sessionLog?.mark('entrance-skip', logPlace())
  },
  screen: () => screen,
  ending: () => {
    if (screen !== 'clockending') return null
    return { clock: clockEndingClock(), picture: renderer.endingPicture, total: CLOCKMAKER_ENDING_TOTAL_S, ignoreSkip: CLOCKMAKER_ENDING_IGNORE_SKIP_S }
  },
  startEnding: () => {
    startClockmakerEnding()
    return screen === 'clockending'
  },
  finishedMarks: () => renderer.finishedMarks,
  menu: () => {
    if (screen === 'level') return null
    const items = menuItems()
    return {
      screen,
      index: selected,
      items: items.map((item) => item.label),
      locked: items.map((item) => item.locked === true),
    }
  },
  appliedSettings: () => ({
    speed: Math.round(stepper.pace * 100),
    invincible: sim.assists.invincible,
    longEcho: sim.assists.longEcho,
    recharge: sim.assists.recharge,
    reducedMotion: settings.reducedMotion,
  }),
  preview: () => renderer.previewInfo(),
  previewPipBox: () => renderer.previewPipBox(),
  scrollSigns: () => renderer.scrollSigns(),
  previewRun: () => {
    const run = previewRunner.current()
    return {
      level: run?.levelId ?? null,
      frames: run?.sim.frames ?? 0,
      activeRuns: previewRunner.activeRuns(),
      started: previewRunner.started,
      cancelled: previewRunner.cancelled,
      finished: previewRunner.finished(),
    }
  },
  tileBoxes: () => renderer.tileBoxes(),
  mapStep: () => renderer.mapStep,
  tileScroll: () => {
    const rows = tileScreenRows()
    const viewport = tileViewportHeight(rows.length)
    const max = Math.max(0, rows.length * TILE_ROW_PITCH - viewport)
    // The fixed SETTINGS row is no grid row: no tile row is selected while it has the focus.
    const selectedRow = settingsRowSelected() ? -1 : rowOfIndex(rows, selected)
    return {
      offset: tileScroll,
      max,
      viewport,
      rows: rows.length,
      pitch: TILE_ROW_PITCH,
      selectedRow,
      selectedVisible: selectedRow >= 0 && tileRowInView(selectedRow, viewport, tileScroll),
    }
  },
  menuRows: () => renderer.menuRows,
  openScreen(name) {
    resetGame()
    screen = name
    selected = 0
    tileScroll = 0
    // A direct screen jump has no origin: no stale settings origin or return tile from an earlier visit.
    settingsFrom = null
    tileReturnLevel = null
    if (name === 'tiles') {
      rememberTileSelection()
      followTileSelection()
    }
    seamHalted = false
    frozen = false
    renderAlpha = null
  },
  step(input) {
    // Take over the simulation: a seam step must not race the live frame loop. It goes through the
    // same advance() as the loop, so the pose and the juice follow — but never holds: a seam step is
    // always exactly one simulation step.
    seamHalted = true
    renderAlpha = 1
    advance({
      left: false,
      right: false,
      jump: false,
      jumpPressed: false,
      sprint: false,
      echoPressed: false,
      ...input,
    })
    tick += 1
    // The overlay repaints on the frame loop, which a seam run never reaches between steps.
    pushOverlay(frameStats(0, 1))
    return snapshot()
  },
  routeInputs: () => levelRouteFor(currentLevel)?.inputs() ?? [],
  state: snapshot,
  echoBoxes: () => sim.field.echoes.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h, life: e.life, pendulumSide: e.pendulumSide ?? null })),
  setPower: (power) => {
    setTier(sim, power)
    sessionLog?.mark('power', logPlace(), { power })
  },
  boss: () => (sim.boss === null ? null : sim.boss.status()),
  /**
   * Win the FISTS fight through the real step with the scripted player, skipping the entrance. The
   * sixth hit sets `goalReached` in the step and `advance` starts the short clear ending; the frame
   * loop then plays his fall and shows the ending. A test seam: the browser check cannot play the
   * fight frame by frame.
   */
  winBoss: () => {
    const boss = sim.boss
    if (boss === null || boss.beginEnding === undefined) return false
    boss.entranceStep?.(true)
    if (boss.status().ox !== undefined) {
      // The ox: the scripted player wins his three rounds through the same step.
      const player = oxPlayer(sim, { react: 36, air: 14, fight: true, limit: 6000 })
      for (let f = 0; f < 6000 && !sim.goalReached; f++) advance(player())
      return sim.goalReached && boss.defeated()
    }
    if (boss.status().cue === undefined) {
      const field = boss as FistsField
      const autopilot = createFistsAutopilot(sim, field)
      while (!autopilot.done && !sim.goalReached) advance(autopilot.next())
      return sim.goalReached && field.defeated()
    }
    // The ferry: the careful player wins her three rounds through the same step.
    const player = carefulPlayer(sim)
    for (let f = 0; f < 6000 && !sim.goalReached; f++) advance(player())
    return sim.goalReached && boss.defeated()
  },
  /**
   * Win the Prism Keeper's three rounds through the real step with the scripted player, skipping the
   * entrance. The winning hit sets `goalReached`; the frame loop then plays his end scene (keys keep
   * controlling Pip, so it is not skipped) and only after it shows the results screen.
   */
  winKeeper: () => {
    const boss = sim.boss
    if (boss === null || boss.status().endingKind !== 'keeper') return false
    boss.entranceStep?.(true)
    const field = boss as KeeperField
    const player = new KeeperPlayer(36, true)
    let held = 0
    for (let f = 0; f < 6000 && !sim.goalReached; f++) {
      const keys = player.next(keeperViewOf(sim, field))
      held = keys.echoHeld ? held + 1 : 0
      advance({ ...keys, echoHeldF: held })
    }
    return sim.goalReached && field.defeated()
  },
  doors: () =>
    sim.switches.doors.map((door) => ({
      x: door.x,
      w: door.w,
      open: door.open,
      latched: door.latched,
      latches: door.latches,
    })),
  controls: () => ({
    visible: controls.visible(),
    pad: controls.isPad(),
    labels: Array.from(document.querySelectorAll('#controls-card dt')).map((el) => el.textContent ?? ''),
    /** Action → key text, so a check can assert what the card actually tells the player. */
    rows: Array.from(document.querySelectorAll('#controls-card dt')).map((dt) => [
      dt.textContent ?? '',
      dt.nextElementSibling?.textContent ?? '',
    ]),
  }),
  showControls: () => {
    controls.show()
    logHelp()
  },
  hideControls: () => controls.hide(),
  /** The sign's hint is a transient overlay, so the check asserts its presence, not its text. */
  hintShown: () => document.getElementById('echo-hint') !== null,
  /**
   * The toolkit autopilot's decision for the next step — the same function the vitest runs call. A
   * level whose route needs more than "run right and jump" (the old 1-3's windmill is boarded and ridden) is
   * driven in the browser with this, so the browser check and the toolkit cannot drift apart.
   */
  autopilot: (echoAtX: number | null, echoUsed: boolean) => ({ ...autopilotDecision(sim, echoAtX, echoUsed) }),
  /** True when the floor under Pip's leading edge at `x` is missing — the bot's jump trigger. */
  lipMissingAt: (x: number) => {
    const feetRow = Math.floor((sim.player.y + sim.player.h) / TILE)
    const col = Math.floor((x + 12) / TILE)
    return tileAt(map, col, feetRow) !== '#'
  },
  /**
   * True when a solid tile sits at Pip's body height one tile ahead — the floor rising, the sibling
   * of `lipMissingAt`'s floor falling away. Both are the autopilot's jump triggers, and a climbing
   * level needs this one to be clearable in the browser as well as in vitest.
   */
  wallAheadAt: () => {
    const row = Math.floor((sim.player.y + sim.player.h - 1) / TILE)
    const first = Math.floor((sim.player.x + PLAYER_W) / TILE)
    const last = Math.floor((sim.player.x + PLAYER_W + TILE) / TILE)
    for (let col = first; col <= last; col++) if (isSolid(tileAt(map, col, row))) return true
    return false
  },
  /** Live enemy positions, so the check can jump over them instead of walking into them. */
  enemyXs: () => sim.enemies.enemies.filter((e) => e.mode !== 'carried').map((e) => e.x),  /** Where Pip starts, so a reset assertion compares against the level rather than a literal. */
  spawnX: () => sim.respawn.x,
  pad: () => ({ id: gamepad.id(), held: gamepad.heldCount() }),
  debug: () => ({
    visible: overlay.visible(),
    // The overlay is a canvas, so the field map comes from the overlay itself rather than the DOM.
    fields: { ...overlay.values() },
    spawnUrl: overlay.lastSpawnUrl(),
  }),
  paused: () => isPaused(),
  frozen: () => frozen,
  graphics: () => ({
    ...artStoreStats(),
    pauseLine: graphicsPauseLine !== null,
    pauseLineText: graphicsPauseLine?.textContent ?? null,
  }),
  forceGraphicsLoss: () => forceArtLoss(),
  forceGraphicsRestore: () => forceArtRestore(),
  graphicsResume: () => ({ lost: graphicsLostSnapshot, resumed: graphicsResumeSnapshot }),
  verifyPictures: () => verifyAllPictures(),
  hold() {
    seamHalted = false
    frozen = true
    renderAlpha = 1
  },
  fixtureSounds() {
    for (const event of WORLD1_EVENTS) audio.play(event)
  },
  juice: () => {
    const o = juice.shakeOffset()
    const scale = juice.pipScale()
    return {
      hitStop: juice.hitStop,
      deathHold: juice.deathHold,
      shake: juice.shake,
      shakeX: o.x,
      shakeY: o.y,
      heldSteps,
      sx: scale.sx,
      sy: scale.sy,
      dust: juice.particles.filter((p) => p.active && p.kind === 'dust').length,
      refusedCue: juice.refusedCue,
      secretFlash: juice.secretFlash,
      secretCue: juice.secretCue,
      nimbusCue: juice.nimbusCue,
      coinCue: juice.coinCue,
      liftSpentCue: juice.liftSpentCue,
    }
  },
  layers: () => renderer.layerCoverage(),
  tiles: () => map.tiles,
  timedDoors: () =>
    sim.timedDoors.map((d) => ({ x: d.x, y: d.y, open: timedDoorOpen(d, sim.frames), switched: d.switched === true })),
  walls: () =>
    sim.walls.map((w) => ({ x: movingWallX(w, sim.frames), minX: w.minX, maxX: w.maxX, y: w.y, w: w.w, h: w.h })),
  overlayBox: () => renderer.overlayBox,
  overlayInks: () => [INK.panel, INK.brass, INK.brassLight, INK.cream, INK.echo],
  overlayLines: () => [...renderer.overlayLines],
  medalTimes: () => medalTimesFor(currentLevel),
  results: () =>
    runSummary === null
      ? null
      : {
          frames: runSummary.frames,
          medal: runSummary.medal ?? null,
          sections: runSummary.sections.map((section) => ({ ...section })),
        },
  ghosts: () =>
    (ghostViews ?? []).map((view) => {
      const at = ghostFrameAt(view.trace, sim.frames)
      return { label: view.label, frames: view.trace.frames.length, x: at?.x ?? null, y: at?.y ?? null }
    }),
  challenge: () =>
    challenge === null
      ? null
      : { level: challenge.level, frames: challenge.frames, inputs: challenge.inputs, valid: challengeGhost !== null },
  shareUrl: () => lastChallengeUrl,
  deaths: () => (deathRecorder === null ? null : deathRecorder.events.map((e) => ({ ...e }))),
  sessionLog: () => (sessionLog === null ? null : { frames: sessionLog.frames, events: sessionLog.events.length }),
  cameraX: () => renderer.cameraX,
  cameraY: () => renderer.cameraY,
  drawnCameraX: () => renderer.drawnCameraX,
  drawnCameraY: () => renderer.drawnCameraY,
  elements: () => {
    const out: { name: string; x: number; y: number; w: number; h: number }[] = []
    const p = sim.player
    out.push({ name: 'pip', x: p.x, y: p.y, w: PLAYER_W, h: p.h })
    const feetRow = Math.floor((p.y + p.h) / TILE)
    if (tileAt(map, Math.floor(p.x / TILE), feetRow) === '#') {
      out.push({ name: 'ground', x: Math.floor(p.x / TILE) * TILE - TILE, y: feetRow * TILE, w: 3 * TILE, h: TILE })
    }
    for (const e of sim.enemies.enemies) {
      const name = e.kind === 'gear-goomba' ? 'gear-goomba' : e.mode === 'walk' ? 'steam-turtle' : 'shell'
      out.push({ name, x: e.x, y: e.y, w: e.w, h: e.h })
    }
    for (let row = 0; row < map.rows; row++) {
      for (let col = 0; col < map.cols; col++) {
        if (tileAt(map, col, row) === '?') out.push({ name: 'qblock', x: col * TILE, y: row * TILE, w: TILE, h: TILE })
      }
    }
    for (const e of sim.field.echoes) {
      out.push({ name: 'echo-platform', x: e.x, y: e.y, w: e.w, h: e.h })
      // The ring sits above the ghost: same placement as the renderer, ghost height from Pip's form.
      const ghostH = (sim.power === 'super' ? 28 : 16) + 2
      out.push({ name: 'echo-ring', x: e.x + (e.w - 13) / 2, y: e.y - ghostH + 1 - 14, w: 13, h: 13 })
    }
    for (const s of fixtureMode ? fixtureSprites : []) out.push({ name: s.name, x: s.x, y: s.y, w: s.w, h: s.h })
    // The boss's own boxes, so the readability check measures what it actually draws.
    for (const s of sim.boss?.status().sprites ?? []) out.push({ name: s.name, x: s.x, y: s.y, w: s.w, h: s.h })
    const cue = renderer.refusalCue()
    if (cue !== null) out.push({ name: 'echo-refused-cue', x: cue.x, y: cue.y, w: cue.w, h: cue.h })
    return out
  },
  refusalCue: () => {
    const cue = renderer.refusalCue()
    // The renderer's box is refreshed only by a draw, and a seam run steps without drawing, so the
    // live juice is what the bubble says right now; the box supplies the geometry from the last draw.
    if (juice.refusedCue > 0) {
      return {
        text: juice.refusedText,
        active: true,
        x: cue === null ? 0 : cue.x,
        y: cue === null ? 0 : cue.y,
        w: cue === null ? 0 : cue.w,
        h: cue === null ? 0 : cue.h,
      }
    }
    return cue === null ? null : { ...cue, active: false }
  },
  grewCue: () => {
    const cue = renderer.grewCue()
    if (juice.grewCue > 0) {
      return {
        text: juice.grewText,
        active: true,
        x: cue === null ? 0 : cue.x,
        y: cue === null ? 0 : cue.y,
        w: cue === null ? 0 : cue.w,
        h: cue === null ? 0 : cue.h,
      }
    }
    return cue === null ? null : { ...cue, active: false }
  },
  // A cue is active only when its bubble was really drawn this frame: a queued or expired cue has
  // no box and reads null, never an active cue at the origin.
  secretCue: () => {
    const cue = renderer.secretCue()
    return cue === null ? null : { ...cue, active: true }
  },
  nimbusCue: () => {
    const cue = renderer.nimbusCue()
    return cue === null ? null : { ...cue, active: true }
  },
  wallSign: () =>
    juice.wallSign === null
      ? null
      : { left: juice.wallSignF, box: { ...juice.wallSign.box }, parts: juice.wallSign.parts.map((part) => ({ ...part })) },
  /**
   * World 3: true while a warp is available. The rope is drawn on exactly this predicate, so what
   * the player sees and what the rule allows cannot disagree.
   */
  tetherVisible: () => warpReady(sim),
  warp: () => ({
    rope: warpFx.rope.on,
    tension: warpFx.tension,
    fraying: warpFx.fraying(),
    trip: warpFx.trip.age,
    hint: renderer.warpHint()?.text ?? null,
  }),
  skyAt: (y: number) => skyColourAt(y),
  audio: () => ({
    state: audio.state,
    unlocked: audio.unlocked,
    ready: audio.ready,
    log: audio.log === null ? null : audio.log.map((e) => ({ ...e })),
    volumes: audio.volumes(),
    gains: audio.gains(),
    levels: audio.levels(),
    musicTime: audio.musicTime(),
    tracksStarted: [...audio.tracksStarted],
    menu: { open: screen !== 'level', row: menuItems()[selected]?.id ?? '' },
  }),
  resetFrameTimings: () => {
    frameGaps.reset()
    frameWork.reset()
  },
  frameTimings: () => ({ ...frameGaps.summary(), work: frameWork.summary() }),
  slowFrames: (ms: number) => {
    slowFrameMs = ms
  },
  levelMap: (id, rendererSha, levelRev, overlays, deaths) => {
    // The trace comes from the level's own toolkit profile — the sprint run the toolkit proves clears
    // it, or the level's own route where it has one. A level without a profile (a `test-` room) draws the tiles and overlays that need no run.
    const level = FUN_LEVELS.find((entry) => entry.id === id)
    const data = {
      ...(level === undefined ? {} : { trace: sprintTrace(level.profile, level.inputs) }),
      ...(deaths === undefined ? {} : { deaths }),
    }
    const map = renderLevelMap(id, rendererSha, levelRev, { options: overlays, data })
    if (map === null) return null
    return {
      cols: map.cols,
      rows: map.rows,
      overview: map.overview.toDataURL('image/png'),
      crops: map.crops.map((crop) => ({
        index: crop.window.index,
        fromCol: crop.window.fromCol,
        toCol: crop.window.toCol,
        png: crop.canvas.toDataURL('image/png'),
      })),
    }
  },
}

;(window as unknown as { __echoSkyRun: EchoSkyRunTestApi }).__echoSkyRun = api

// Surface the build label once, so a screenshot or the console shows which commit is live.
console.info(`echo-sky-run ${BUILD_LABEL}`)
