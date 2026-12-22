// The moving wall's placeholder, read off a recording context.
import { describe, expect, it } from 'vitest'
import { createWalls, movingWallX } from '../game/walls.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { drawCrystalWall, drawWallPosts, WALL_GLOW_PX, WALL_POST_W } from './wall-draw.ts'

interface Dab { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function record(draw: (ctx: CanvasRenderingContext2D) => void): Dab[] {
  const dabs: Dab[] = []
  draw({ fillStyle: '', globalAlpha: 1, fillRect: (x: number, y: number, w: number, h: number) => dabs.push({ x, y, w, h }) } as unknown as CanvasRenderingContext2D)
  return dabs
}

const [WALL] = createWalls(parseLevel([...Array.from({ length: 9 }, () => '....................'), '..jjjjjjjjjjjj......', '####################']))

describe("the moving wall's placeholder", () => {
  it('is as wide as the collision box, as tall, and glows no wider than two tiles', () => {
    for (let frame = 0; frame < 300; frame += 37) {
      const x = Math.round(movingWallX(WALL, frame))
      const dabs = record((ctx) => drawCrystalWall(ctx, WALL, x))
      expect(dabs).toContainEqual({ x, y: WALL.y, w: WALL.w, h: WALL.h })
      expect(Math.min(...dabs.map((d) => d.x))).toBe(x - WALL_GLOW_PX)
      expect(Math.max(...dabs.map((d) => d.x + d.w))).toBe(x + WALL.w + WALL_GLOW_PX)
      expect(2 * WALL_GLOW_PX + WALL.w).toBeLessThanOrEqual(32)
    }
  })

  it('has a post just outside each end of its track, wherever the wall is', () => {
    const dabs = record((ctx) => drawWallPosts(ctx, WALL))
    for (const x of [WALL.minX - WALL_POST_W, WALL.maxX + WALL.w]) {
      expect(dabs.some((d) => d.x === x && d.w === WALL_POST_W && d.y + d.h === WALL.y + WALL.h), `post at ${x}`).toBe(true)
    }
  })
})
