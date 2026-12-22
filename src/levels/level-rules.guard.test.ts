/**
 * The guard behind "a tool plays a level under the level's own rules".
 *
 * A tool that builds a sim without them still runs, so nothing else goes red: it checks, records or
 * previews a level the game does not have. This file reads every non-test source file under `src/` and
 * fails when a call that could carry the rules does not. It finds the functions to watch by their
 * signature (a `rules` or `rulesFor` parameter, or an options type with such a field) instead of by a
 * list, so a tool written tomorrow is covered on the day it is written.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { flagRules, profileRules } from './level-rules.ts'
import { findLevel, LEVEL_CATALOGUE } from './catalogue.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { simRulesFor } from './sim-rules.ts'
import { TEST_ROOMS } from './test-rooms.ts'

/** Calls that start a level with no rules at all. Add a file only with the reason it is right. */
const WITHOUT_RULES: Readonly<Record<string, string>> = {
  'levels/fun-calibration.ts profile': 'frozen copies of 1-1 to 1-4 at the calibration build, an oracle that must not follow the levels',
}

/** Calls whose rules are written out by hand instead of read from the level, and why that is right. */
const HAND_WRITTEN: Readonly<Record<string, string>> = {
  'boss/baron.autopilot.ts createSim': 'the caller needs the boss field itself, to read the fight it drives',
  'boss/ferrier.autopilot.ts createSim': 'needs the boss field, and has the momentum Echo off as its failing control',
  'levels/setpiece.autopilot.ts createSim': 'has the momentum Echo off as its failing control',
  'game/preview-run.ts createSim': "the level's own rules minus the boss, which the preview's autopilot cannot fight",
}

const RULE_NAMES = new Set(['rules', 'rulesFor'])

interface Finding {
  /** `<file> <callee>` — the key both allow-lists use. */
  readonly key: string
  readonly line: number
  readonly kind: 'without' | 'hand-written'
}

/** What a function's signature says about where its rules go. */
interface Taker {
  readonly index: number
  /** `argument`: the parameter is the rules. `field`: the parameter is an object that has them. */
  readonly via: 'argument' | 'field'
}

function parse(files: Readonly<Record<string, string>>): ts.SourceFile[] {
  return Object.entries(files).map(([name, text]) => ts.createSourceFile(name, text, ts.ScriptTarget.ES2023, true))
}

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node)
  node.forEachChild((child) => walk(child, visit))
}

function nameOf(node: ts.Node | undefined): string | undefined {
  return node !== undefined && (ts.isIdentifier(node) || ts.isStringLiteral(node)) ? node.text : undefined
}

function hasRulesField(node: ts.ObjectLiteralExpression): boolean {
  return node.properties.some((p) => ts.isSpreadAssignment(p) || RULE_NAMES.has(nameOf(p.name) ?? ''))
}

/** The interfaces that carry rules, by name: `LevelToolkitProfile`, `ReachOptions`, `FuzzOptions`, … */
function ruleInterfaces(sources: readonly ts.SourceFile[]): Set<string> {
  const names = new Set<string>()
  for (const source of sources) {
    walk(source, (node) => {
      if (ts.isInterfaceDeclaration(node) && node.members.some((m) => RULE_NAMES.has(nameOf(m.name) ?? ''))) names.add(node.name.text)
    })
  }
  return names
}

function takers(sources: readonly ts.SourceFile[], carriers: ReadonlySet<string>): Map<string, Taker> {
  const found = new Map<string, Taker>()
  const add = (name: string, parameters: ts.NodeArray<ts.ParameterDeclaration>): void => {
    const own = parameters.findIndex((p) => RULE_NAMES.has(nameOf(p.name) ?? ''))
    if (own >= 0) {
      found.set(name, { index: own, via: 'argument' })
      return
    }
    // The first carrier wins: `runAutopilot(profile, options)` has its rules on the profile, and the
    // options' `rules` only override them.
    const carrier = parameters.findIndex(
      (p) => p.type !== undefined && ts.isTypeReferenceNode(p.type) && carriers.has(p.type.typeName.getText()),
    )
    if (carrier >= 0) found.set(name, { index: carrier, via: 'field' })
  }
  for (const source of sources) {
    walk(source, (node) => {
      if (ts.isFunctionDeclaration(node) && node.name !== undefined) add(node.name.text, node.parameters)
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer !== undefined &&
        (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
      ) {
        add(node.name.text, node.initializer.parameters)
      }
    })
  }
  return found
}

/** Every call and every profile or spec literal that leaves out the rules it should carry. */
function scan(sources: readonly ts.SourceFile[]): Finding[] {
  const watched = takers(sources, ruleInterfaces(sources))
  const findings: Finding[] = []

  for (const source of sources) {
    // `import { createSim as start }` is still `createSim`.
    const aliases = new Map<string, string>()
    walk(source, (node) => {
      if (ts.isImportSpecifier(node) && node.propertyName !== undefined) aliases.set(node.name.text, node.propertyName.text)
    })
    const report = (node: ts.Node, name: string, kind: Finding['kind']): void => {
      findings.push({ key: `${source.fileName} ${name}`, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, kind })
    }

    walk(source, (node) => {
      if (ts.isObjectLiteralExpression(node)) {
        // A profile or a spec is known by its shape, so one written inline in a table is seen as well.
        const fields = new Set(node.properties.map((p) => nameOf(p.name)))
        if (fields.has('rows') && fields.has('echoAtX') && !hasRulesField(node)) report(node, 'profile', 'without')
        if (fields.has('rows') && fields.has('forbiddenSolutions') && !hasRulesField(node)) report(node, 'spec', 'without')
        return
      }
      if (!ts.isCallExpression(node)) return
      const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : nameOf(node.expression)
      if (callee === undefined) return
      const name = aliases.get(callee) ?? callee
      const taker = watched.get(name)
      if (taker === undefined) return
      const argument = node.arguments[taker.index]
      if (taker.via === 'field') {
        if (argument === undefined || (ts.isObjectLiteralExpression(argument) && !hasRulesField(argument))) report(node, name, 'without')
        return
      }
      const empty =
        argument === undefined ||
        nameOf(argument) === 'undefined' ||
        (ts.isObjectLiteralExpression(argument) && argument.properties.length === 0)
      if (empty) {
        report(node, name, 'without')
        return
      }
      let literal = false
      walk(argument, (inner) => {
        if (ts.isObjectLiteralExpression(inner) && inner.properties.length > 0) literal = true
      })
      if (literal) report(node, name, 'hand-written')
    })
  }
  return findings
}

const SRC = fileURLToPath(new URL('..', import.meta.url))

function sourceFiles(): Record<string, string> {
  const files: Record<string, string> = {}
  for (const entry of readdirSync(SRC, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) continue
    const path = join(entry.parentPath, entry.name)
    files[relative(SRC, path).replaceAll('\\', '/')] = readFileSync(path, 'utf8')
  }
  return files
}

describe('every tool that starts a level passes its rules', () => {
  const sources = parse(sourceFiles())
  const findings = scan(sources)

  it('has no call without rules, and no hand-written rules, outside the allow-lists', () => {
    const allowed = (f: Finding): boolean => f.key in (f.kind === 'without' ? WITHOUT_RULES : HAND_WRITTEN)
    expect(findings.filter((f) => !allowed(f)).map((f) => `${f.key} (line ${f.line}): ${f.kind} rules`)).toEqual([])
  })

  it('has no allow-list entry that no longer matches a call', () => {
    const keys = (kind: Finding['kind']): string[] => [...new Set(findings.filter((f) => f.kind === kind).map((f) => f.key))].sort()
    expect(keys('without')).toEqual(Object.keys(WITHOUT_RULES).sort())
    expect(keys('hand-written')).toEqual(Object.keys(HAND_WRITTEN).sort())
  })

  // The control: a scan that finds nothing proves nothing unless it finds what is planted in it.
  const planted = (text: string): string[] =>
    scan([...sources, ...parse({ 'toolkit/planted.ts': text })])
      .map((f) => f.key)
      .filter((key) => key.startsWith('toolkit/planted.ts'))

  it.each([
    ['a sim', 'export function tool(map: TileMap) { return createSim(map) }', 'createSim'],
    ['a sim with only assists', 'export const sim = createSim(map, assists)', 'createSim'],
    ['a sim with empty rules', 'export const sim = createSim(map, undefined, {})', 'createSim'],
    ['a renamed import', "import { createSim as start } from '../game/sim.ts'\nstart(map)", 'createSim'],
    ['a ghost', 'export const trace = buildGhostTrace(map, inputs)', 'buildGhostTrace'],
    ['a fuzz run', 'export const found = fuzzLevel(rows, { runs: 4 })', 'fuzzLevel'],
    ['a search', "export const r = solve({ rows, target: { kind: 'goal' }, echo: true, strip: true })", 'solve'],
    ['a new tool’s own caller', 'function mine(map: TileMap, rules?: SimRules) { return rules }\nmine(map)', 'mine'],
    ['a profile', "export const P: LevelToolkitProfile = { id: '9-9', rows, echoAtX: null }", 'profile'],
  ])('catches %s started without rules', (_what, text, name) => {
    expect(planted(text)).toEqual([`toolkit/planted.ts ${name}`])
  })

  it('accepts a tool that passes them', () => {
    expect(planted('export function tool(p: LevelToolkitProfile) { return createSim(profileMap(p), undefined, p.rules) }')).toEqual([])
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
      expect(findLevel(value.id), where).toBeDefined()
      expect(value.rules ?? {}, where).toEqual(simRulesFor(value.id))
    }
  })

  it('reads one set of rules for the game and the toolkit', () => {
    for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      const { boss, ...flags } = simRulesFor(level.id)
      expect(flagRules(level), level.id).toEqual(flags)
      if (boss === undefined) expect(profileRules(level), level.id).toEqual(flags)
      else expect(() => profileRules(level), level.id).toThrow(/has a boss/)
    }
  })
})
