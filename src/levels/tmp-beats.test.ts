import { it } from 'vitest'
import { measureFun } from '../toolkit/fun.ts'
import { FUN_LEVELS } from './fun-levels.ts'
it('beats', () => {
  const row = FUN_LEVELS.find((l) => l.id === '2-S')!
  measureFun(row)
})
