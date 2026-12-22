# Echo Sky Run — World 4 Boss: The Stormwright

The world 4 boss section of [[Echo Sky Run Game Description]] (vault), kept in the repo so the boss's
attack table and its telegraph lengths can be asserted against the same numbers the level author
reads. `src/boss/stormwright.test.ts` parses the table below; the vault page is canonical and carries
the identical four rows.

The Stormwright is world 4's boss: a storm-rig automaton that turns the world's own forces against
Pip. Every attack spawns the force its row names, and every attack telegraphs for at least `18`
frames.

| Attack | Force | Telegraph |
|---|---|---|
| `gale-sweep` | wind | 24 |
| `sluice-surge` | water | 30 |
| `belt-drag` | conveyor | 36 |
| `saw-row` | saw-blade | 18 |

**The telegraph floor is 18 f** (`STORMWRIGHT_TELEGRAPH_MIN_F = 18`). Every attack's telegraph is
measured in the boss autopilot run as the frames between its `telegraph-start` event and its
`hitbox-active` event, and the test asserts every measured value is ≥ the floor and equals the
attack's declared `windupFrames`.

2 hits per phase, 6 in total; 1 s of invulnerability after each hit. The fight is deterministic —
fixed loop, fixed attack order per phase — so a zero-hit autopilot clear is the readability bar.
