// A recorded run of the old level 1-3, replayed frame-exactly by old-level1-3.replay.test.ts. It is frozen:
// `make record` records the levels that ship. That test compares it with a fresh recording.
//
// The input is run-length encoded, one 6-bit code per frame: 1 right, 2 jump, 4 jumpPressed,
// 8 sprint, 16 echoPressed, 32 left. `replay-format.ts` owns the format.

export const OLD_LEVEL_1_3_REPLAY = {
  /** Per-frame input, RLE-encoded as `<count>x<code>` runs. */
  inputs: '56xb,1xf,91xb,1xf,41xb,1xf,58xb,1xf,127xb,1xf,41xb,1xf,90xb,1xf,73xb,1xf,47xb,1xf,10xb,1xr,33xb,1xf,45xb,1xf,49xb,1xf,36xb,1xr,1xf,89xb,1xf,79xb,1xf,84xb,1xf,41xb,1xf,77xb,8xE,36x8,1xe,18xa,20xb,127x8,1xe,30xb,1xr,1xf,49xb,1xf,56xb,1xf,292xb',
  /** Frames the recorded run took to touch the flag. */
  frames: 1828,
  /** The exact state on the frame the flag was touched — a physics change must move all of it. */
  finish: {
    x: 3798.5,
    y: 294,
    vx: 3,
    vy: 0,
    score: 0,
    deaths: 0,
  },
  /** The frame each declared section bound was crossed at — the per-section checkpoints. */
  sections: [
    { index: 0, bound: 464, frame: 217 },
    { index: 1, bound: 928, frame: 451 },
    { index: 2, bound: 1504, frame: 746 },
    { index: 3, bound: 1984, frame: 933 },
    { index: 4, bound: 2448, frame: 1135 },
    { index: 5, bound: 2784, frame: 1470 },
  ],
} as const
