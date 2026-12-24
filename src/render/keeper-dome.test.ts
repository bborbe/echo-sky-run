import { describe, expect, it } from 'vitest'
import type { KeeperField } from '../boss/keeper-field.ts'
import { KeeperPlayer } from '../boss/keeper-player.ts'
import { keeperDomeCenterX, keeperDomeLit, keeperShardsUp, keeperShutterLeft, keeperStrikeAnnounce, KEEPER_DOME_HALF_W, KEEPER_DOME_Y } from '../boss/keeper.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { LEVEL_ROWS } from '../levels/test/test-keeper.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { INK } from './art/palette.ts'
import { KeeperPainter } from './keeper-draw.ts'
import type { WorldState } from './world.ts'

// Where the dome can be hit it is seen, lit and in its place, from the same frame; and a gold dome or an arrow is
// never drawn where no hit counts. Played through the real step and the real painter, on a canvas that throws its
// pixels away: that the picture has its dome where the painter says is `keeper-art.test.ts`.
function noCanvas(): void {
  const nothing = (): void => {}
  const own: Record<string, unknown> = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createRadialGradient: () => ({ addColorStop: nothing }),
    createLinearGradient: () => ({ addColorStop: nothing }),
  }
  const ctx = new Proxy(own, { get: (o, k) => (k in o ? o[k as string] : nothing) })
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) }
}

describe('the dome that is drawn is the dome that is hit', () => {
  for (const phase of [0, 1, 2]) {
    it(`in every frame of round ${phase + 1}${phase === 2 ? '' : ' and into the next'}, for a player who wins and for one who stands still`, () => {
      noCanvas()
      const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
      for (const plays of [true, false]) {
        const sim = createSim(parseLevel(LEVEL_ROWS), undefined, simRulesFor('test-keeper'))
        const field = sim.boss as KeeperField
        field.setPhase?.(phase)
        const painter = new KeeperPainter(INK)
        const player = new KeeperPlayer(36, true)
        const phases = new Set<string>()
        let held = 0
        let lit = 0
        let into = 0
        let over = false
        for (let i = 0; i < (plays ? 1500 : 300) && !sim.goalReached && !over; i++) {
          const s = field.state
          const echoes = sim.field.echoes
          const k = plays
            ? player.next({
                px: sim.player.x, py: sim.player.y, pw: 12, ph: sim.player.h, vx: sim.player.vx, vy: sim.player.vy, grounded: sim.player.grounded, frames: sim.frames,
                echoes: echoes.length, echoX: echoes.length > 0 ? echoes[echoes.length - 1].x + 16 : -1, phase: s.phase, dir: s.dir, bodyX: s.bodyX, wallX: s.wallX, wallOn: s.wallOn,
                domeX: keeperDomeCenterX(s), domeLit: keeperDomeLit(s), shardsUp: keeperShardsUp(s), strikeAnnounce: keeperStrikeAnnounce(s), hits: s.hitsLanded, round: s.round,
                shutterLeft: keeperShutterLeft(s), ringX: s.ringX, ringOn: s.ringOn, ghostAge: s.ghostAge, ghostX: s.ghostX, cageCaught: s.cageCaught,
              })
            : { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false, echoHeld: false }
          held = k.echoHeld ? held + 1 : 0
          stepSim(sim, { ...k, echoHeldF: held })
          const status = field.status()
          const state = { frames: sim.frames, juice: { reducedMotion: false } } as unknown as WorldState
          const body = status.sprites?.find((sp) => sp.name === 'keeper-body')
          if (body === undefined || status.keeperLook === undefined) throw new Error('he is not there')
          painter.draw(ctx, body, status.keeperLook, state)
          const counts = keeperDomeLit(s)
          // A little way into the next round, for his change of place.
          if (s.round > phase + 1) over = ++into > 60
          const where = `phase ${phase}, frame ${sim.frames}, ${s.phase}`
          expect(painter.shown.dome === 'lit', where).toBe(counts)
          // The arrow and the target ring are drawn exactly while the dome is the open target.
          expect(status.sprites?.some((sp) => sp.name === 'keeper-dome-arrow'), where).toBe(counts)
          expect(status.sprites?.some((sp) => sp.name === 'keeper-dome-target'), where).toBe(counts)
          expect(status.sprites?.some((sp) => sp.name === 'keeper-dome-mark'), where).toBe(counts)
          if (!counts) continue
          lit++
          phases.add(s.phase)
          expect(Math.abs(painter.shown.x + KEEPER_DOME_HALF_W - keeperDomeCenterX(s)), where).toBeLessThanOrEqual(0.5)
          expect(painter.shown.y, where).toBe(KEEPER_DOME_Y)
        }
        if (plays) {
          expect(sim.goalReached || over, `phase ${phase}`).toBe(true)
          expect(lit).toBeGreaterThan(100)
          expect(phases.has('stuck'), `phase ${phase}`).toBe(phase === 1)
        }
      }
    })
  }
})
