# Echo Sky Run — World 4: Environmental Forces

The world 4 section of [[Echo Sky Run Game Description]] (vault), kept in the repo so the engine's
force constants can be asserted against the same numbers a level author reads.
`src/game/forces-spec.test.ts` parses the table below; the vault page is canonical and carries the
identical seven rows.

Seven forces act on Pip and on a live Echo. Every number is per frame at the fixed 60 Hz step
(logical px, from the game description § 5 Physics).

| Force | Pip | Echo |
|---|---|---|
| Wind | pushed `0.25` px/f along the wind (15 px/s) | a static Echo drifts `0.25` px/f; a momentum Echo gains `0.09375` px/f² |
| Updraft | in the air, lifted `0.25` px/f against his own fall; on the ground, nothing | every Echo rises `1` px/f and takes a standing Pip with it |
| Fan | in the air or on the ground, pushed `0.25` px/f the way it blows; standing on an Echo, nothing | a static Echo drifts `1` px/f; a momentum Echo gains `0.09375` px/f² |
| Water | floats up `0.5` px/f (30 px/s), gravity suspended | floats up `0.5` px/f |
| Flowing water | floats up `0.5` px/f as in still water and is pushed `0.5` px/f with the current; standing on an Echo that carries him, nothing | floats up `0.5` px/f; a static Echo drifts `1` px/f with the current, a momentum Echo gains `0.09375` px/f² |
| Conveyor | carried `1` px/f (60 px/s) while standing on it | carried `1` px/f, lying on it or hanging up to four tiles above it; a momentum Echo gains `1` px/f² |
| Saw blade | `1` hit on contact while out; a cycle of `180` frames: out `45`, in `90`, warning `45`; in and warning are harmless | destroyed on contact while out |

**Timed doors.** A timed door is solid while shut and passes Pip while open, on a fixed cycle of
`240` frames: open for the first `60` frames, shut for the remaining `180`. It carries a per-door
phase, so a row of them can be staggered. Nothing else differs from an Echo door — it is the same
16×48 box, and a shut one blocks from every side.

**Updraft and fan** (added 2026-12-23 for 4-1 Updraft and the Stormwright; first numbers, to be judged in the plain room).

- **Updraft:** the Echo is light and Pip is heavy. Wind alone never lifts him; he needs the Echo. At `1` px/f an Echo rises 180 px, about 11 tiles, in the 3 seconds a needed Echo may take. Above the updraft it stops and stays.
- **Fan:** one cycle is `240` frames: `90` one way, `30` still, `90` the other way, `30` still. The still time is the announcement of the turn. A fan starts either to the right or to the left; all fans of a level run on the same clock.
- **Riding:** an Echo moved by any force takes a standing Pip along, up and sideways, by exactly the distance it moved. If a ceiling, wall or shut door stops Pip, the force stops moving the Echo under him too: he is never squeezed, pushed through or dropped. An Echo's own speed is not stopped by that. Standing on an Echo that carries him, wind and belt do not push Pip as well. A jump from a rising Echo is an ordinary jump. A jump from an Echo a fan moves takes the drift along if Pip stands or walks slower than it; otherwise he keeps his own speed.

**Flowing water and the Spark-Eel** (added 2026-12-23 for 4-2 The Spillway; first numbers, to be judged in the plain room).

- **Flowing water:** still water with a current, one direction per tile. The current also moves an Echo that lies on its surface. Where a right and a left current act on the same Echo or on Pip in one frame they cancel out: the Echo and Pip lie still there, and only the float stays. At `1` px/f an Echo gets 11 tiles far in 3 seconds, and Pip, who walks 1.25 px/f, keeps up with it on the bank. An Echo that reaches a wall or a switch at the end of the stream stays there.
- **Spark-Eel:** lives in one place of a stream and never leaves it. It electrifies the water from its own column to two tiles on either side, five tiles in all, stopping at the first column whose water does not connect to the column before it, so nothing behind a wall is electric; each column is electric over the full depth of its own water, also where the bed steps. Its clock has `240` frames: `150` calm, `45` announcement, `45` shock; all eels of a level run on the same clock. A shock destroys an Echo in or on that water and costs Pip `1` hit if he is in it. In the calm and the announcement together an Echo passes the whole stretch with about 80 frames to spare. It cannot be stomped.

**The belt's pull** (added 2026-12-23 for 4-3 Assembly Required; the operator judges it by playing the room). A belt also carries an Echo that hangs up to four tiles (`64` px) above it, at the same speed. Reason: an Echo lying on a belt lifts Pip only 4 px, so nobody would need it to get past a saw.

- **Free line only:** the pull goes straight up from the belt. These stop it when they are in between: a solid tile, a one-way platform tile, a shut door, cargo of any kind, a piston's head and rod, a windmill's tread and a moving wall. Another Echo does not, although Pip can stand on it. An Echo is pulled as long as any part of it has a belt with a free line below.
- **At the belt's end** the Echo stops and stays where it is once no part of it is over the belt.
- **Two belts in opposite directions** below one Echo cancel out, as opposite currents do. That also holds for an Echo that lies on one belt and reaches out over another up to four tiles below.
- **Wind and belt together** add up, as all forces do.
- **It is an Echo rule:** Pip in the air is never carried. Standing on an Echo that a belt pulls, he moves with it like on every carried Echo.
- **It has to be seen:** thin dashed threads hang from the Echo down to the belt while it is pulled, bent the way the belt runs, clearly different from the wind's arrows.

**The warp destination.** A live Echo is also a warp destination (world 3). A force moves the Echo,
so it moves the warp destination with it. The warp input, the Echo's consumption on warp and the
blocked-spot refusal belong to [[Echo Sky Run Warps Pip Back to the Newest Echo]], not this section.

**Why these numbers.** Wind at 0.25 px/f is 15 px/s, a fifth of a walk (75 px/s), so it nudges a
route rather than replacing one. Water at 0.5 px/f lifts Pip a tile in 32 frames, the pace a flooded
shaft needs. A conveyor at 1 px/f is four-fifths of a walk, so it can be walked against. A saw blade
cuts for a quarter of its cycle, so it can be passed for 135 frames (2.25 s), and tells of its cut 0.75 s ahead.
All blades of a level run on one clock. Neighbouring saw cells are one round blade that comes out of the floor, the
wall or the ceiling they lie on (`src/game/saw-blade.ts`). It hits with that circle, less two pixels, not with its
cells. A blade stands out of its surface no further than it is long along it, and is at most three tiles long.
