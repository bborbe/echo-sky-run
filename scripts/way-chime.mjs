// Level 1-3's chime in the real game: the shell has to hand the level's guarded way to its ears, and no
// unit test sees that. Run by the browser check (e2e.mjs), or alone against a served build:
//
//   E2E_URL=http://localhost:4173/echo-sky-run/ node scripts/way-chime.mjs

import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

/** How long the sound bank may take to render on a busy machine. */
const BANK_MS = 15000

/** Plays 1-3's recorded route with the sound unlocked and counts what the audio trace holds of the chime. A `problem` says why it could not. */
export async function countWayChimes(page, url) {
  await page.goto(`${url}?audiolog=1&level=1-3`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
  // A real key unlocks the sound.
  await page.keyboard.press('Space')
  try {
    await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: BANK_MS })
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error
    return { won: false, chimes: 0, played: 0, problem: `the sound bank was not ready within ${BANK_MS / 1000} s, so nothing was played` }
  }
  return page.evaluate(() => {
    const game = window.__echoSkyRun
    game.reset()
    const from = game.audio().log.length
    for (const input of game.routeInputs()) if (game.step(input).goalReached) break
    const chimes = game.audio().log.slice(from).filter((entry) => entry.event === 'way-clear')
    return { won: game.state().goalReached, chimes: chimes.length, played: chimes.filter((entry) => entry.played).length }
  })
}

export const WAY_CHIME_RULE = "1-3's chime is played once on its recorded run, when the way through the hatch turns clear"
export const holdsWayChimeRule = (heard) => heard.won && heard.chimes === 1 && heard.played === 1

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const heard = await countWayChimes(page, process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/')
  await browser.close()
  const ok = holdsWayChimeRule(heard)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${WAY_CHIME_RULE}: ${JSON.stringify(heard)}`)
  process.exit(ok ? 0 : 1)
}
