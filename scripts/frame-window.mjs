// Shared by the browser check (e2e.mjs) and the laptop's frame check (frame-check.mjs).

import { FRAME_WINDOW } from '../src/game/frame-budget.ts'

/** Measures a full window of fresh frames of whatever the page shows. */
export async function measureFrames(page) {
  await page.evaluate(() => window.__echoSkyRun.resetFrameTimings())
  await page.waitForFunction(
    (frames) => window.__echoSkyRun.frameTimings().samples >= frames,
    FRAME_WINDOW,
    { timeout: 30000, polling: 100 },
  )
  return page.evaluate(() => window.__echoSkyRun.frameTimings())
}

const ms = (value) => value.toFixed(1)

export function describeFrames({ work, ...gap }) {
  return (
    `work p99=${ms(work.p99Ms)} mean=${ms(work.meanMs)} max=${ms(work.maxMs)} ms, ` +
    `between frames p99=${ms(gap.p99Ms)} mean=${ms(gap.meanMs)} max=${ms(gap.maxMs)} ms, ${gap.samples} frames`
  )
}
