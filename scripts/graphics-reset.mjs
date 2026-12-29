// The graphics-reset checks: after the browser loses its graphics memory (a GPU process crash, a driver reset,
// or a single canvas losing its context) the game must pause without advancing a single fixed step, wait with
// no half picture, and paint every picture of the current screen again — and with nothing lost, the picture is
// the same as before.
//
// The reset is produced for real where the runner can lose its contexts (`Browser.crashGpuProcess`); where it
// cannot (a runner with no graphics card), the store's own loss and restore are used instead, which blank every
// picture and send each canvas its contextlost/contextrestored — the same state the real reset leaves behind.
//
// A forgotten picture cannot pass this check: the store's inventory counts every picture and the picture digest
// before and after must match; a picture that stayed blank would change it. The blank frame after the loss is the
// known-positive control that the digest really notices an empty picture. And a new picture that never goes
// through the store at all fails `src/render/art-store.guard.test.ts` in the fast tier.

import { holdsLimit, PLAY_FRAME_LIMIT } from '../src/game/frame-budget.ts'

/** The levels the criterion names, in its order. B-1 is the bonus world's own room, `test-b-1` on this build. */
const PICTURE_LEVELS = ['1-1', '2-1', '3-1', '3-B', '4-1', '5-1', '5-B', 'test-b-1']

/** A digest of the play canvas (or a box of it) and how many of its bytes are not zero. */
async function canvasDigest(page, box = null) {
  return page.evaluate((box) => {
    const c = document.getElementById('game')
    const ctx = c.getContext('2d')
    const x = box ? box.x : 0
    const y = box ? box.y : 0
    const w = box ? box.w : c.width
    const h = box ? box.h : c.height
    const d = ctx.getImageData(x, y, w, h).data
    let a = 0x811c9dc5
    let nonZero = 0
    for (let i = 0; i < d.length; i++) {
      a = Math.imul(a ^ d[i], 0x01000193)
      if (d[i] !== 0) nonZero++
    }
    return { digest: (a >>> 0).toString(16), nonZero }
  }, box)
}

/** A digest of every tile box in the level selection (rims, thumbnails and labels: all opaque and still). */
async function tilesDigest(page) {
  return page.evaluate(() => {
    const boxes = window.__echoSkyRun.tileBoxes()
    const c = document.getElementById('game')
    const ctx = c.getContext('2d')
    let a = 0x811c9dc5
    let nonZero = 0
    let bytes = 0
    for (const b of boxes) {
      const x = Math.max(0, Math.round(b.x))
      const y = Math.max(0, Math.round(b.y))
      const w = Math.min(c.width - x, Math.round(b.w))
      const h = Math.min(c.height - y, Math.round(b.h))
      if (w <= 0 || h <= 0) continue
      const d = ctx.getImageData(x, y, w, h).data
      for (let i = 0; i < d.length; i++) {
        a = Math.imul(a ^ d[i], 0x01000193)
        if (d[i] !== 0) nonZero++
      }
      bytes += d.length
    }
    return { digest: (a >>> 0).toString(16), nonZero, bytes, tiles: boxes.length }
  })
}

/** How many opaque pixels the painted sky layer holds. */
async function skyOpaque(page) {
  return page.evaluate(() => {
    const c = document.getElementById('sky')
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++
    return n
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function openPage(browser, errors, tag, url) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (err) => errors.push(`${tag}: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${tag}: ${msg.text()}`)
  })
  await page.goto(url, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 30000 })
  return page
}

async function graphics(page) {
  return page.evaluate(() => window.__echoSkyRun.graphics())
}

/** Wait until two readings `gap` ms apart are the same digest; returns the digest. */
async function stableDigest(page, box, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  let previous = await canvasDigest(page, box)
  while (Date.now() < deadline) {
    await sleep(180)
    const next = await canvasDigest(page, box)
    if (next.digest === previous.digest) return next
    previous = next
  }
  return previous
}

/**
 * One reset: the real GPU process crash where the runner loses its contexts, else the store's own loss and
 * restore. Holds the loss for `holdMs` when the store's loss is used, so the pause line can be observed.
 * Returns { kind, lostAt, restoredAt, blank } with ms from the start, and the picture digest while blank.
 */
async function resetGraphics(page, cdp, real, measure = () => canvasDigest(page, null), holdMs = 0) {
  const started = Date.now()
  if (real) {
    try {
      await cdp.send('Browser.crashGpuProcess')
    } catch {
      // The runner has no graphics process to crash: fall through to the store's loss.
    }
    let lostAt = null
    for (let i = 0; i < 80; i++) {
      const g = await graphics(page)
      if (g.lost) {
        lostAt = Date.now() - started
        break
      }
      await sleep(25)
    }
    if (lostAt !== null) {
      const blank = await measure()
      let restoredAt = null
      for (let i = 0; i < 240; i++) {
        const g = await graphics(page)
        if (!g.lost) {
          restoredAt = Date.now() - started
          break
        }
        await sleep(25)
      }
      if (restoredAt !== null) return { kind: 'real', lostAt, restoredAt, blank }
      return { kind: 'real-stuck', lostAt, restoredAt: null, blank }
    }
  }
  // The store's own loss and restore: blank every picture and send each canvas its own contextlost.
  await page.evaluate(() => window.__echoSkyRun.forceGraphicsLoss())
  let lostAt = null
  for (let i = 0; i < 40; i++) {
    const g = await graphics(page)
    if (g.lost) {
      lostAt = Date.now() - started
      break
    }
    await sleep(20)
  }
  if (holdMs > 0) await sleep(holdMs)
  const blank = await measure()
  await page.evaluate(() => window.__echoSkyRun.forceGraphicsRestore())
  let restoredAt = null
  for (let i = 0; i < 240; i++) {
    const g = await graphics(page)
    if (!g.lost) {
      restoredAt = Date.now() - started
      break
    }
    await sleep(20)
  }
  return { kind: 'store', lostAt, restoredAt, blank }
}

export async function graphicsResetChecks({ browser, URL, check }) {
  const errors = []
  let cdp = null
  try {
    cdp = await browser.newBrowserCDPSession()
  } catch {
    cdp = null
  }

  // ---- A. A running level: pause without a step, a plain line, held keys dropped, state and save untouched ----
  {
    const page = await openPage(browser, errors, 'force 1-1', `${URL}?level=1-1&vol=0&debug=0&audiolog=1`)
    await page.mouse.click(400, 300)
    await page.waitForFunction(() => window.__echoSkyRun.state().frames > 10, null, { timeout: 10000 })
    // Let the audio engine and the music come up, so the music can be seen stopping and going on.
    for (let i = 0; i < 120; i++) {
      const a = await page.evaluate(() => window.__echoSkyRun.audio())
      if (a.unlocked && a.ready && a.musicTime > 0) break
      await sleep(50)
    }
    await sleep(350)
    const before = await page.evaluate(() => ({
      state: window.__echoSkyRun.state(),
      save: JSON.stringify(localStorage),
      audio: window.__echoSkyRun.audio(),
      g: window.__echoSkyRun.graphics(),
    }))
    check(before.g.tracked > 0, 'the store keeps the pictures the game draws in advance', `${before.g.tracked} pictures`)
    check(before.g.lost === false, 'before the reset nothing is lost')

    await page.evaluate(() => {
      window.__lostAt = performance.now()
      window.__echoSkyRun.forceGraphicsLoss()
    })
    await page.keyboard.down('ArrowRight')
    await sleep(120)
    const early = await page.evaluate(() => ({
      g: window.__echoSkyRun.graphics(),
      st: window.__echoSkyRun.state(),
      line: document.getElementById('graphics-pause')?.textContent ?? null,
      since: performance.now() - window.__lostAt,
    }))
    check(early.g.lost === true, 'a graphics loss pauses the game')
    // Compare with the page's own time since the loss: a stall of the page itself can carry the check past
    // half a second before it reads the line.
    check(
      early.line === null || early.since >= 500,
      'no line before half a second',
      `line at ${early.since.toFixed(0)} ms since the loss`,
    )
    const keys = await page.evaluate(() => {
      const fire = (code) => {
        const event = new KeyboardEvent('keydown', { code, cancelable: true, bubbles: true })
        window.dispatchEvent(event)
        return event.defaultPrevented
      }
      return { f5: fire('F5'), f11: fire('F11'), f12: fire('F12'), tab: fire('Tab'), right: fire('ArrowRight') }
    })
    check(
      !keys.f5 && !keys.f11 && !keys.f12 && !keys.tab && keys.right,
      'keys the game does not use go to the browser during the wait',
      JSON.stringify(keys),
    )
    await sleep(Math.max(0, 700 - early.since))
    const held = await page.evaluate(() => ({
      g: window.__echoSkyRun.graphics(),
      st: window.__echoSkyRun.state(),
      line: document.getElementById('graphics-pause')?.textContent ?? null,
    }))
    check(held.g.pauseLine === true, 'after half a second a plain line is shown')
    check(held.line === 'THE PICTURE IS COMING BACK', 'the line is plain DOM text, no pre-drawn picture', String(held.line))
    check(held.st.frames === early.st.frames, 'no simulated frame runs while the picture is missing', `${early.st.frames} -> ${held.st.frames}`)
    check(held.st.x === early.st.x && held.st.y === early.st.y, 'position stays through the wait', `x ${early.st.x} y ${early.st.y}`)

    await page.evaluate(() => window.__echoSkyRun.forceGraphicsRestore())
    await page.waitForFunction(() => window.__echoSkyRun.graphics().lost === false, null, { timeout: 5000 })
    await sleep(450)
    const after = await page.evaluate(() => ({
      state: window.__echoSkyRun.state(),
      save: JSON.stringify(localStorage),
      audio: window.__echoSkyRun.audio(),
      g: window.__echoSkyRun.graphics(),
      line: document.getElementById('graphics-pause') ?? null,
    }))
    check(after.line === null, 'the plain line goes away when the picture is back')
    check(after.state.frames > held.st.frames, 'the game goes on after the picture is back', `${held.st.frames} -> ${after.state.frames}`)
    check(
      after.state.x === early.st.x && after.state.y === early.st.y && after.state.deaths === early.st.deaths,
      'run, position and deaths stay the same through the reset',
      `x ${after.state.x} y ${after.state.y} deaths ${after.state.deaths}`,
    )
    check(after.save === before.save, 'the save stays the same through the reset')
    check(after.g.repaints > before.g.repaints, 'the pictures were painted again', `${after.g.repaints - before.g.repaints} repainted, ${after.g.repaintMs.toFixed(0)} ms`)
    check(after.state.x === early.st.x, 'a key held during the pause does not fire afterwards')
    check(
      before.audio.unlocked ? after.audio.musicTime > before.audio.musicTime : true,
      'the music goes on after the reset',
      `${before.audio.musicTime.toFixed(2)} s -> ${after.audio.musicTime.toFixed(2)} s`,
    )
    await page.keyboard.up('ArrowRight')
    await page.keyboard.down('ArrowRight')
    await sleep(350)
    await page.keyboard.up('ArrowRight')
    const moved = await page.evaluate(() => window.__echoSkyRun.state().x)
    check(moved > after.state.x, 'the controls work again after the reset', `x ${after.state.x} -> ${moved.toFixed(1)}`)
    // A wait that never ends says what to do after ten seconds.
    await page.evaluate(() => window.__echoSkyRun.forceGraphicsLoss())
    await sleep(10200)
    const reload = await page.evaluate(() => ({
      lost: window.__echoSkyRun.graphics().lost,
      line: document.getElementById('graphics-pause')?.textContent ?? null,
    }))
    check(reload.lost && reload.line === 'RELOAD THE PAGE', 'after ten seconds the plain line says RELOAD THE PAGE', String(reload.line))
    await page.evaluate(() => window.__echoSkyRun.forceGraphicsRestore())
    await page.waitForFunction(() => window.__echoSkyRun.graphics().lost === false, null, { timeout: 5000 })
    await page.close()
  }

  // ---- B. The real graphics process reset where this runner has one ---------------------------------------
  let realWorks = false
  if (cdp !== null) {
    const page = await openPage(browser, errors, 'real 3-B', `${URL}?level=3-B&vol=0&debug=0`)
    await page.evaluate(() => window.__echoSkyRun.skipEntrance())
    await page.waitForFunction(() => window.__echoSkyRun.state().frames > 10, null, { timeout: 10000 })
    // A fresh, full frame window before the reset, so the game's own work per frame can be compared before
    // and after (the load's own first frames are not the run's).
    await page.evaluate(() => window.__echoSkyRun.resetFrameTimings())
    await page.waitForFunction(() => window.__echoSkyRun.frameTimings().samples >= 60, null, { timeout: 10000 })
    const before = await page.evaluate(() => ({
      state: window.__echoSkyRun.state(),
      save: JSON.stringify(localStorage),
      timings: window.__echoSkyRun.frameTimings(),
    }))
    // Pictures first shown later (boss, attacks, effects): after some seconds of the fight every live
    // picture is painted again from its recipe and compared with its pixels before the reset.
    await sleep(1500)
    const verifiedBefore = await page.evaluate(() => window.__echoSkyRun.verifyPictures())
    check(
      verifiedBefore.checked > 0 && verifiedBefore.mismatched.length === 0,
      'every live picture repaints to the same pixels (3-B running)',
      `${verifiedBefore.checked} checked, ${verifiedBefore.skippedDirty} waiting, ${verifiedBefore.mismatched.slice(0, 3).join(', ')}`,
    )
    const gBeforeReset = await graphics(page)
    const started = Date.now()
    let crashed = false
    try {
      await cdp.send('Browser.crashGpuProcess')
      crashed = true
    } catch {
      crashed = false
    }
    let lostAt = null
    let stateAtLost = null
    let saveAtLost = null
    if (crashed) {
      for (let i = 0; i < 80; i++) {
        const r = await page.evaluate(() => ({
          g: window.__echoSkyRun.graphics(),
          st: window.__echoSkyRun.state(),
          save: JSON.stringify(localStorage),
        }))
        if (r.g.lost) {
          lostAt = Date.now() - started
          stateAtLost = r.st
          saveAtLost = r.save
          break
        }
        await sleep(25)
      }
    }
    if (lostAt !== null) {
      let restoredAt = null
      let resumedAt = null
      let resumeState = null
      let resumeSave = null
      let framesMovedWhileViewLost = false
      const framesAtLost = stateAtLost.frames
      for (let i = 0; i < 240; i++) {
        const r = await page.evaluate(() => ({
          g: window.__echoSkyRun.graphics(),
          st: window.__echoSkyRun.state(),
          save: JSON.stringify(localStorage),
        }))
        // A simulated frame may run again once the two views and the pictures on screen are back; never while
        // a view canvas is still lost.
        if (r.g.viewLost && r.st.frames !== framesAtLost) framesMovedWhileViewLost = true
        if (resumedAt === null && r.st.frames > framesAtLost) {
          resumedAt = Date.now() - started
          resumeState = r.st
          resumeSave = r.save
        }
        if (!r.g.lost && restoredAt === null) restoredAt = Date.now() - started
        // All contexts back and a frame run again are both needed: the restore frame itself does not step.
        if (restoredAt !== null && resumedAt !== null) break
        await sleep(25)
      }
      if (restoredAt === null) {
        // Lost and never restored is a failure, not "this runner has no graphics card".
        check(false, 'the real reset restores the contexts it lost', `lost at ${lostAt} ms, never restored`)
      }
      if (resumedAt === null) {
        check(false, 'the real reset brings the picture back', `lost at ${lostAt} ms, no frame ran again`)
      }
      if (restoredAt !== null && resumedAt !== null) {
        realWorks = true
        await sleep(400)
        const after = await page.evaluate(() => ({
          state: window.__echoSkyRun.state(),
          save: JSON.stringify(localStorage),
          g: window.__echoSkyRun.graphics(),
        }))
        // Frame times after the reset: a fresh window once the resume stall is past.
        await page.evaluate(() => window.__echoSkyRun.resetFrameTimings())
        await page.waitForFunction(() => window.__echoSkyRun.frameTimings().samples >= 60, null, { timeout: 10000 })
        const afterTimings = await page.evaluate(() => window.__echoSkyRun.frameTimings())
        check(
          true,
          'this runner loses its canvases when the graphics process is reset',
          `lost ${lostAt} ms, picture back ${resumedAt} ms, contexts back ${restoredAt} ms`,
        )
        check(
          !framesMovedWhileViewLost,
          'the real reset runs no simulated frame while a view canvas is lost',
          `frames ${framesAtLost}`,
        )
        check(
          after.state.frames > resumeState.frames,
          'the game goes on after the real reset',
          `${resumeState.frames} -> ${after.state.frames}`,
        )
        const snap = await page.evaluate(() => window.__echoSkyRun.graphicsResume())
        check(
          snap.lost !== null &&
            snap.resumed !== null &&
            snap.lost.frames === snap.resumed.frames &&
            snap.lost.x === snap.resumed.x &&
            snap.lost.y === snap.resumed.y &&
            snap.lost.deaths === snap.resumed.deaths,
          'run, position and deaths stay the same through the real reset',
          snap.lost && snap.resumed
            ? `frames ${snap.lost.frames} -> ${snap.resumed.frames}, x ${snap.lost.x} -> ${snap.resumed.x}, y ${snap.lost.y} -> ${snap.resumed.y}`
            : 'no snapshot',
        )
        check(resumeSave === saveAtLost, 'the save stays the same through the real reset')
        check(
          after.g.repaints > gBeforeReset.repaints && after.g.repaintMs > gBeforeReset.repaintMs,
          'the real reset paints the pictures again',
          `${after.g.repaints - gBeforeReset.repaints} pictures, ${(after.g.repaintMs - gBeforeReset.repaintMs).toFixed(0)} ms`,
        )
        check(
          holdsLimit(before.timings.work, PLAY_FRAME_LIMIT) && holdsLimit(afterTimings.work, PLAY_FRAME_LIMIT),
          'the game\'s own work per frame holds the budget before and after the reset in 3-B',
          `work p99 ${before.timings.work.p99Ms.toFixed(1)} ms -> ${afterTimings.work.p99Ms.toFixed(1)} ms, gap p99 ${before.timings.p99Ms.toFixed(1)} ms -> ${afterTimings.p99Ms.toFixed(1)} ms`,
        )
        const verifiedAfter = await page.evaluate(() => window.__echoSkyRun.verifyPictures())
        check(
          verifiedAfter.checked > 0 && verifiedAfter.mismatched.length === 0,
          'every repainted picture matches its recipe after the reset (3-B)',
          `${verifiedAfter.checked} checked, ${verifiedAfter.skippedDirty} waiting, ${verifiedAfter.mismatched.slice(0, 3).join(', ')}`,
        )
        console.log(
          `  measured: real reset — lost at ${lostAt} ms, picture back at ${resumedAt} ms, contexts back at ${restoredAt} ms, repainting ${(after.g.repaintMs - gBeforeReset.repaintMs).toFixed(0)} ms`,
        )
      }
    }
    if (!realWorks && lostAt === null) {
      console.log('  the graphics process reset did not reach the page on this runner; the store loss is used instead')
    }
    await page.close()
  }

  // ---- C. The picture comes back whole in every named level and in the level selection ---------------------
  for (const id of PICTURE_LEVELS) {
    const page = await openPage(browser, errors, `picture ${id}`, `${URL}?level=${id}&vol=0&debug=0&freeze=1`)
    await sleep(900)
    const before = await stableDigest(page, null)
    const g0 = await graphics(page)
    // Every live picture in this level paints again from its recipe to the same pixels (not only the start view).
    const verified = await page.evaluate(() => window.__echoSkyRun.verifyPictures())
    check(
      verified.checked > 0 && verified.mismatched.length === 0,
      `${id}: every live picture repaints to the same pixels`,
      `${verified.checked} checked, ${verified.skippedDirty} waiting, ${verified.mismatched.slice(0, 3).join(', ')}`,
    )
    // One real GPU crash is enough per browser (Chromium stops restoring after several), and it is spent in
    // the running-level check above; the picture checks use the store's own loss, the same handlers and repaint.
    const started = Date.now()
    const result = await resetGraphics(page, cdp, false)
    check(
      result.blank.digest !== before.digest && result.blank.nonZero === 0,
      `${id}: the loss blanks the picture (control)`,
      `${result.blank.nonZero} painted bytes`,
    )
    const back = await waitForDigest(page, null, before.digest, 6000)
    const completeMs = Date.now() - started
    const g1 = await graphics(page)
    check(
      back,
      `${id}: the complete picture is back after the reset`,
      `complete ${completeMs} ms, repainted ${(g1.repaintMs - g0.repaintMs).toFixed(0)} ms, ${g1.repaints - g0.repaints} pictures`,
    )
    if (result.restoredAt !== null) {
      console.log(
        `  measured: ${id} — ${result.kind} reset, contexts back ${result.restoredAt} ms after it began, complete picture ${completeMs} ms, repainting ${(g1.repaintMs - g0.repaintMs).toFixed(0)} ms`,
      )
    }
    if (id === '1-1') {
      // Loss and restore both between two frames: no frame waits, but the views still get their state back.
      await page.evaluate(() => {
        window.__echoSkyRun.forceGraphicsLoss()
        window.__echoSkyRun.forceGraphicsRestore()
      })
      await sleep(200)
      const quick = await waitForDigest(page, null, before.digest, 3000)
      check(quick, '1-1: a loss and restore between two frames leaves the picture whole')
    }
    await page.close()
  }

  // ---- D. The level selection (the tile view): its panel and thumbnails are whole again ---------------------
  {
    const page = await openPage(browser, errors, 'picture tiles', `${URL}?vol=0&debug=0`)
    await sleep(1500)
    const tiles = await page.evaluate(() => window.__echoSkyRun.tileBoxes().length)
    check(tiles > 0, 'the tile view draws its tiles', `${tiles} tiles`)
    const verifiedTiles = await page.evaluate(() => window.__echoSkyRun.verifyPictures())
    check(
      verifiedTiles.checked > 0 && verifiedTiles.mismatched.length === 0,
      'every live picture repaints to the same pixels (level selection)',
      `${verifiedTiles.checked} checked, ${verifiedTiles.skippedDirty} waiting, ${verifiedTiles.mismatched.slice(0, 3).join(', ')}`,
    )
    const before = await tilesDigest(page)
    const g0 = await graphics(page)
    const started = Date.now()
    const result = await resetGraphics(page, cdp, false, () => tilesDigest(page))
    check(
      result.blank.digest !== before.digest && result.blank.nonZero === 0,
      'level selection: the loss blanks the tiles (control)',
      `${result.blank.nonZero} painted bytes`,
    )
    const back = await waitForTilesDigest(page, before.digest, 8000)
    const completeMs = Date.now() - started
    const sky = await skyOpaque(page)
    const g1 = await graphics(page)
    check(
      back,
      'level selection: the complete tiles and thumbnails are back after the reset',
      `complete ${completeMs} ms, repainted ${(g1.repaintMs - g0.repaintMs).toFixed(0)} ms`,
    )
    check(sky > 100000, 'level selection: the painted sky is back too', `${sky} opaque pixels`)
    const world = await canvasDigest(page, null)
    check(world.nonZero > 10000, 'level selection: the live preview behind the tiles is back too', `${world.nonZero} painted bytes`)
    if (result.restoredAt !== null) {
      console.log(
        `  measured: level selection — ${result.kind} reset, contexts back ${result.restoredAt} ms after it began, complete picture ${completeMs} ms, repainting ${(g1.repaintMs - g0.repaintMs).toFixed(0)} ms`,
      )
    }
    await page.close()
  }

  check(errors.length === 0, 'no console errors in the graphics-reset checks', errors.slice(0, 3).join(' | '))
}

async function waitForTilesDigest(page, wanted, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const d = await tilesDigest(page)
    if (d.digest === wanted) return true
    await sleep(50)
  }
  return false
}

async function waitForDigest(page, box, wanted, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const d = await canvasDigest(page, box)
    if (d.digest === wanted) return true
    await sleep(25)
  }
  return false
}
