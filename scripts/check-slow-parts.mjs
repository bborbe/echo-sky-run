#!/usr/bin/env node
// Decides whether every slow-test part of this run ran and passed.
//
// The aggregate result of a matrix job can read `success` when a part was cancelled before it got a
// machine (github.com/orgs/community/discussions/211624), so the aggregate alone cannot gate a
// release or a nightly failure report. Each part writes `done` to its own job output after its tests
// passed; this check requires all of them AND the aggregate result to be `success`. A part that was
// cancelled, skipped or never got a machine leaves its output empty and fails the check.
//
// Usage: node scripts/check-slow-parts.mjs --parts 12 --result "$SLOW_RESULT" --done "$DONE"
//        [--test-result "$TEST_RESULT"]   (the release job: the fast test job too)
// `--done` is the comma-joined part outputs, in order (part1,part2,...). Exit 0 when every part ran
// and passed; exit 1 otherwise, printing what is missing.
import { argv } from 'node:process'

function arg(name) {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1] : undefined
}

const parts = Number(arg('parts') ?? '12')
const result = arg('result') ?? ''
const done = (arg('done') ?? '').split(',')
const testResult = arg('test-result')

const missing = []
if (result !== 'success') missing.push(`the slow job's result is "${result || 'empty'}", not "success"`)
if (testResult !== undefined && testResult !== 'success') missing.push(`the test job's result is "${testResult || 'empty'}", not "success"`)
if (done.length !== parts) missing.push(`${done.length} part outputs for ${parts} parts`)
const notDone = done.map((value, i) => (value === 'done' ? null : i + 1)).filter((i) => i !== null)
if (notDone.length > 0) missing.push(`part(s) not done: ${notDone.join(', ')}`)

if (missing.length === 0) {
  console.log(`every slow part ran and passed (${parts} of ${parts}, result ${result})`)
  process.exit(0)
}
console.error(`not every slow part ran and passed: ${missing.join('; ')}`)
process.exit(1)
