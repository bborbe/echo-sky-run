/**
 * The rules a level's `LEVEL_META` declares, read from the metadata itself.
 *
 * `simRulesFor` (`sim-rules.ts`) answers by level id for the game, but it reads the catalogue, which is
 * built with Vite's `import.meta.glob`. The toolkit CLIs run under plain node, so a profile, a spec or a
 * tool that holds the level's module reads its rules here instead. Both go through `flagRules`, so there
 * is one reading of a level's metadata and a profile cannot disagree with its level.
 */
import type { LevelMeta } from './catalogue.ts'
import type { ProfileRules } from '../toolkit/level.ts'

/** The fields of a level's or test room's metadata that change how its sim runs. */
export type RuleMeta = Pick<
  LevelMeta,
  'id' | 'echoMomentum' | 'echoStillBelowPxF' | 'echoByRunKey' | 'gullGuards' | 'beetleWaitWide' | 'gateCues' | 'cargo' | 'warp' | 'oneEcho' | 'wells' | 'updrafts' | 'smoothPendulums' | 'plates' | 'echoLimit' | 'echoRooms' | 'wholeGhostPresses' | 'goggles' | 'wallSignOnGround' | 'shutGateRefusesEcho' | 'pairedLatch' | 'gearHoleNoRoom' | 'shutGatePush' | 'lampHint' | 'superFlagCol' | 'boss' | 'bossId' | 'windZones' | 'echoMouths'
>
/** Every declared rule except the boss: the values a level can hand to any number of runs. */
export function flagRules(meta: RuleMeta): ProfileRules {
  if (meta.echoLimit !== undefined && meta.echoRooms !== undefined) {
    throw new Error(`level ${meta.id} declares both echoLimit and echoRooms; declare echoRooms alone`)
  }
  return {
    // The world 2 momentum Echo.
    ...(meta.echoMomentum === true ? { momentumEcho: true } : {}),
    ...(meta.echoStillBelowPxF !== undefined ? { echoStillBelowPxF: meta.echoStillBelowPxF } : {}),
    // The run key picks that Echo's speed.
    ...(meta.echoByRunKey === true ? { echoByRunKey: true } : {}),
    // The hovering Hook-Gull that hurts.
    ...(meta.gullGuards === true ? { gullGuards: true } : {}),
    // The raised Royal Beetle's wider waiting box: only a level that declares it.
    ...(meta.beetleWaitWide === true ? { beetleWaitWide: true } : {}),
    // The switch-and-gate pairs that get the plate's cable, flash and gate-shut sound: declared pairs only.
    ...(meta.gateCues !== undefined ? { gateCues: meta.gateCues } : {}),
    // Moving cargo: only what the level declares. Every sim builds its own moving pieces from it
    // (`createCargoField`) and never writes to it, so any number of runs can share it.
    ...(meta.cargo !== undefined ? { cargo: meta.cargo } : {}),
    // World 3's warp, read the same way: the level or room that declares it is the one that gets it.
    ...(meta.warp === true ? { warp: true } : {}),
    // One Echo at a time, and World 3's glow wells.
    ...(meta.oneEcho === true ? { oneEcho: true } : {}),
    ...(meta.wells !== undefined ? { wells: meta.wells } : {}),
    // Updraft areas declared beside the tiles (World 5's plank and bats in the wind).
    ...(meta.updrafts !== undefined ? { updrafts: meta.updrafts } : {}),
    // Wind areas declared beside the tiles (the Clockmaker's room 4 duct).
    ...(meta.windZones !== undefined ? { windZones: meta.windZones } : {}),
    // Duct mouths that pull a ghost left near them into the slit (the Clockmaker's room 4 only).
    ...(meta.echoMouths !== undefined ? { echoMouths: meta.echoMouths } : {}),
    // World 5's smooth bobs: the pivots whose bob throws Pip but lets Echoes pass through (step 3).
    ...(meta.smoothPendulums !== undefined ? { smoothPendulums: meta.smoothPendulums } : {}),
    // Switches placed by cell, under something that has the cell's letter.
    ...(meta.plates !== undefined ? { plates: meta.plates } : {}),
    // World 5's Echo limit per room.
    ...(meta.echoLimit !== undefined ? { echoLimit: meta.echoLimit } : {}),
    // World 5's Echo supply per room, with its signs and won places.
    ...(meta.echoRooms !== undefined ? { echoRooms: meta.echoRooms } : {}),
    // The whole ghost presses a gear, so a ghost seen covering one always does.
    ...(meta.wholeGhostPresses === true ? { wholeGhostPresses: true } : {}),
    // The Echo Goggles ride on the level's own metadata, never on an id branch: a level that declares
    // them is the level that gets them, and every other level keeps the shipped rules.
    ...(meta.goggles !== undefined ? { echoBudget: meta.goggles.maxEchoes, echoLifeF: meta.goggles.lifeF } : {}),
    // A grounded cast at a full wall is refused by the wall and shows the wall sign; only the room
    // that declares it.
    ...(meta.wallSignOnGround === true ? { wallSignOnGround: true } : {}),
    // A shut Echo gate refuses a new Echo like a wall does (B-4): placing only, declared room only.
    ...(meta.shutGateRefusesEcho === true ? { shutGateRefusesEcho: true } : {}),
    // A latching door's latch releases once the player is past a later door on the same switch (B-4).
    ...(meta.pairedLatch === true ? { pairedLatch: true } : {}),
    // A one-tile gear hole says NO ROOM instead of JUMP THEN C (B-4): display only, declared room only.
    ...(meta.gearHoleNoRoom === true ? { gearHoleNoRoom: true } : {}),
    // A shut gate standing on a floor pushes a Pip below it out of its column to the left (5-4 step 4).
    ...(meta.shutGatePush === true ? { shutGatePush: true } : {}),
    // The lamp hint (5-4): after a wasted ghost, a player who waits is shown the way back to the lamp.
    ...(meta.lampHint === true ? { lampHint: true } : {}),
    // The flag that grants Super, where it is not the first one past the middle.
    ...(meta.superFlagCol !== undefined ? { superFlagCol: meta.superFlagCol } : {}),
  }
}

/**
 * The rules a toolkit profile or spec carries for its level: `rules: profileRules(LEVEL_META)`.
 *
 * Throws for a boss level. A boss is one running fight, not a flag, so rules kept for many runs cannot
 * carry it, and leaving it out in silence would measure the arena with nobody in it.
 */
export function profileRules(meta: RuleMeta): ProfileRules {
  if (meta.boss === true) {
    throw new Error(`level ${meta.id} has a boss, which a profile cannot carry: start each run with simRulesFor('${meta.id}')`)
  }
  return flagRules(meta)
}
