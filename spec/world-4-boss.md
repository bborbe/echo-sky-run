# Echo Sky Run — World 4 Boss: The Stormwright

The world 4 boss section of [[Echo Sky Run Game Description]] (vault), kept in the repo so the boss's
numbers can be asserted against the same values the level author reads. `src/boss/ox.test.ts` parses the
tables below and checks every number against `src/boss/ox.ts` and `src/boss/ox-show.ts`.

## The idea

The Stormwright is an old ox who has worked the night shift for as long as anyone remembers, and the
fans of his rig are the wind Pip has been fighting all through Tempest Works. He is not cruel: he only
turns the wind the way he always has, and Pip wins by riding an Echo up into the fans' air and landing
on whichever generator he has just opened. In the last round he stops turning on his clock and starts
answering the Echo he sees up there, so Pip must ride up into the wrong wind and make him turn it.

## The room

One screen, the grate in the middle: the floor's surface at `OX_FLOOR_Y`, the room `OX_ROOM_W` wide and
its middle at `OX_MIDDLE_X`. The two generators stand at `OX_GEN_X[0]` and `OX_GEN_X[1]`, their tops at
`OX_GEN_TOP_Y` and half-width `OX_GEN_REACH`; the roof at the picture's top edge is `OX_ROOF`. The
updraft over the grate lifts an Echo at `OX_ECHO_RISE_PX_F` px a frame and stops it at `OX_RIDE_TOP_Y`.
The two belts run towards the grate; the fans' air is the top of the screen.

## The three rounds

### Round 1 — the wind

His own clock: the wind blows one way for `OX_BLOW_F` frames, is still for `OX_STILL_F`, blows the other
way for `OX_BLOW_F`, is still for `OX_STILL_F` again — one half `OX_HALF_F`, one whole cycle
`OX_CYCLE_F`. The lever starts swinging across `OX_LEVER_F` frames before the new wind. A lid stays open
`OX_COAST_F` frames after the wind has turned away from it, and flickers while it coasts. After
`OX_HINT_AFTER_F` frames without a hit (0, so the round's first lever swing), a dashed Pip shows the
ride for `OX_HINT_F` frames, and again every `OX_HINT_AFTER_F` frames without a hit at the lever's
swing (every 300 f). A landing on an open, lit generator is a hit; on a shut or
dark one it is a clang and a push towards the middle (`OX_BUMP_VX`, `OX_BUMP_VY`), unhurt.

### Round 2 — the floor

The belts stand still for the round's first `OX_BELT_STOP_F` frames, then run outwards, pulling Pip at
`OX_BELT_PIP_PX_F` px a frame. Two blades come out of the wall ends — boxes `OX_BLADE_BOXES[0][0]` to
`OX_BLADE_BOXES[0][1]` and `OX_BLADE_BOXES[1][0]` to `OX_BLADE_BOXES[1][1]`, `OX_BLADE_H` tall, with
`OX_BLADE_INSET` px of forgiveness — on the game's saw clock: `OX_BLADE_PERIOD_F` frames a cycle. The
first blade comes out at round frame `OX_FIRST_BLADE_F`. A hit or a clang throws Pip towards the middle
harder than in the other rounds (`OX_THROW_VX`, `OX_THROW_VY`).

### Round 3 — the duel

He answers the ride, not the cast: an Echo that rises into the fan wind (`OX_RIDE_TOP_Y`) is looked at
for `OX_LOOK_F` frames of the first wind that blows on it, and then he hauls the lever: the blow ends at
once, `OX_STILL_F` frames of still follow, and then the wind blows the other way. The pull pose shows for
`OX_PULL_F` frames. The generator on the side of the wind he turned shuts at once and stays shut until
the wind blows towards it again. If the blow ends by itself while he is still looking, that end is his
answer and he does not haul. Once per Echo: without an Echo up there the fans run on his clock, and he
watches only an Echo cast in the running round — one left over from the round before is ignored.

## The attack

In every round he slams an aimed fist down on the floor at Pip's place: the place is Pip's middle x at
the wind-up's first frame, clamped to `OX_SLAM_MIN_X` to `OX_SLAM_MAX_X`, and the band is
`[place - OX_SLAM_HALF_W, place + OX_SLAM_HALF_W]` — `OX_SLAM_HALF_W` px each side, 96 px wide — at
`OX_SLAM_TOP_Y` to `OX_SLAM_TOP_Y + OX_SLAM_H` (y 194..208; a jump above 194 clears it). The wind-up
lasts `OX_SLAM_WINDUP_F` frames and shows the shadow band and his raised fist; the blow lasts
`OX_SLAM_BLOW_F` frames and shows the bright band and the fist on the floor. In round 1 only, the
heads-up shows `OX_SLAM_HEADS_UP_F` frames before the wind-up: his fist closes. The wind-up starts at
round frame `OX_SLAM_R1_WINDUP`, then every `OX_CYCLE_F`; in round 2 at `OX_SLAM_R2_WINDUP` and then
every `OX_BLADE_PERIOD_F`; in round 3 at `OX_SLAM_R3_WINDUP` and then every `OX_HALF_F`, skipped
while he looks or hauls at an Echo. A blow costs a hit like the other attacks; a lethal blow restarts
only the round. The floor blow shakes the picture a little (`OX_SLAM_SHAKE_F` frames, off with reduced
motion); the strip does not. The sounds are `fists-fist-up` at the wind-up and `fists-slam` at the
blow. The drawing is his own arm, the floor shadow, the bright band, the strip's edge and the steam in
the wind's look.

In round 3 the steam of his haul is live across the ride: the box `OX_STRIP_X0` to `OX_STRIP_X1` by
`OX_STRIP_Y0` to `OX_STRIP_Y1` hurts in pull frames `OX_STRIP_FROM_F` to `OX_STRIP_TO_F`, and is
marked from the look's first frame.

## Hits

`OX_HITS_TO_WIN` hits win a round, and three rounds win the fight: `OX_LAMPS` lamps in the floor under
the grate count the hits, two for each round won and one for each hit of the round under way. The hit
pose shows for `OX_HIT_POSE_F` frames. Between two rounds a pause of `OX_PAUSE_F` frames runs in which
nothing can hurt and the change is shown.

## What restarts

A death restarts only the round, as at the Baron: the round's own hits are taken back, both generators
are lit again, the round's lamps go out, the clock goes back to the wind's first blow, and the belts,
blades and lids start as at the round's beginning. The rounds before stay won and the clang count stays.
A restart (R) or a new visit starts the fight from round 1.

## The entrance

Before round 1 the hall lies dim and he sleeps over his lever for `OX_ENTRANCE_F` frames: one eye opens
at `OX_ENTRANCE.peek`, he sits up from `OX_ENTRANCE.rise[0]` to `OX_ENTRANCE.rise[1]`, reaches for his
hat from `OX_ENTRANCE.reach[0]` to `OX_ENTRANCE.reach[1]`, straightens it from `OX_ENTRANCE.straight[0]`
to `OX_ENTRANCE.straight[1]`, takes hold from `OX_ENTRANCE.grab[0]` to `OX_ENTRANCE.grab[1]`, hauls from
`OX_ENTRANCE.haul[0]` to `OX_ENTRANCE.haul[1]`, the generators light at `OX_ENTRANCE.lights[1]` and
`OX_ENTRANCE.lights[0]`, the hall brightens from `OX_ENTRANCE.bright[0]` to `OX_ENTRANCE.bright[1]`, and
the wind comes on from `OX_ENTRANCE.wind[0]` to `OX_ENTRANCE.wind[1]`. Any key skips it, and after a
death it does not play again.

## The ending

After the sixth hit the ending plays for `OX_ENDING_F` frames, and a key takes it to
`OX_ENDING_SKIP_F`: the lever breaks from `OX_ENDING.snap[0]` to `OX_ENDING.snap[1]`, the fans run down
from `OX_ENDING.fansDown[0]` to `OX_ENDING.fansDown[1]`, the six lamps go out from `OX_ENDING.lampsOut[0]`
to `OX_ENDING.lampsOut[1]`, the sun rises from `OX_ENDING.sunrise[0]` to `OX_ENDING.sunrise[1]`, his hand
takes the hat from `OX_ENDING.reach[0]` to `OX_ENDING.reach[1]`, hangs it on a horn from
`OX_ENDING.hang[0]` to `OX_ENDING.hang[1]`, comes back from `OX_ENDING.back[0]` to `OX_ENDING.back[1]`,
he yawns from `OX_ENDING.yawn[0]` to `OX_ENDING.yawn[1]`, lies down from `OX_ENDING.lie[0]` to
`OX_ENDING.lie[1]`, and the way out opens from `OX_ENDING.door[0]` to `OX_ENDING.door[1]`. The run's time
stands at the sixth hit.

## The numbers

| Constant | Value |
|---|---|
| `OX_FLOOR_Y` | 208 |
| `OX_ROOM_W` | 384 |
| `OX_MIDDLE_X` | 192 |
| `OX_GEN_X[0]` | 88 |
| `OX_GEN_X[1]` | 296 |
| `OX_GEN_TOP_Y` | 62 |
| `OX_GEN_REACH` | 18 |
| `OX_ROOF.y` | -40 |
| `OX_ROOF.h` | 40 |
| `OX_LAND_SLOP` | 6 |
| `OX_BLOW_F` | 120 |
| `OX_STILL_F` | 30 |
| `OX_HALF_F` | 150 |
| `OX_CYCLE_F` | 300 |
| `OX_LEVER_F` | 60 |
| `OX_COAST_F` | 45 |
| `OX_ECHO_RISE_PX_F` | 2 |
| `OX_BELT_STOP_F` | 60 |
| `OX_BELT_PIP_PX_F` | 0.5 |
| `OX_BLADE_BOXES[0][0]` | 16 |
| `OX_BLADE_BOXES[0][1]` | 48 |
| `OX_BLADE_BOXES[1][0]` | 336 |
| `OX_BLADE_BOXES[1][1]` | 368 |
| `OX_BLADE_H` | 14 |
| `OX_BLADE_INSET` | 2 |
| `OX_BLADE_PERIOD_F` | 180 |
| `OX_FIRST_BLADE_F` | 239 |
| `OX_PAUSE_F` | 90 |
| `OX_HINT_AFTER_F` | 0 |
| `OX_HINT_F` | 250 |
| `OX_RIDE_TOP_Y` | 92 |
| `OX_LOOK_F` | 20 |
| `OX_PULL_F` | 30 |
| `OX_SLAM_HALF_W` | 48 |
| `OX_SLAM_MIN_X` | 64 |
| `OX_SLAM_MAX_X` | 320 |
| `OX_SLAM_H` | 14 |
| `OX_SLAM_TOP_Y` | 194 |
| `OX_SLAM_WINDUP_F` | 44 |
| `OX_SLAM_BLOW_F` | 6 |
| `OX_SLAM_HEADS_UP_F` | 40 |
| `OX_SLAM_R1_WINDUP` | 310 |
| `OX_SLAM_R2_WINDUP` | 290 |
| `OX_SLAM_R3_WINDUP` | 160 |
| `OX_STRIP_X0` | 128 |
| `OX_STRIP_X1` | 256 |
| `OX_STRIP_Y0` | 76 |
| `OX_STRIP_Y1` | 96 |
| `OX_STRIP_FROM_F` | 24 |
| `OX_STRIP_TO_F` | 29 |
| `OX_THROW_VX` | 3 |
| `OX_THROW_VY` | -2 |
| `OX_HITS_TO_WIN` | 2 |
| `OX_LAMPS` | 6 |
| `OX_HIT_POSE_F` | 18 |
| `OX_BUMP_VX` | 1.5 |
| `OX_BUMP_VY` | -2 |
| `OX_ENTRANCE_F` | 190 |
| `OX_ENTRANCE.peek` | 40 |
| `OX_ENTRANCE.rise[0]` | 58 |
| `OX_ENTRANCE.rise[1]` | 82 |
| `OX_ENTRANCE.reach[0]` | 78 |
| `OX_ENTRANCE.reach[1]` | 90 |
| `OX_ENTRANCE.straight[0]` | 90 |
| `OX_ENTRANCE.straight[1]` | 97 |
| `OX_ENTRANCE.grab[0]` | 99 |
| `OX_ENTRANCE.grab[1]` | 114 |
| `OX_ENTRANCE.haul[0]` | 118 |
| `OX_ENTRANCE.haul[1]` | 138 |
| `OX_ENTRANCE.lights[0]` | 138 |
| `OX_ENTRANCE.lights[1]` | 146 |
| `OX_ENTRANCE.bright[0]` | 134 |
| `OX_ENTRANCE.bright[1]` | 160 |
| `OX_ENTRANCE.wind[0]` | 150 |
| `OX_ENTRANCE.wind[1]` | 186 |
| `OX_ENDING_F` | 350 |
| `OX_ENDING_SKIP_F` | 322 |
| `OX_ENDING.snap[0]` | 16 |
| `OX_ENDING.snap[1]` | 52 |
| `OX_ENDING.fansDown[0]` | 0 |
| `OX_ENDING.fansDown[1]` | 60 |
| `OX_ENDING.lampsOut[0]` | 44 |
| `OX_ENDING.lampsOut[1]` | 80 |
| `OX_ENDING.sunrise[0]` | 62 |
| `OX_ENDING.sunrise[1]` | 160 |
| `OX_ENDING.reach[0]` | 162 |
| `OX_ENDING.reach[1]` | 176 |
| `OX_ENDING.hang[0]` | 176 |
| `OX_ENDING.hang[1]` | 200 |
| `OX_ENDING.back[0]` | 200 |
| `OX_ENDING.back[1]` | 212 |
| `OX_ENDING.yawn[0]` | 214 |
| `OX_ENDING.yawn[1]` | 246 |
| `OX_ENDING.lie[0]` | 248 |
| `OX_ENDING.lie[1]` | 286 |
| `OX_ENDING.door[0]` | 284 |
| `OX_ENDING.door[1]` | 312 |
