// A full, independent copy of the simulation state: the rewind snapshots and the reachability
// checker both need one. Every mutable nested object is copied; immutable level data (map, rules,
// assists, checkpoints, goal, sign, boss hook) is shared. Pure and DOM-free.

import type { Box } from '../physics/collision.ts'
import type { SimState } from './sim.ts'

export function cloneSim(sim: SimState): SimState {
  const echoes = sim.field.echoes.map((e) => ({ ...e }))
  const enemies = sim.enemies.enemies.map((e) =>
    e.kind === 'glow-bat'
      ? {
          ...e,
          // A Glow-Bat holds references to the Echo boxes it has dived at; re-point them at the cloned
          // Echoes so the copy's lock list is its own (sharing the array let a child mutate its parent).
          batEchoes: e.batEchoes.map((b) => {
            const at = (sim.field.echoes as readonly Box[]).indexOf(b)
            return at >= 0 ? echoes[at] : { ...b }
          }),
        }
      : { ...e, ...(e.batEchoes === undefined ? {} : { batEchoes: e.batEchoes.map((b) => ({ ...b })) }) },
  )
  const carriedIndex = sim.enemies.carried === null ? -1 : sim.enemies.enemies.indexOf(sim.enemies.carried)
  // A glow well's coin is a reference into the Relic Coin list; the clone's wells must point at the
  // cloned coins, or collecting one in a branch would collect it in its siblings too.
  const coins = sim.relicCoins.coins.map((c) => ({ ...c }))
  const wells =
    sim.wells.length === 0
      ? sim.wells
      : sim.wells.map((w) => {
          const at = sim.relicCoins.coins.indexOf(w.coin)
          return { ...w, coin: at >= 0 ? coins[at]! : { ...w.coin }, gate: { ...w.gate } }
        })
  const boxes = (list: readonly Box[]): Box[] => list.map((b) => ({ ...b }))
  return {
    ...sim,
    player: { ...sim.player },
    respawn: { ...sim.respawn },
    field: { echoes, airCharges: sim.field.airCharges },
    // The moving walls and the timed doors (a switch-started door's `openUntil` and `armed`) are
    // mutated in place by the step, so each branch needs its own.
    walls: sim.walls.length === 0 ? sim.walls : sim.walls.map((w) => ({ ...w, box: { ...w.box } })),
    timedDoors: sim.timedDoors.length === 0 ? sim.timedDoors : sim.timedDoors.map((d) => ({ ...d })),
    wells,
    enemies: {
      enemies,
      carried:
        carriedIndex >= 0
          ? enemies[carriedIndex]
          : sim.enemies.carried === null
            ? null
            : { ...sim.enemies.carried },
    },
    powers: { mushrooms: sim.powers.mushrooms.map((m) => ({ ...m })) },
    nimbus: {
      nimbus: sim.nimbus.nimbus === null ? null : { ...sim.nimbus.nimbus },
      mounted: sim.nimbus.mounted,
      peck: sim.nimbus.peck,
    },
    switches: {
      switches: sim.switches.switches.map((s) => ({ ...s })),
      doors: sim.switches.doors.map((d) => ({ ...d })),
    },
    props: { props: sim.props.props.map((p) => ({ ...p })) },
    cargo: { cargo: sim.cargo.cargo.map((c) => ({ ...c })) },
    relicCoins: { coins, collected: sim.relicCoins.collected },
    usedBlocks: new Set(sim.usedBlocks),
    solidBoxes: boxes(sim.solidBoxes),
    gateBoxes: boxes(sim.gateBoxes),
    platforms: boxes(sim.platforms),
    supports: boxes(sim.supports),
    warpSolids: boxes(sim.warpSolids),
    warpWalls: boxes(sim.warpWalls),
    pistonHeads: sim.pistonHeads.map((h) => ({ now: { ...h.now }, sweep: { ...h.sweep }, restTop: h.restTop, stroke: h.stroke })),
    treadScratch: sim.treadScratch.map((b) => ({ ...b })),
    propScratch: sim.propScratch.map((b) => ({ ...b })),
    pistonHeadScratch: sim.pistonHeadScratch.map((b) => ({ ...b })),
    stomped: [...sim.stomped],
    rewindStack: [...sim.rewindStack],
    lastStand: sim.lastStand === null ? null : sim.lastStand,
  }
}
