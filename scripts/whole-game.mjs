// The whole game in one run: a new save, every level and boss from the level selection to the credits, on one page
// load; only the secret level 1-S and the old saves have pages of their own.
//   node scripts/whole-game.mjs [url] [--lock=3-1]        (default: the public page)
// The menus are worked with real keys. The levels are played by their own recorded or scripted runs, frame by frame
// through the game's real step (`__echoSkyRun.step`), so it takes minutes and not the hours a player needs. The way
// leads by 1-3's secret switch, which opens 1-S. A new save's level selection must not offer 1-S; with the save of that moment
// it does, and 1-S is chosen and played there, on a page of its own. 2-S and 4-S are test rooms by link only: not played.
// Beside that a save written by v0.11.0's own code (`scripts/old-save-v0.11.0.json`) is loaded and played on to World 5.
// `--lock=<id>` (1-B to 5-1, the levels both runs reach) proves that the run can fail: the level before `<id>` is left
// without a win, so the game keeps `<id>` locked, and the run has to stop there with FAIL. The key is pressed on the locked
// tile too; the last line then
// is `LOCK <id>: HELD` (exit code 1, the run stopped there) or `LOCK <id>: NOT PROVEN` (exit code 2).
// Without it the last line is `WHOLE GAME: PASS` or `WHOLE GAME: FAIL`; the exit code says the same. An error or a run that hangs
// for ten minutes is a FAIL as well, and with `--lock` there is no LOCK line then.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const ADDRESS = args.find((arg) => !arg.startsWith('--')) ?? 'https://bborbe.github.io/echo-sky-run/'
const LOCKED = args.find((arg) => arg.startsWith('--lock='))?.slice('--lock='.length) ?? null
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

const stop = (why) => {
  console.log(`FAIL  ${why}\nWHOLE GAME: FAIL`)
  process.exit(1)
}
process.on('uncaughtException', (error) => stop(`the run threw — ${error}`))
process.on('unhandledRejection', (error) => stop(`the run threw — ${error}`))
setTimeout(() => stop('no end after ten minutes'), 600000).unref()

const browser = await chromium.launch({ args: ['--mute-audio'] })

/** A page of its own storage: empty, or holding `save`. */
async function open(save) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } })
  const page = await context.newPage()
  page.problems = []
  // Every document the page asks for, from the first moment on; a reload asks again.
  page.documents = 0
  page.on('request', (request) => (page.documents += request.isNavigationRequest() && request.frame() === page.mainFrame() && request.redirectedFrom() === null ? 1 : 0))
  page.on('pageerror', (error) => page.problems.push(String(error)))
  page.on('console', (message) => message.type() === 'error' && page.problems.push(message.text()))
  if (save !== undefined) await context.addInitScript(([key, text]) => localStorage.getItem(key) ?? localStorage.setItem(key, text), [KEY, JSON.stringify(save)])
  await page.goto(ADDRESS, { waitUntil: 'load' })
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
/** The level that is up is `id`, by the page's own name for it. */
const startsLevel = (page, id) =>
  page.waitForFunction((want) => window.__echoSkyRun.screen() === 'level' && window.__echoSkyRun.debug().fields.level === want, id, { timeout: 5000 }).then(() => true, () => false)
const saveOf = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY)

/** From the level selection: choose `id` with the arrow key and press the key on it, locked or not. */
async function choose(page, id) {
  for (let n = 0; n < 60 && (await now(page)).item !== id; n++) await page.keyboard.press('ArrowRight')
  const at = await now(page)
  if (at.item !== id) return false
  await page.keyboard.press('Space')
  return until(page, ['level'], at.locked ? 1500 : 5000)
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
  const lostFrom = (save) => [
    ...old.unlockedLevels.filter((id) => !save.unlockedLevels.includes(id)),
    ...Object.entries(old.bestTimes).filter(([key, value]) => save.bestTimes[key] !== value).map(([key]) => `time ${key}`),
    ...Object.entries(old.relics).filter(([key, value]) => save.relics[key] !== value).map(([key]) => `coins ${key}`),
    ...old.skipped.filter((id) => !save.skipped.includes(id)).map((id) => `skip ${id}`),
  ]
  const lost = lostFrom(kept)
  check(lost.length === 0, 'a save from v0.11.0 loads and loses nothing', lost.join(', ') || `version ${old.version} to ${kept.version}, levels ${old.unlockedLevels.join(' ')}, ${Object.keys(old.bestTimes).length} times, ${Object.keys(old.relics).length} coin entries, skipped ${old.skipped.join(' ')}`)
  const way = PATH.slice(PATH.indexOf(old.unlockedLevels.at(-1)), PATH.indexOf('5-1') + 1)
  const { played } = await playPath(later, way, 'old save: ')
  check(played === way.length && hasTime(await saveOf(later), '5-1'), 'World 5 is reached from the old save', `${played} of ${way.length} levels played on, the last is 5-1`)
  const after = lostFrom(await saveOf(later))
  check(after.length === 0, 'what the old save held is still there', after.join(', '))
  check(later.problems.length === 0, 'no error on the page with the old save', later.problems.slice(0, 3).join(' | '))
  await later.context().close()
  // v0.11.0 had the coins' field but never filled it: the save above has its counts put in, a real one is empty here.
  // One level is played, so that the save compared is one the game has written itself.
  const real = await open({ ...old, relics: {} })
  const last = old.unlockedLevels.at(-1)
  const won = (await choose(real, last)) && (await play(real, last)).won && (await until(real, ['results']))
  const { relics: _, ...rest } = await saveOf(real)
  const gone = lostFrom({ ...rest, relics: old.relics })
  check(won && hasTime(rest, last) && gone.length === 0, `a save from v0.11.0 without coins loses nothing, also after ${last} is cleared`, gone.join(', '))
  if (won) await goOn(real, last, 'old save without coins: ')
  check(real.problems.length === 0, 'no error on the page with the old save without coins', real.problems.slice(0, 3).join(' | '))
  await real.context().close()
}

/** After a win: CONTINUE is the selected row, and it starts exactly the level after `id`. */
async function goOn(page, id, name) {
  const after = await now(page)
  if (!check(after.item === 'CONTINUE', `${name}${id} offers CONTINUE as the selected row`, JSON.stringify(after))) return false
  await page.keyboard.press('Space')
  const next = PATH[PATH.indexOf(id) + 1]
  return check(await startsLevel(page, next), `${name}${id}’s CONTINUE starts ${next}`, JSON.stringify(await now(page)))
}

/** Quit the level that is up without a win, back to the map. */
async function leave(page) {
  // The first key may close the controls card or skip a boss's entrance.
  for (let n = 0; n < 5 && (await now(page)).screen !== 'pause'; n++) {
    await page.keyboard.press('KeyP')
    await page.waitForTimeout(100)
  }
  for (let n = 0; n < 9 && (await now(page)).item !== 'QUIT'; n++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  return until(page, ['tiles'], 5000)
}

let secret = null
/** What pressing the key on the locked tile did, once per page that got there: true = it stayed shut. */
const lockHeld = []
/**
 * Play `ids` in order, the first from the map and every other by the CONTINUE of the level before; stop at the first that
 * fails. A win without CONTINUE is a FAIL, a world boss's too: only the Clockmaker has no level after him. With `--lock`
 * the locked level is tried on the map.
 */
async function playPath(page, ids, name = '') {
  let played = 0
  let seconds = 0
  for (const [index, id] of ids.entries()) {
    const fromMap = (await now(page)).screen === 'tiles'
    const inside = fromMap ? await choose(page, id) : (await now(page)).screen === 'level'
    if (id === LOCKED) {
      const at = await now(page)
      lockHeld.push(!inside && at.screen === 'tiles' && at.item === id && at.locked)
    }
    const isNew = !hasTime(await saveOf(page), id)
    // Only the first level is chosen on the map, and the locked one after a level left without a win.
    const wayIn = !fromMap || index === 0 || id === LOCKED
    if (!check(inside && isNew && wayIn, `${name}${id} starts ${fromMap ? 'from the map' : 'by CONTINUE'}`, inside && isNew && wayIn ? '' : JSON.stringify({ ...(await now(page)), isNew, wayIn }))) break
    if (LOCKED !== null && ids[index + 1] === LOCKED) {
      if (!check(await leave(page), `${name}${id} is left without a win, so ${LOCKED} stays locked`)) break
      continue
    }
    const run = await play(page, id)
    const shown = run.won && (await until(page, ['results', 'ending', 'clockending']))
    const after = await now(page)
    // His time under this id also proves that it was this level.
    const timed = hasTime(await saveOf(page), id)
    if (!check(run.won && run.deaths === 0 && shown && timed, `${name}${id} cleared, no life lost, time saved`, `${run.seconds} s, then ${after.screen}${after.item == null ? '' : ` [${after.item}]`}`)) break
    played += 1
    seconds += run.seconds
    if (id === '1-B' && name === '') secret = playSecret(await saveOf(page))
    if (id === '5-B' || !(await goOn(page, id, name))) break
  }
  return { played, seconds }
}

/** The secret level, from its tile in the level selection, with the save the run had once World 1 was done. */
async function playSecret(save) {
  const page = await open(save)
  // Without a time before, the time after the win can only be this win's.
  const isNew = !hasTime(await saveOf(page), '1-S')
  const run = (await choose(page, '1-S')) ? await play(page, '1-S') : { won: false, at: await now(page) }
  const saved = isNew && run.won && (await until(page, ['results'])) && hasTime(await saveOf(page), '1-S')
  check(saved && run.deaths === 0, '1-S, opened by 1-3’s switch, cleared from its tile in the level selection, no life lost, time saved', JSON.stringify({ ...run, isNew }))
  check(page.problems.length === 0, 'no error on the page with 1-S', page.problems.slice(0, 3).join(' | '))
  await page.context().close()
}

const started = Date.now()
// Beside the long run, in a storage of its own.
const oldSave = playOldSave()
const page = await open()
console.log(`page ${ADDRESS}, commit ${await page.evaluate(() => document.querySelector('meta[name="commit"]')?.content ?? '?')}`)
const first = await saveOf(page)
check(Object.keys(first?.bestTimes ?? {}).length === 0 && first?.unlockedLevels?.join() === '1-1', 'starts with a new save: only 1-1 is open, no time', JSON.stringify(first))

const tileMenu = await page.evaluate(() => (window.__echoSkyRun.screen() === 'tiles' ? window.__echoSkyRun.menu().items : []))
// The menu ends with the fixed SETTINGS entry: the level rows are what the run plays.
const tiles = tileMenu.filter((label) => label !== 'SETTINGS')
check(
  tileMenu.at(-1) === 'SETTINGS' && tiles.join() === PATH.join(),
  'the run plays every level a new save’s selection offers, SETTINGS follows the levels, and 1-S is not shown yet',
  `${tiles.length} levels: ${tiles.join(' ')}`,
)

const { played, seconds } = await playPath(page, PATH)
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
check(page.documents === 1, 'the page was never reloaded', `${page.documents} document`)
check(page.problems.length === 0, 'no error on the page', page.problems.slice(0, 3).join(' | '))
await page.context().close()

await oldSave
if (secret !== null) await secret
else check(false, '1-S was reached')
await browser.close()
console.log(`${Math.round((Date.now() - started) / 1000)} s`)
console.log(`WHOLE GAME: ${failed === 0 ? 'PASS' : 'FAIL'}`)
if (LOCKED !== null) {
  // The old save and the new game each have to be stopped at the locked level.
  const held = lockHeld.length === 2 && lockHeld.every(Boolean)
  console.log(`LOCK ${LOCKED}: ${held ? 'HELD' : 'NOT PROVEN'}`)
  process.exit(held ? 1 : 2)
}
process.exit(failed === 0 ? 0 : 1)
