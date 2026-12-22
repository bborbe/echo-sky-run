// A recorded run of the old level 1-4, replayed frame-exactly by old-level1-4.replay.test.ts. It is frozen:
// `make record` records the levels that ship. That test compares it with a fresh recording.
//
// The input is run-length encoded, one 6-bit code per frame: 1 right, 2 jump, 4 jumpPressed,
// 8 sprint, 16 echoPressed, 32 left. `replay-format.ts` owns the format.

export const OLD_LEVEL_1_4_REPLAY = {
  /** Per-frame input, RLE-encoded as `<count>x<code>` runs. */
  inputs: '3xb,1xf,35xb,1xf,47xb,14xa,16xb,21xa,53xb,67xa,40xb,1xf,751xb,63xa,28xb,2xa,149xb,1xf,88xb,24xa,105xb,1xf,110xb,23xa,94xb',
  /** Frames the recorded run took to touch the flag. */
  frames: 1738,
  /** The exact state on the frame the flag was touched — a physics change must move all of it. */
  finish: {
    x: 4596.46875,
    y: 162,
    vx: 3,
    vy: 0,
    score: 0,
    deaths: 0,
  },
  /** The frame each declared section bound was crossed at — the per-section checkpoints. */
  sections: [
    { index: 0, bound: 512, frame: 302 },
    { index: 1, bound: 896, frame: 430 },
    { index: 2, bound: 2336, frame: 910 },
    { index: 3, bound: 3328, frame: 1296 },
    { index: 4, bound: 3952, frame: 1514 },
  ],
} as const
