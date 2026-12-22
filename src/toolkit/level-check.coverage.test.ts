/**
 * Every shipped level has a slow level check of its own, `level-check.<level>.slow.test.ts`.
 *
 * The slow files are found by their name, so nothing else would notice a level that has none.
 */
import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from '../levels/catalogue.ts'

/** Levels without a slow check, and why. Take a level off this list when it gets its file. */
const WITHOUT_SLOW_CHECK: Readonly<Record<string, string>> = {
  '1-B': 'a boss arena: no spec, the fight decides the clear',
  '1-S': 'has a spec but no slow check yet; `level1-S.toolkit.test.ts` covers the route',
  '2-B': 'a boss arena: no spec, the fight decides the clear',
  '2-S': 'a set piece without a spec',
  '4-1': 'unlisted: world 4 is not open yet',
  '4-B': 'unlisted: world 4 is not open yet, and a boss arena',
  '4-S': 'unlisted: world 4 is not open yet, and a set piece without a spec',
}

const files = import.meta.glob<string>('./level-check.*.slow.test.ts', { query: '?raw', import: 'default', eager: true })

/** The levels of `ids` that neither have a file which checks their own spec nor stand on the list. */
function unchecked(ids: readonly string[]): string[] {
  return ids.filter((id) => {
    const call = `levelCheck(LEVEL_${id.replace('-', '_')}_SPEC)`
    return !(id in WITHOUT_SLOW_CHECK) && !files[`./level-check.${id}.slow.test.ts`]?.includes(call)
  })
}

describe('the slow level checks', () => {
  const ids = LEVEL_CATALOGUE.map((level) => level.id)

  it('cover every shipped level that is not on the list of exceptions', () => {
    expect(unchecked(ids)).toEqual([])
  })

  it('are missed when a level has none', () => {
    expect(unchecked([...ids, '9-9'])).toEqual(['9-9'])
  })

  it('keep a list of exceptions that is still true', () => {
    const gone = Object.keys(WITHOUT_SLOW_CHECK).filter((id) => !ids.includes(id) || `./level-check.${id}.slow.test.ts` in files)
    expect(gone).toEqual([])
  })
})
