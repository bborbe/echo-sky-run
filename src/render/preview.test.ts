import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'
import { OLD_LEVEL_1_4_ROWS } from '../levels/fixtures/old-level1-4.ts'
import { BUOY_COLS, LEVEL_META, LEVEL_ROWS, MOMENT } from '../levels/level2-1.level.ts'
import { LEVEL_2_1_PROFILE, LEVEL_2_1_ROUTE } from '../levels/level2-1.route.ts'
import { createRouteDriver } from '../levels/scripted-route.ts'
import { TILE } from '../physics/constants.ts'
import { findTile, parseLevel, SPAWN } from '../physics/tilemap.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { Camera, logicalViewWidth, VIEW_H } from './camera.ts'
import {
  focusedLevelId,
  heroCamera,
  heroCropRect,
  previewCamera,
  PreviewCamera,
  previewSource,
  worldStateOf,
} from './preview.ts'
import { stillBackdrop } from './renderer.ts'
import { viewSettles } from './view-rest.ts'

/** A window wide enough to frame a level; the e2e measures the real one. */
const VIEW_W = 768

describe('preview frames', () => {
  for (const level of LEVEL_CATALOGUE) {
    it(`level ${level.id} produces a preview frame from its own data`, () => {
      const source = previewSource(level)
      // The frame's map is the level's own rows, not a hand-drawn image.
      expect(source.map.rows).toBe(level.rows.length)
      expect(source.map.cols).toBeGreaterThan(0)

      // The still is the level's real spawn, and its sim was never stepped.
      const spawn = findTile(source.map, SPAWN)
      expect(spawn).not.toBeNull()
      expect(source.state.player.x).toBe(spawn?.x)
      expect(source.state.player.y).toBe(spawn?.y)
      expect(source.sim.frames).toBe(0)
      expect(source.sim.deaths).toBe(0)

      // The camera framing the opening state is a whole-pixel scroll inside the level.
      const camera = previewCamera(source.map, source.state.player, VIEW_W)
      expect(Number.isInteger(camera.x)).toBe(true)
      expect(Number.isInteger(camera.y)).toBe(true)
      expect(camera.x).toBeGreaterThanOrEqual(0)
      expect(camera.y).toBeGreaterThanOrEqual(0)
      expect(camera.x).toBeLessThanOrEqual(source.map.cols * 16)
      expect(camera.y).toBeLessThanOrEqual(source.map.rows * 16)
    })
  }

  it('a kit level\'s still preview carries its own mill and height, as the live preview does', () => {
    const one = LEVEL_CATALOGUE.find((level) => level.id === '1-1')!
    const kit = stillBackdrop('1-1', previewSource(one))
    expect(kit.mills.length).toBeGreaterThan(0)
    expect(kit.height).toBe(one.rows.length * 16)
    // The old 1-4, under its debug room's id, has no kit.
    const plain = { ...one, id: 'test-old-1-4', rows: OLD_LEVEL_1_4_ROWS }
    expect(stillBackdrop('test-old-1-4', previewSource(plain))).toEqual({ mills: [], height: 0 })
    expect(stillBackdrop(null, null)).toEqual({ mills: [], height: 0 })
  })

  it('the running preview holds still with reduced motion on, as the game itself does', () => {
    const { sim } = previewSource(LEVEL_CATALOGUE.find((level) => level.id === '1-3')!)
    for (const on of [false, true]) expect(worldStateOf(sim, 0, 0, on).juice.reducedMotion).toBe(on)
    // The shell hands it the player's setting; it has no other test than the browser.
    const shell = readFileSync(fileURLToPath(new URL('../main.ts', import.meta.url)), 'utf8')
    expect(shell).toMatch(/return worldStateOf\(run\.sim, run\.prevX, run\.prevY, settings\.reducedMotion, run\.hideGoal\)/)
  })

  it('every catalogue level yields a frame — the catalogue is the only source', () => {
    expect(LEVEL_CATALOGUE.length).toBeGreaterThan(0)
    for (const level of LEVEL_CATALOGUE) {
      expect(previewSource(level).map.cols).toBeGreaterThan(0)
    }
  })

  it('the focused tile decides the preview, so a focus move swaps the level', () => {
    const view = {
      items: [
        { id: 'level' as const, label: '1-1', level: '1-1' },
        { id: 'level' as const, label: '1-2', level: '1-2' },
        { id: 'level' as const, label: '1-3', level: '1-3' },
      ],
      index: 0,
    }
    expect(focusedLevelId(view)).toBe('1-1')
    view.index = 1
    expect(focusedLevelId(view)).toBe('1-2')
    view.index = 2
    expect(focusedLevelId(view)).toBe('1-3')
    expect(focusedLevelId({ items: [], index: 0 })).toBeNull()
  })

  it('the preview module starts no simulation', () => {
    const source = readFileSync(fileURLToPath(new URL('./preview.ts', import.meta.url)), 'utf8')
    // Positive control first: the probe reads the right file and can match a real import, so the
    // absence assertions below mean something.
    expect(source).toMatch(/\bcreateSim\b/)
    expect(source).not.toMatch(/\bstepSim\b/)
    expect(source).not.toMatch(/\bFixedStepper\b/)
  })

  it('frames every level on its declared hero spot, inside the level', () => {
    for (const level of LEVEL_CATALOGUE) {
      const map = parseLevel(level.rows)
      const hero = heroCamera(map, level.hero, VIEW_W)
      expect(Number.isInteger(hero.x)).toBe(true)
      expect(Number.isInteger(hero.y)).toBe(true)
      expect(hero.x).toBeGreaterThanOrEqual(0)
      expect(hero.x).toBeLessThanOrEqual(Math.max(0, map.cols * 16 - VIEW_W))
      expect(hero.y).toBeGreaterThanOrEqual(0)
      expect(hero.y).toBeLessThanOrEqual(Math.max(0, map.rows * 16 - VIEW_H))
    }
  })

  it("frames 1-1 on the Echo gap, which is not where its spawn is", () => {
    const level = LEVEL_CATALOGUE.find((entry) => entry.id === '1-1')
    expect(level).toBeDefined()
    if (level === undefined) return
    const source = previewSource(level)
    const hero = heroCamera(source.map, level.hero, VIEW_W)
    const spawn = previewCamera(source.map, source.state.player, VIEW_W)
    // The hero spot is on screen — the crop's subject — and the spawn framing is a different view.
    expect(level.hero.x).toBeGreaterThanOrEqual(hero.x)
    expect(level.hero.x).toBeLessThanOrEqual(hero.x + VIEW_W)
    expect(hero.x).not.toBe(spawn.x)
  })

  it('centres the tile crop on the hero spot and keeps it inside the still', () => {
    const centred = heroCropRect({ x: 0, y: 0 }, { x: VIEW_W / 2, y: VIEW_H / 2 }, VIEW_W, 160, 84)
    expect(centred).toEqual({ x: VIEW_W / 2 - 80, y: VIEW_H / 2 - 42, w: 160, h: 84 })

    // A spot near the ground line clamps the crop inside the frame rather than reading past it.
    const level = LEVEL_CATALOGUE[0]
    const source = previewSource(level)
    const camera = heroCamera(source.map, level.hero, VIEW_W)
    const crop = heroCropRect({ x: camera.x, y: camera.y }, level.hero, VIEW_W, 160, 84)
    expect(crop.x).toBeGreaterThanOrEqual(0)
    expect(crop.y).toBeGreaterThanOrEqual(0)
    expect(crop.x + crop.w).toBeLessThanOrEqual(VIEW_W)
    expect(crop.y + crop.h).toBeLessThanOrEqual(VIEW_H)
  })
})

describe('the still hides the goal of a level whose boss hides it', () => {
  it('1-B draws no goal pole; 2-B and 4-B keep theirs, as in the game', () => {
    const byId = (id: string) => LEVEL_CATALOGUE.find((level) => level.id === id)!
    expect(previewSource(byId('1-B')).state.hideGoal).toBe(true)
    expect(previewSource(byId('2-B')).state.hideGoal).toBe(false)
    expect(previewSource(byId('4-B')).state.hideGoal).toBe(false)
  })
})

describe("the live preview's camera", () => {
  const viewW = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

  it("shows on every frame of 2-1's careful route the same y as the game's camera, updated the same way", () => {
    const map = parseLevel(LEVEL_ROWS)
    const sim = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_2_1_ROUTE)
    const preview = new PreviewCamera()
    const game = new Camera()
    game.setViewWidth(viewW)
    let frames = 0
    let moved = 0
    let lastY = 0
    for (let f = 0; f < 4000 && !sim.goalReached; f++) {
      const px = sim.player.x
      const py = sim.player.y
      stepSim(sim, driver.input(sim))
      preview.update('2-1', worldStateOf(sim, px, py), viewW, 1)
      const p = sim.player
      game.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1)
      expect(preview.y, `frame ${f}`).toBe(Math.round(game.y))
      if (f > 0 && preview.y !== lastY) moved++
      lastY = preview.y
      frames++
    }
    expect(frames).toBeGreaterThan(1500)
    expect(moved).toBeGreaterThan(0)
  })

  it('stands still on the last ride of 2-1, with the waterline and the buoys in the picture', () => {
    const map = parseLevel(LEVEL_ROWS)
    const sim = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_2_1_ROUTE)
    const preview = new PreviewCamera()
    const seen = { frames: 0, water: 0, buoys: Infinity, step: 0 }
    let lastY = 0
    for (let f = 0; f < 4000 && !sim.goalReached; f++) {
      const px = sim.player.x
      const py = sim.player.y
      stepSim(sim, driver.input(sim))
      preview.update('2-1', worldStateOf(sim, px, py), viewW, 1)
      const p = sim.player
      const before = lastY
      lastY = preview.y
      if (!p.onPlatform || p.x < (MOMENT.edgeCol + 1) * TILE || p.x > MOMENT.landCol * TILE) continue
      if (f > 0) seen.step = Math.max(seen.step, Math.abs(preview.y - before))
      seen.frames++
      if (LEVEL_META.artKit.buoys!.waterY <= preview.y + VIEW_H) seen.water++
      seen.buoys = Math.min(
        seen.buoys,
        BUOY_COLS.filter((c) => c * TILE >= preview.x && (c + 1) * TILE <= preview.x + viewW).length,
      )
    }
    expect(seen.frames).toBeGreaterThan(90)
    expect(seen.water).toBe(seen.frames)
    expect(seen.buoys).toBeGreaterThanOrEqual(2)
    expect(seen.step).toBe(0)
  })

  it('starts anew when another level is focused, when the run starts over, and after the tile view closes', () => {
    const map = parseLevel(LEVEL_ROWS)
    const sim = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_2_1_ROUTE)
    const preview = new PreviewCamera()
    const run = (frames: number): void => {
      for (let f = 0; f < frames && !sim.goalReached; f++) {
        const px = sim.player.x
        const py = sim.player.y
        stepSim(sim, driver.input(sim))
        preview.update('2-1', worldStateOf(sim, px, py), viewW, 1)
      }
    }
    run(120)
    expect(preview.x).toBeGreaterThan(0)

    // The same level's run starts over: its frames go back to 0, on the same map.
    const restart = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
    const restartState = worldStateOf(restart, restart.player.x, restart.player.y)
    preview.update('2-1', restartState, viewW, 1)
    const freshRestart = new PreviewCamera()
    freshRestart.update('2-1', restartState, viewW, 1)
    expect({ x: preview.x, y: preview.y }).toEqual({ x: freshRestart.x, y: freshRestart.y })

    // Another level is focused: the camera starts from the new level's opening framing.
    const one = previewSource(LEVEL_CATALOGUE.find((level) => level.id === '1-1')!)
    const oneState = worldStateOf(one.sim, one.sim.player.x, one.sim.player.y)
    preview.update('1-1', oneState, viewW, 1)
    const freshOne = new PreviewCamera()
    freshOne.update('1-1', oneState, viewW, 1)
    expect({ x: preview.x, y: preview.y }).toEqual({ x: freshOne.x, y: freshOne.y })

    // The tile view closes and opens again: the next preview starts the camera over.
    const routeRun = (closeAt: number | null): { ys: number[]; closedY: number | null } => {
      const s = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
      const d = createRouteDriver(LEVEL_2_1_ROUTE)
      const cam = new PreviewCamera()
      const ys: number[] = []
      let closedY: number | null = null
      for (let f = 0; f < 400 && !s.goalReached; f++) {
        const px = s.player.x
        const py = s.player.y
        stepSim(s, d.input(s))
        if (closeAt === f) cam.close()
        cam.update('2-1', worldStateOf(s, px, py), viewW, 1)
        if (closeAt === f) closedY = cam.y
        ys.push(cam.y)
      }
      return { ys, closedY }
    }
    const freshYs: number[] = []
    {
      const s = createSim(map, undefined, LEVEL_2_1_PROFILE.rules)
      const d = createRouteDriver(LEVEL_2_1_ROUTE)
      for (let f = 0; f < 400 && !s.goalReached; f++) {
        const px = s.player.x
        const py = s.player.y
        stepSim(s, d.input(s))
        const fresh = new PreviewCamera()
        fresh.update('2-1', worldStateOf(s, px, py), viewW, 1)
        freshYs.push(fresh.y)
      }
    }
    const plain = routeRun(null).ys
    let closeAt = -1
    for (let f = 20; f < Math.min(plain.length, freshYs.length); f++) {
      if (plain[f] !== freshYs[f]) {
        closeAt = f
        break
      }
    }
    expect(closeAt, 'a frame where a camera starting over differs').toBeGreaterThan(20)
    expect(routeRun(closeAt).closedY).toBe(freshYs[closeAt])
  })
})
