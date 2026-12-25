// The whole game in one run: a new save, every level and boss from the map to the credits, on one page load.
//   node scripts/whole-game.mjs [url]        (default: the public page)
// The menus are worked with real keys. The levels are played by their own recorded or scripted runs, frame by frame
// through the game's real step (`__echoSkyRun.step`), so it takes minutes and not the hours a player needs. The way
// leads by 1-3's secret switch, which opens 1-S. The level selection does not offer 1-S, only the map (`?map=1`) does, so it
// is played there, on a page of its own with the save of that moment. 2-S and 4-S are test rooms by link only: not played.
// Beside that a save written by v0.11.0's own code (`scripts/old-save-v0.11.0.json`) is loaded and played on.
// The last line is `WHOLE GAME: PASS` or `WHOLE GAME: FAIL`; the exit code says the same.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const ADDRESS = process.argv[2] ?? 'https://bborbe.github.io/echo-sky-run/'
const json = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'))
const RECORDED = { ...json('secret-way.json'), '5-B': json('clockmaker-win.json') }
const PATH = [1, 2, 3, 4, 5].flatMap((world) => ['1', '2', '3', '4', 'B'].map((n) => `${world}-${n}`))
const CREDITS = ['ECHO SKY RUN', 'A GAME BY BENJAMIN BORBE', 'THANK YOU FOR PLAYING']
const KEY = 'echo-sky-run.v1'

let failed = 0
const check = (ok, what, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail === '' ? '' : ` — ${detail}`}`)
  return ok
}

const browser = await chromium.launch({ args: ['--mute-audio'] })

/** A page of its own storage: empty, or holding `save`. */
async function open(save, query = '') {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } })
  const page = await context.newPage()
  page.problems = []
  page.loads = 0
  page.on('pageerror', (error) => page.problems.push(String(error)))
  page.on('console', (message) => message.type() === 'error' && page.problems.push(message.text()))
  page.on('load', () => (page.loads += 1))
  if (save !== undefined) await context.addInitScript(([key, text]) => localStorage.getItem(key) ?? localStorage.setItem(key, text), [KEY, JSON.stringify(save)])
  await page.goto(ADDRESS + query, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 20000 })
  return page
}

const now = (page) =>
  page.evaluate(() => {
    const menu = window.__echoSkyRun.menu()
    return { screen: window.__echoSkyRun.screen(), item: menu === null ? null : menu.items[menu.index], locked: menu !== null && menu.locked[menu.index] === true }
  })
const until = (page, screens, timeout = 60000) =>
  page.waitForFunction((list) => list.includes(window.__echoSkyRun.screen()), screens, { timeout }).then(() => true, () => false)
const saveOf = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY)

/** From the level selection: choose `id` with the arrow key and start it. */
async function choose(page, id) {
  for (let n = 0; n < 60 && (await now(page)).item !== id; n++) await page.keyboard.press('ArrowRight')
  const at = await now(page)
  if (at.item !== id || at.locked) return false
  await page.keyboard.press('Space')
  return until(page, ['level'], 5000)
}

/** Play the level that is up to its goal: a recorded run, a boss's scripted player, or the level's own route. */
async function play(page, id) {
  if (await page.evaluate(() => window.__echoSkyRun.controls().visible)) await page.keyboard.press('Space')
  return page.evaluate((recorded) => {
    const game = window.__echoSkyRun
    const done = (won) => ({ won, deaths: game.state().deaths, seconds: Math.round((game.state().frames / 60) * 10) / 10 })
    // `step` stopped the page's own clock in the level before; a boss's fall and end scene need it.
    game.resume()
    game.reset()
    const boss = game.boss()
    if (recorded === null && boss !== null) return done(boss.endingKind === 'keeper' ? game.winKeeper() : game.winBoss())
    const inputs = recorded === null ? game.routeInputs() : recorded.flatMap(([frames, input]) => Array.from({ length: frames }, () => input))
    for (const input of inputs) if (game.step(input).goalReached) return done(true)
    return done(false)
  }, RECORDED[id] ?? null)
}
/** The save holds a whole-level time of `id` (on any revision; `#` marks a section's time). */
const hasTime = (save, id) => Object.keys(save?.bestTimes ?? {}).some((key) => !key.includes('#') && key.split('@')[0] === id)

// ---- a save written by v0.11.0 ----
async function playOldSave() {
  const old = json('old-save-v0.11.0.json')
  const later = await open(old)
  const kept = await saveOf(later)
  const lost = [
    ...old.unlockedLevels.filter((id) => !kept.unlockedLevels.includes(id)),
    ...Object.entries(old.bestTimes).filter(([key, value]) => kept.bestTimes[key] !== value).map(([key]) => `time ${key}`),
    ...Object.entries(old.relics).filter(([key, value]) => kept.relics[key] !== value).map(([key]) => `coins ${key}`),
    ...old.skipped.filter((id) => !kept.skipped.includes(id)).map((id) => `skip ${id}`),
  ]
  check(lost.length === 0, 'a save from v0.11.0 loads and loses nothing', lost.join(', ') || `version ${old.version} to ${kept.version}, levels ${old.unlockedLevels.join(' ')}, ${Object.keys(old.bestTimes).length} times, ${Object.keys(old.relics).length} coin entries, skipped ${old.skipped.join(' ')}`)
  const target = old.unlockedLevels.at(-1)
  const goesOn = (await choose(later, target)) ? await play(later, target) : { won: false }
  check(goesOn.won && (await until(later, ['results', 'ending'])) && hasTime(await saveOf(later), target), `it is played on: ${target} from the map to the goal`, JSON.stringify(goesOn))
  check(later.problems.length === 0, 'no error on the page with the old save', later.problems.slice(0, 3).join(' | '))
  await later.context().close()
}

/** The secret level, from the map, with the save the run had once World 1 was done. */
async function playSecret(save) {
  const map = await open(save, '?map=1')
  const run = (await choose(map, '1-S')) ? await play(map, '1-S') : { won: false, at: await now(map) }
  const saved = run.won && (await until(map, ['results'])) && hasTime(await saveOf(map), '1-S')
  check(saved && run.deaths === 0, '1-S, opened by 1-3’s switch, cleared from the map (?map=1), no life lost, time saved', JSON.stringify(run))
  check(map.problems.length === 0, 'no error on the page with 1-S', map.problems.slice(0, 3).join(' | '))
  await map.context().close()
}

const started = Date.now()
// Beside the long run, in a storage of its own.
const oldSave = playOldSave()
const page = await open()
console.log(`page ${ADDRESS}, commit ${await page.evaluate(() => document.querySelector('meta[name="commit"]')?.content ?? '?')}`)
const first = await saveOf(page)
check(Object.keys(first?.bestTimes ?? {}).length === 0 && first?.unlockedLevels?.join() === '1-1', 'starts with a new save: only 1-1 is open, no time', JSON.stringify(first))

let played = 0
let seconds = 0
let secret = null
for (const id of PATH) {
  const fromMap = (await now(page)).screen === 'tiles'
  const inside = fromMap ? await choose(page, id) : (await now(page)).screen === 'level'
  const isNew = !hasTime(await saveOf(page), id)
  if (!check(inside && isNew, `${id} starts ${fromMap ? 'from the map' : 'by CONTINUE'}`, inside && isNew ? '' : JSON.stringify(await now(page)))) break
  const run = await play(page, id)
  const shown = run.won && (await until(page, ['results', 'ending', 'clockending']))
  const after = await now(page)
  // His time under this id also proves that it was this level.
  const timed = hasTime(await saveOf(page), id)
  if (!check(run.won && run.deaths === 0 && shown && timed, `${id} cleared, no life lost, time saved`, `${run.seconds} s, then ${after.screen}${after.item == null ? '' : ` [${after.item}]`}`)) break
  played += 1
  seconds += run.seconds
  if (id === '1-B') secret = playSecret(await saveOf(page))
  if (after.screen === 'clockending') break
  if (after.item === 'CONTINUE') {
    await page.keyboard.press('Space')
    await until(page, ['level'], 5000)
  } else {
    // World 1's ending, or a level nothing follows: back to the map.
    for (let n = 0; n < 8 && (await now(page)).screen !== 'tiles'; n++) {
      await page.keyboard.press(after.screen === 'results' ? 'KeyP' : 'Space')
      await page.waitForTimeout(400)
    }
  }
}
check(played === PATH.length, `all ${PATH.length} levels and bosses cleared in one run`, `${played} cleared, ${Math.round(seconds)} s of play`)

if ((await now(page)).screen === 'clockending') {
  const credits = await page.waitForFunction((lines) => lines.every((line) => window.__echoSkyRun.overlayLines().includes(line)), CREDITS, { timeout: 40000 }).then(() => true, () => false)
  check(credits, 'the ending plays by itself to the credits', CREDITS.join(' / '))
  check(await until(page, ['tiles'], 20000), 'after the credits the map is back by itself')
  const marks = await page.evaluate(() => window.__echoSkyRun.finishedMarks())
  check(marks === 2, 'the map shows the game as finished', `${marks} marks`)
} else check(false, 'the win over the Clockmaker opens the ending', JSON.stringify(await now(page)))
const closed = [...PATH, '1-S'].filter(((save) => (id) => !(save?.unlockedLevels ?? []).includes(id))(await saveOf(page)))
check(closed.length === 0, 'every level is open in the save', closed.join(' '))
check(page.loads === 1, 'the page was never reloaded', `${page.loads} load`)
check(page.problems.length === 0, 'no error on the page', page.problems.slice(0, 3).join(' | '))
await page.context().close()

await oldSave
if (secret !== null) await secret
else check(false, '1-S was reached')
await browser.close()
console.log(`${Math.round((Date.now() - started) / 1000)} s`)
console.log(`WHOLE GAME: ${failed === 0 ? 'PASS' : 'FAIL'}`)
process.exit(failed === 0 ? 0 : 1)
