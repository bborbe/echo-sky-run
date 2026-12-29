/**
 * The guard behind "a tool plays a level under the level's own rules".
 *
 * A tool that builds a sim without them still runs, so nothing else goes red: it checks, records or
 * previews a level the game does not have. Most of the work is the compiler's: the profile, spec and
 * option types and every function that builds a sim for a caller REQUIRE the rules, so leaving them out is
 * a `tsc` error. This file covers the two things the compiler cannot see in the non-test source under
 * `src/`:
 *
 *   1. a call of `createSim`, whose rules stay optional for its hundreds of test calls, without them;
 *   2. a new optional parameter or property typed `SimRules` or `ProfileRules`, which would let the next
 *      caller leave them out in silence.
 *
 * It does not judge the rules that are passed: a deliberate `{}` or another level's rules get through.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { flagRules, profileRules, type RuleMeta } from './level-rules.ts'
import { findLevel, LEVEL_CATALOGUE } from './catalogue.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom, testRoomEntry, type TestRoomModule } from './test-rooms.ts'

/** The places where rules may be left out, and why that is right. */
const OPTIONAL_RULES: Readonly<Record<string, string>> = {
  'game/sim.ts createSim rules': 'most tests build a bare sim; rule 1 covers the other callers',
  'toolkit/autopilot.ts AutopilotOptions rules': 'only overrides the rules the profile must have',
}

const CREATE_SIM_RULES_INDEX = 2

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node)
  node.forEachChild((child) => walk(child, visit))
}

/** The nearest named thing around a node, so a finding can be listed without a line number. */
function ownerOf(node: ts.Node): string {
  for (let at: ts.Node | undefined = node.parent; at !== undefined; at = at.parent) {
    const name = (at as { readonly name?: ts.Node }).name
    if (name !== undefined && ts.isIdentifier(name)) return name.text
  }
  return '?'
}

/** Rule 1: the calls of `createSim` in one file that pass no rules. */
function callsWithoutRules(source: ts.SourceFile): string[] {
  const names = new Set(['createSim'])
  walk(source, (node) => {
    // `import { createSim as start }` is still `createSim`.
    if (ts.isImportSpecifier(node) && node.propertyName?.text === 'createSim') names.add(node.name.text)
  })
  const found: string[] = []
  walk(source, (node) => {
    if (!ts.isCallExpression(node)) return
    const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression
    if (!ts.isIdentifier(callee) || !names.has(callee.text)) return
    const rules = node.arguments[CREATE_SIM_RULES_INDEX]
    if (rules === undefined || rules.getText() === 'undefined') {
      found.push(`${source.fileName}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`)
    }
  })
  return found
}

/** Rule 2: the optional places in one file that are typed as rules. */
function optionalRules(source: ts.SourceFile): string[] {
  const found: string[] = []
  walk(source, (node) => {
    if (!ts.isParameter(node) && !ts.isPropertySignature(node) && !ts.isPropertyDeclaration(node)) return
    // `{ map, rules }: { map: TileMap; rules?: SimRules }`: the property inside is the optional place.
    const initializer = ts.isPropertySignature(node) ? undefined : node.initializer
    if (node.type === undefined || (ts.isTypeLiteralNode(node.type) && initializer === undefined)) return
    const type = node.type.getText()
    if (!/\b(SimRules|ProfileRules)\b/.test(type)) return
    if (node.questionToken !== undefined || initializer !== undefined || /\bundefined\b/.test(type)) {
      found.push(`${source.fileName} ${ownerOf(node)} ${node.name.getText()}`)
    }
  })
  return found
}

const SRC = fileURLToPath(new URL('..', import.meta.url))

function parse(name: string, text: string): ts.SourceFile {
  return ts.createSourceFile(name, text, ts.ScriptTarget.ES2023, true)
}

function sources(): ts.SourceFile[] {
  return readdirSync(SRC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts'))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => parse(relative(SRC, path).replaceAll('\\', '/'), readFileSync(path, 'utf8')))
}

describe('no tool can leave a level’s rules out in silence', () => {
  const files = sources()

  it('every createSim call outside the tests passes rules', () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.flatMap(callsWithoutRules)).toEqual([])
  })

  it('no parameter or property typed as rules is optional, outside the list', () => {
    expect(files.flatMap(optionalRules).sort()).toEqual(Object.keys(OPTIONAL_RULES).sort())
  })

  // The controls: each scan has to find what is planted for it.
  it.each([
    ['no rules', 'export const tool = (map: TileMap) => createSim(map)'],
    ['only assists', 'export const sim = createSim(map, assists)'],
    ['undefined', 'export const sim = createSim(map, undefined, undefined)'],
    ['a renamed import', "import { createSim as start } from '../game/sim.ts'\nstart(map)"],
    ['a namespace import', "import * as game from '../game/sim.ts'\ngame.createSim(map)"],
  ])('catches a createSim call with %s', (_what, text) => {
    expect(callsWithoutRules(parse('planted.ts', text))).toHaveLength(1)
  })

  it.each([
    ['parameter', 'function tool(map: TileMap, simRules?: SimRules) {}', 'tool simRules'],
    ['default', 'function tool(map: TileMap, rules: SimRules = {}) {}', 'tool rules'],
    ['factory', 'const tool = (rulesFor?: () => SimRules) => rulesFor', 'tool rulesFor'],
    ['union', 'function tool(rules: ProfileRules | undefined) {}', 'tool rules'],
    ['interface', 'interface Options { readonly rules?: SimRules }', 'Options rules'],
    ['type alias', 'type Options = { rules?: SimRules }', 'Options rules'],
    ['inline options', 'function tool(o: { rules?: SimRules }) {}', 'o rules'],
    ['destructured options', 'function tool({ map, rules }: { map: TileMap; rules?: SimRules }) {}', 'tool rules'],
    ['constructor', 'class Tool { constructor(map: TileMap, rules?: SimRules) {} }', 'Tool rules'],
  ])('catches an optional %s typed as rules', (_what, text, where) => {
    expect(optionalRules(parse('planted.ts', text))).toEqual([`planted.ts ${where}`])
  })

  it('accepts required rules that are passed on', () => {
    const tool = parse('planted.ts', 'function tool(map: TileMap, rules: SimRules) { return createSim(map, undefined, rules) }')
    expect([...callsWithoutRules(tool), ...optionalRules(tool)]).toEqual([])
  })
})

describe('a profile or spec agrees with its level’s LEVEL_META', () => {
  const modules = {
    ...import.meta.glob<Record<string, unknown>>('./*.route.ts', { eager: true }),
    ...import.meta.glob<Record<string, unknown>>('./*.spec.ts', { eager: true }),
  }
  type Carrier = Pick<LevelToolkitProfile | LevelSpec, 'id' | 'rows' | 'rules'>
  const isCarrier = (value: unknown): value is Carrier =>
    typeof value === 'object' && value !== null && 'id' in value && 'rows' in value

  const carriers: { readonly where: string; readonly value: Carrier }[] = [
    ...Object.entries(modules).flatMap(([file, module]) =>
      Object.entries(module).flatMap(([name, value]) => (isCarrier(value) ? [{ where: `${file} ${name}`, value }] : [])),
    ),
    ...FUN_LEVELS.map((f) => ({ where: `FUN_LEVELS ${f.id}`, value: f.profile })),
    ...RATING_INPUTS.map((r) => ({ where: `RATING_INPUTS ${r.id}`, value: r.profile })),
  ]

  it('carries exactly the rules the game gives the level', () => {
    // 7 route profiles, 5 specs, 6 fun rows, 6 rating rows: a glob that matched nothing would pass.
    expect(carriers.length).toBeGreaterThanOrEqual(24)
    for (const { where, value } of carriers) {
      // A test room is not in the catalogue: its rules come from the room's own metadata.
      if (value.id.startsWith('test-')) {
        const room = findTestRoom(value.id)
        expect(room, where).toBeDefined()
        expect(value.rules, where).toEqual(flagRules(room!))
        continue
      }
      expect(findLevel(value.id), where).toBeDefined()
      expect(value.rules, where).toEqual(simRulesFor(value.id))
    }
  })

  it('reads one set of rules for the game and the toolkit', () => {
    for (const level of LEVEL_CATALOGUE) {
      const { boss, ...flags } = simRulesFor(level.id)
      expect(flagRules(level), level.id).toEqual(flags)
      if (boss === undefined) expect(profileRules(level), level.id).toEqual(flags)
      else expect(() => profileRules(level), level.id).toThrow(/has a boss/)
    }
  })
})

/**
 * Levels with glow wells and no warp: the solver keys a well's state only on a warp level.
 */
function wellsWithoutWarp(
  levels: readonly { readonly id: string; readonly warp?: boolean; readonly wells?: readonly unknown[] }[],
): string[] {
  return levels.filter((level) => level.wells !== undefined && level.warp !== true).map((level) => level.id)
}

it('no catalogue level declares glow wells without the warp rule', () => {
  expect(wellsWithoutWarp(LEVEL_CATALOGUE)).toEqual([])
})

it('the glow-well guard still fails for a level with wells and no warp', () => {
  const well = [{ coin: { col: 0, row: 0 }, gate: { col: 1, row: 0 } }]
  // A positive control: the guard flags a level with wells and no warp…
  expect(wellsWithoutWarp([{ id: 'test-no-warp-well', wells: well }])).toEqual(['test-no-warp-well'])
  // …and lets one with the warp through.
  expect(wellsWithoutWarp([{ id: 'test-warp-well', warp: true, wells: well }])).toEqual([])
  expect(wellsWithoutWarp([{ id: 'plain' }])).toEqual([])
})

describe('a test room keeps every rule it declares', () => {
  // The modules themselves, not `TEST_ROOMS`: that list is what is under test.
  const rooms = Object.values(import.meta.glob<TestRoomModule>('./test/*.level.ts', { eager: true }))

  it('from its module to the sim', () => {
    expect(rooms.length).toBeGreaterThan(10)
    for (const { LEVEL_META } of rooms) {
      expect(findTestRoom(LEVEL_META.id), LEVEL_META.id).toMatchObject(LEVEL_META)
      // A boss is state, not a flag: it is a fresh hook on the sim rules, never a `flagRules` entry.
      const { boss, ...flags } = simRulesFor(LEVEL_META.id)
      expect(flagRules(LEVEL_META), LEVEL_META.id).toEqual(flags)
      expect(boss !== undefined, LEVEL_META.id).toBe(LEVEL_META.boss === true)
    }
  })

  it('also the rules no room declares yet', () => {
    // `Required` makes a new `RuleMeta` field a compile error here until it is listed.
    const LEVEL_META: Required<RuleMeta> & { readonly name: string } = {
      id: 'test-every-rule',
      name: 'EVERY RULE',
      echoMomentum: true,
      echoStillBelowPxF: 1,
      echoByRunKey: true,
      gullGuards: true,
      beetleWaitWide: true,
      gateCues: [{ switchCol: 1, gateCol: 2 }],
      cargo: [{ look: 'pallet', col: 1, row: 1, cols: 2, rows: 1, path: { axis: 'x', tiles: 1, speed: 1, holdF: 10 } }],
      warp: true,
      oneEcho: true,
      wells: [{ coin: { col: 0, row: 0 }, gate: { col: 1, row: 0 } }],
      updrafts: [{ col: 0, row: 0, cols: 1, rows: 1 }],
      windZones: [{ col: 1, row: 1, cols: 2, rows: 1, dir: -1 }],
      echoMouths: [{ slit: { x: 16, y: 124, w: 128, h: 13 }, minX: 112, frontPx: 24, reachY: 16, inset: 10 }],
      smoothPendulums: [{ col: 1, row: 0 }],
      plates: [{ col: 2, row: 0 }],
      echoLimit: 2,
      echoRooms: [
        { echoes: 1, picture: 'stands', sign: { col: 0, row: 0 }, won: [{ col: 0, row: 0, cols: 1, rows: 1 }] },
      ],
      wholeGhostPresses: true,
      goggles: { maxEchoes: 2, lifeF: 360 },
      wallSignOnGround: true,
      shutGateRefusesEcho: true,
      pairedLatch: true,
      gearHoleNoRoom: true,
      superFlagCol: 3,
      shutGatePush: true,
      lampHint: true,
      boss: true,
      bossId: 'ferry',
    }
    expect(testRoomEntry({ LEVEL_META, LEVEL_ROWS: ['S.F'] })).toEqual({ ...LEVEL_META, rows: ['S.F'] })
  })
})
