// The longer room of level 5-1, `test-5-1` "BORROWED TIME" with the three new rooms 3b "Make it big",
// 3c "Two jumps" and 3d "The shell": its shape, the three Relic Coins, the intended way of all seven
// rooms (small and grown, with and without 0.6 s hesitation), the clean run with the coins, the run
// that wastes the ghost once in every room and fetches it at the dark lamp, and the search for a
// self-shut with the faster fetch. Everything runs through the real `stepSim`.

import { describe, expect, it } from 'vitest'
import { TILE } from '../../physics/constants.ts'
import { findCheckpoints, tileAt } from '../../physics/tilemap.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from './test-5-1.level.ts'
import {
  cleanRun,
  key,
  map,
  playRoom,
  room3d,
  room3dOtherWay,
  selfShutProbe,
  shortJump3c,
  startRoom,
  step2GhostWay,
  step2SprintReach,
  STILL,
  wasteRun,
  type SelfShutRow,
} from './test-5-1-long.runs.ts'
import { SoundWatcher } from '../../audio/events.ts'
import { stepSim } from '../../game/sim.ts'
import { switchNudged } from '../../game/switches.ts'
import { overlapsSolid } from '../../physics/collision.ts'

const cps = findCheckpoints(map)

describe('test-5-1 with the three new rooms: shape', () => {
  it('is one 216 x 22 map with seven rooms of one Echo, each its own lamp, sign and won place', () => {
    expect(LEVEL_ROWS).toHaveLength(22)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(216)
    expect(LEVEL_META.echoRooms).toHaveLength(7)
    for (const r of LEVEL_META.echoRooms) {
      expect(r.echoes).toBe(1)
      expect(r.lamp).toBeDefined()
      expect(r.won.length).toBeGreaterThan(0)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(6)
    expect(count('c')).toBe(3)
    expect(count('y')).toBe(4)
    expect(count('t')).toBe(1)
    expect(count('K')).toBe(1)
    expect(cps.map((c) => c.x / TILE)).toEqual([31, 80, 106, 129, 149, 183])
  })

  it('keeps the three Relic Coins in the three places it had', () => {
    const coins = LEVEL_ROWS.join('')
      .split('')
      .map((ch, i) => (ch === 'c' ? [i % 216, Math.floor(i / 216)] : null))
      .filter((v): v is number[] => v !== null)
    coins.sort((a, b) => a[0]! - b[0]!)
    expect(coins).toEqual([
      [C.coin1, 10],
      [C.coin2.col, C.coin2.row],
      [C.coin4.col, C.coin4.row],
    ])
    expect(coins[0]).toEqual([12, 10])
    expect(coins[1]).toEqual([66, 8])
    expect(coins[2]).toEqual([205, 11])
  })

  it('keeps steps 1 to 3 in their places, puts the new rooms between step 3 and step 4, and moves step 4 right as a whole by 77 tiles', () => {
    expect([C.step2, C.step3, C.step4]).toEqual([32, 80, 183])
    expect(C.step4 - C.step3).toBe(103)
    expect([C.switch2, C.switch3, C.switch3b.col, C.switch3c.col, C.switch3d.col, C.switch4.col]).toEqual([38, 86, 117, 135, 161, 192])
    expect([C.gate2, C.gate3, C.gate3b, C.doorK, C.gateD3d, C.gateDD3d, C.hatchFirst]).toEqual([48, 97, 123, 141, 165, 173, 201])
    // The lamps: room 2's and room 3's left of their switches; the new rooms' lamps at the page's places.
    expect([C.lamp0.col, C.lamp1.col, C.lamp2.col, C.lamp3b.col, C.lamp3c.col, C.lamp3d.col, C.lamp3.col]).toEqual([
      15, 35, 83, 109, 131, 159, 188,
    ])
    expect(C.lamp1.col).toBeLessThan(C.switch2)
    expect(C.lamp2.col).toBeLessThan(C.switch3)
    for (const l of [C.lamp0, C.lamp1, C.lamp2, C.lamp3b, C.lamp3c, C.lamp3d, C.lamp3]) expect(l.row).toBe(18)
  })

  it('joins the rooms with short stretches: each flag to the next room’s lamp is 3 to 5 tiles', () => {
    const flags = [31, 80, 106, 129, 149, 183]
    const lamps = [C.lamp0.col, C.lamp1.col, C.lamp2.col, C.lamp3b.col, C.lamp3c.col, C.lamp3d.col, C.lamp3.col]
    const gaps = flags.map((flag, i) => lamps[i + 1]! - flag)
    expect(gaps).toEqual([4, 3, 3, 2, 10, 5])
    // The 10 is the drop from the 3c ledge to the 3d pen: the flag at 149 is the ledge's last tile and
    // the turtle stands at 154, four tiles after the drop at 150, on the pen raised two tiles above the floor.
    expect(C.turtle3d.col - 150).toBe(4)
    expect(tileAt(map, 150, 15)).toBe('.')
    expect(tileAt(map, 150, C.penFloorRow)).toBe('#')
    expect(tileAt(map, 149, C.penFloorRow)).toBe('#')
  })

  it('each room’s sign stands two tiles before the flag that opens it (the first beside the spawn)', () => {
    const signs = [
      { col: 6, row: 17 },
      { col: 29, row: 11 },
      { col: 78, row: 17 },
      { col: 104, row: 17 },
      { col: 127, row: 17 },
      { col: 147, row: 11 },
      { col: 181, row: 17 },
    ]
    LEVEL_META.echoRooms.forEach((r, i) => {
      expect(r.sign).toEqual(signs[i])
      expect(tileAt(map, r.sign.col, r.sign.row)).toBe('.')
    })
  })
})

describe('the intended way of each of the seven rooms', () => {
  it('clears every room small and grown, and with 0.6 s hesitation; frames from the Echo to its last use are within 180', () => {
    const rows: string[] = []
    for (let room = 0; room < 7; room++) {
      for (const grown of [false, true]) {
        for (const hesitate of [0, 36]) {
          const r = playRoom(room, grown, hesitate)
          expect(r.deaths, `room ${room} grown ${grown} hesitate ${hesitate}: no death`).toBe(0)
          if (room < 6) expect(r.echoRoom, `room ${room} cleared`).toBe(room + 1)
          expect(r.need, `room ${room} grown ${grown} hesitate ${hesitate}: Echo to won place`).toBeGreaterThanOrEqual(0)
          expect(r.need, `room ${room} grown ${grown} hesitate ${hesitate}: Echo to won place <= 180`).toBeLessThanOrEqual(180)
          rows.push(`room ${room} ${grown ? 'grown' : 'small'} hes ${hesitate}: need ${r.need} f, ${r.frames} f`)
        }
      }
    }
    // eslint-disable-next-line no-console
    console.log(`BORROWED TIME per-room ways:\n${rows.join('\n')}`)
  })
})

describe('the clean run of the whole level', () => {
  it('clears it in one script with all three Relic Coins, no death and no restart', () => {
    const { sim, perRoom, rooms } = cleanRun()
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death on the way').toBe(0)
    expect(sim.roomRestarts, 'no automatic restart').toBe(0)
    expect(sim.relicCoins.coins.map((c) => c.collected)).toEqual([true, true, true])
    expect(rooms).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(perRoom).toHaveLength(7)
    expect(perRoom.every((f) => f > 0)).toBe(true)
    const total = sim.frames
    // eslint-disable-next-line no-console
    console.log(
      `BORROWED TIME clean run: ${total} f (${(total / 60).toFixed(1)} s); per room: ${perRoom.map((f, i) => `room ${i} ${(f / 60).toFixed(1)} s`).join(', ')}`,
    )
    // About 42 s without the coins; with the three coin detours the script is about 50 s.
    expect(total, 'the clean run is not an empty way').toBeLessThan(60 * 60)
  })
})

describe('the wasted-ghost run', () => {
  it('wastes the ghost once in every room, fetches it at the dark lamp, and clears the level with no death', () => {
    const { sim, wasted } = wasteRun()
    expect(wasted, 'wasted the ghost once in every room').toBe(7)
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death on the way').toBe(0)
    expect(sim.relicCoins.coins.map((c) => c.collected)).toEqual([true, true, true])
    expect(sim.roomRestarts, 'no automatic restart').toBe(0)
  })
})

describe('nobody shuts a gate on himself with the faster fetch on the intended way', () => {
  it('never touches the lamp with the ghost at work on the intended way; walking back to the lamp does', () => {
    const { violations, rows } = selfShutProbe()
    expect(violations, 'the intended way never touches the lamp while the ghost is out').toEqual([])
    // Walking straight back to the lamp from where the Echo was left fetches the ghost in every room.
    for (const row of rows) {
      if (row.room === 1) continue // the pit side of room 2 is behind the gate wall: the two planks are the way back
      expect(row.fetched, `room ${row.room}: walking back to the lamp fetches the ghost`).toBe(true)
    }
    expect(rows.find((r) => r.room === 1)?.fetched, 'room 1: a straight walk back is stopped by the gate wall').toBe(false)
    const report = rows
      .map((r: SelfShutRow) => `room ${r.room}: Echo at col ${r.echoCol}, lamp col ${r.lampCol}, walked back ${r.walked} f, fetched ${r.fetched}, open doors ${r.doorsOpenBefore}->${r.doorsOpenAfter}`)
      .join('\n')
    // eslint-disable-next-line no-console
    console.log(`BORROWED TIME self-shut search:\n${report}`)
    // The gate rooms: walking back shuts the gate the Echo held.
    // The Echo holds a gate in rooms 2 (room 3's gate), 5 (3d's two gates) and 6 (the hatch); walking
    // back shuts them. Rooms 0, 3 and 4 hold no door at the Echo's first frame: the fetch there only
    // ends the Echo. Room 1 is behind its gate wall.
    const gateRooms = rows.filter((r) => r.doorsOpenBefore > r.doorsOpenAfter).map((r) => r.room)
    expect(gateRooms).toEqual([2, 5, 6])
  })

  it('room 4 "Two jumps" with a short first jump never takes the ghost back by accident: too short misses the switch, a little longer clears the room', () => {
    const short = shortJump3c(6)
    expect(short.lampTouchedWhileOut, 'a short jump never touches the lamp while the ghost is out').toBe(false)
    expect([short.doorOpened, short.cleared], 'echo frame 6').toEqual([false, false])
    const early = shortJump3c(12)
    expect(early.lampTouchedWhileOut).toBe(false)
    expect([early.doorOpened, early.cleared], 'echo frame 12').toEqual([true, true])
    // eslint-disable-next-line no-console
    console.log(`BORROWED TIME short jump (3c): echo frame 6 -> cleared ${short.cleared}, door opened ${short.doorOpened}; echo frame 12 -> cleared ${early.cleared}, door opened ${early.doorOpened}`)
  })
})

describe('3d “The shell” also by the player’s other way', () => {
  it('waits in the first notch until the ghost is gone, stomps the beetle and clears the room with no death', () => {
    const r = room3dOtherWay()
    expect(r.deaths, r.reason).toBe(0)
    expect(r.cleared, r.reason).toBe(true)
    // eslint-disable-next-line no-console
    console.log(`3d other way: ${r.frames} f (${(r.frames / 60).toFixed(1)} s)`)
  })
})

describe('step 2’s pit is unmistakably too wide to jump', () => {
  it('the best sprint jump falls at least three tiles short, and the Echo way lands across with a comfortable margin and the coin', () => {
    const jump = step2SprintReach()
    expect(jump.crossed, 'no sprint jump crossed the pit').toBe(false)
    expect(jump.rightEdge, 'the jump reaches the pit edge').toBeGreaterThan(jump.nearEdge)
    expect(jump.farEdge - jump.rightEdge, 'the pit is wider than the best jump by at least 3 tiles').toBeGreaterThanOrEqual(3 * TILE)
    const ghost = step2GhostWay()
    expect(ghost.coin, 'coin 2 over the pit is collected on the Echo way').toBe(true)
    expect(ghost.margin, 'the Echo way lands at least 2 tiles onto the far side').toBeGreaterThanOrEqual(2 * TILE)
    // eslint-disable-next-line no-console
    console.log(
      `step 2 pit: width ${jump.farEdge - jump.nearEdge} px; best sprint jump right edge ${jump.rightEdge.toFixed(1)} (near edge ${jump.nearEdge}, short by ${jump.short.toFixed(1)} px); Echo platform at ${ghost.echoX.toFixed(1)},${ghost.echoY.toFixed(1)}, landed ${ghost.landed.toFixed(1)}, margin ${ghost.margin.toFixed(1)} px, coin ${ghost.coin}`,
    )
  })
})

describe('a shell dropped in the doorway of gate d', () => {
  it('never starts inside the wall above the gate, and the doorway drop still kills the beetle', () => {
    const dropped = startRoom(5, false)
    room3d(dropped, 0, false, false, (s) => s.enemies.carried === null && s.enemies.enemies.some((e) => e.kind === 'steam-turtle' && e.mode === 'sliding'), true)
    const shell = dropped.enemies.enemies.find((e) => e.kind === 'steam-turtle')!
    expect(shell.mode, 'the shell was let go in the air').toBe('sliding')
    expect(dropped.player.grounded, 'Pip let go mid-jump under the doorway ceiling').toBe(false)
    expect(overlapsSolid({ x: shell.x, y: shell.y, w: shell.w, h: shell.h }, map), 'the shell starts inside solid ground').toBe(false)
    // The same doorway drop played on through the room: the shell kills the beetle, no death, room 6.
    const full = startRoom(5, false)
    room3d(full, 0, false, false, undefined, true)
    expect(full.deaths, 'no death on the doorway drop').toBe(0)
    expect(full.echoRoom, 'the room is cleared').toBe(6)
    expect(full.enemies.enemies.some((e) => e.kind === 'royal-beetle' && e.x > 160 * TILE), 'the shell killed the beetle').toBe(false)
  })
})

describe('a death in a lamp room puts the room back as it began', () => {
  it('3d: a stomped turtle stands again where the room began, and the beetle, far from the flag, keeps its place', () => {
    const sim = startRoom(5, false)
    const turtle0 = sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')!
    const beetle0 = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 160 * TILE)!
    const home = { turtle: { x: turtle0.x, y: turtle0.y }, beetle: { x: beetle0.x, y: beetle0.y } }
    // Stomp the turtle, land, then walk left into the shell: it is kicked into the pen's wall, comes
    // back and takes a life — a real death on the room's own floor.
    room3d(sim, 0, true, false, (s) => s.enemies.enemies.some((e) => e.kind === 'steam-turtle' && e.mode !== 'walk'))
    expect(sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')?.mode, 'the turtle was stomped into a shell').toBe('shell')
    for (let i = 0; i < 80 && !sim.player.grounded; i++) stepSim(sim, STILL)
    let guard = 0
    let beetleBefore = beetle0.x
    while (sim.deaths === 0 && guard++ < 400) {
      beetleBefore = beetle0.x
      stepSim(sim, key(-1))
    }
    expect(sim.deaths, 'the returning shell killed Pip').toBe(1)
    expect(Math.abs(beetleBefore - home.beetle.x), 'he had walked away from his start').toBeGreaterThan(8)
    const turtle = sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')!
    const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 160 * TILE)!
    expect(turtle, 'the turtle is back').toBeDefined()
    expect([turtle.x, turtle.y, turtle.mode], 'the turtle walks where the room began').toEqual([home.turtle.x, home.turtle.y, 'walk'])
    expect(sim.enemies.enemies.filter((e) => e.kind === 'steam-turtle' && e.mode !== 'walk'), 'no shell is left behind').toEqual([])
    expect(beetle, 'the royal beetle is the same one').toBe(beetle0)
    expect([beetle.dead, beetle.royalState, beetle.h], 'the royal beetle walks on').toEqual([false, 'walk', 16])
    expect(Math.abs(beetle.x - beetleBefore), 'the royal beetle kept its place, it was not sent back').toBeLessThanOrEqual(4)
  })
})

describe('3b “Make it big” shows whose switch it is before the first ghost', () => {
  it('the folded beetle bumps the switch again and again, with a sound each time, and the gate stays shut', () => {
    const sim = startRoom(3, false)
    const sw = sim.switches.switches.find((s) => s.x === C.switch3b.col * TILE && s.y === C.switch3b.row * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate3b * TILE)!
    const sounds = new SoundWatcher()
    let bumps = 0
    let heard = 0
    let first = -1
    let was = false
    for (let f = 0; f < 900; f++) {
      sounds.before(sim, STILL)
      stepSim(sim, STILL)
      if (sounds.after(sim, STILL).includes('switch-bump')) heard += 1
      const now = switchNudged(sw, sim.enemies.enemies)
      if (now && !was) bumps += 1
      if (now && first < 0) first = f
      was = now
      expect(gate.open, `frame ${f}: a bump opens nothing`).toBe(false)
    }
    expect(first, 'the first bump comes within 4 s of standing at the flag').toBeLessThan(240)
    expect(bumps, 'a bump about every 5 s or sooner').toBeGreaterThanOrEqual(4)
    expect(heard, 'one sound per bump').toBe(bumps)
  })

  it('raised, he presses it: no bump is left and the gate is open', () => {
    const sim = startRoom(3, false)
    const sw = sim.switches.switches.find((s) => s.x === C.switch3b.col * TILE && s.y === C.switch3b.row * TILE)!
    const gate = sim.switches.doors.find((d) => d.x === C.gate3b * TILE)!
    const b = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && Math.abs(e.x - sw.x) < 6 * TILE)!
    b.x = sw.x
    sim.lampGhost = 'out'
    sim.field.echoes.push({ x: sim.player.x, y: sim.player.y - 60, w: 32, h: 4, life: 200 } as never)
    for (let i = 0; i < 40; i++) stepSim(sim, STILL)
    expect(b.royalState).toBe('spiked')
    expect(switchNudged(sw, sim.enemies.enemies)).toBe(false)
    expect(gate.open).toBe(true)
  })
})

describe('the new rooms’ geometry', () => {
  it('3b: the cage floor is one row lower, the switch is 16 px over it, and the gate wall runs to the top', () => {
    expect(tileAt(map, C.cage3bFirst, 15)).toBe('#')
    expect(tileAt(map, C.cage3bFirst, 18)).toBe('#')
    expect(tileAt(map, C.cage3bFirst + 2, 18)).toBe('.')
    expect(tileAt(map, C.cage3bFirst + 1, 19)).toBe('#')
    expect(tileAt(map, C.switch3b.col, C.switch3b.row)).toBe('s')
    expect(tileAt(map, C.switch3b.col, 19)).toBe('#')
    for (let r = 0; r <= 14; r++) expect(tileAt(map, C.gate3b, r)).toBe('#')
    expect(tileAt(map, C.gate3b, 17)).toBe('D')
  })

  it('3c: the switch hangs 9 tiles up, the door K stands on the ledge with its pillar to the top', () => {
    expect(tileAt(map, C.switch3c.col, C.switch3c.row)).toBe('s')
    expect(C.switch3c.row).toBe(9)
    for (let r = 0; r <= 8; r++) expect(tileAt(map, C.doorK, r)).toBe('#')
    expect(tileAt(map, C.doorK, 11)).toBe('K')
    for (let c = C.ledge3cFirst; c <= C.ledge3cLast; c++) expect(tileAt(map, c, 12)).toBe('#')
    expect(tileAt(map, C.checkpoint4, 11)).toBe('C')
  })

  it('3d: the pen, the low wall, the switch under its stone, both gates, the notches and the pit', () => {
    expect(tileAt(map, C.turtle3d.col, C.turtle3d.row)).toBe('t')
    // The pen stands two tiles above the room's floor, and the low wall is two tiles high above it.
    for (let c = C.pen3dFirst; c <= C.pen3dLast; c++) for (let r = C.penFloorRow; r <= 20; r++) expect(tileAt(map, c, r), `${c},${r}`).toBe('#')
    expect(C.penFloorRow).toBe(16)
    expect(tileAt(map, C.lowWall3d, 14)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 15)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 16)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 17)).toBe('#')
    expect(tileAt(map, C.lowWall3d, 13)).toBe('.')
    expect(tileAt(map, C.switch3d.col, C.switch3d.row)).toBe('s')
    for (let c = C.stone3dFirst; c <= C.stone3dLast; c++) expect(tileAt(map, c, 11)).toBe('#')
    expect(tileAt(map, C.gateD3d, 17)).toBe('d')
    expect(tileAt(map, C.gateDD3d, 17)).toBe('D')
    for (let r = 0; r <= 14; r++) for (let c = C.gateD3d; c <= C.gateDD3d; c++) expect(tileAt(map, c, r)).toBe('#')
    for (const c of [C.notch3dFirst, C.notch3dLast]) {
      expect(tileAt(map, c, 18)).toBe('.')
      expect(tileAt(map, c, 19)).toBe('#')
    }
    for (const c of [C.pit3dFirst, C.pit3dLast]) {
      for (let r = 18; r <= 20; r++) expect(tileAt(map, c, r)).toBe('.')
      expect(tileAt(map, c, 21)).toBe('#')
    }
  })
})
