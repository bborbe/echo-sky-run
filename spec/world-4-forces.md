# Echo Sky Run — World 4: Environmental Forces

The world 4 section of [[Echo Sky Run Game Description]] (vault), kept in the repo so the engine's
force constants can be asserted against the same numbers a level author reads.
`src/game/forces-spec.test.ts` parses the table below; the vault page is canonical and carries the
identical four rows.

Four forces act on Pip and on a live Echo. Every number is per frame at the fixed 60 Hz step
(logical px, from the game description § 5 Physics).

| Force | Pip | Echo |
|---|---|---|
| Wind | pushed `0.25` px/f along the wind (15 px/s) | a static Echo drifts `0.25` px/f; a momentum Echo gains `0.09375` px/f² |
| Water | floats up `0.5` px/f (30 px/s), gravity suspended | floats up `0.5` px/f |
| Conveyor | carried `1` px/f (60 px/s) while standing on it | carried `1` px/f; a momentum Echo gains `1` px/f² |
| Saw blade | `1` hit on contact while cutting (half of the `90`-frame cycle, so `45` cutting frames) | destroyed on contact while cutting |

**Timed doors.** A timed door is solid while shut and passes Pip while open, on a fixed cycle of
`240` frames: open for the first `60` frames, shut for the remaining `180`. It carries a per-door
phase, so a row of them can be staggered. Nothing else differs from an Echo door — it is the same
16×48 box, and a shut one blocks from every side.

**The warp destination.** A live Echo is also a warp destination (world 3). A force moves the Echo,
so it moves the warp destination with it. The warp input, the Echo's consumption on warp and the
blocked-spot refusal belong to [[Echo Sky Run Warps Pip Back to the Newest Echo]], not this section.

**Why these numbers.** Wind at 0.25 px/f is 15 px/s, a fifth of a walk (75 px/s), so it nudges a
route rather than replacing one. Water at 0.5 px/f lifts Pip a tile in 32 frames, the pace a flooded
shaft needs. A conveyor at 1 px/f is four-fifths of a walk, so it can be walked against. A saw blade
cuts for half its cycle, which is the window a timed crossing has to respect.
