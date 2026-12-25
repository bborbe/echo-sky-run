import { it } from 'vitest'
import { paintDuctRoom } from './test-clockmaker-duct-picture.ts'

it('writes the plain picture of the duct room to /tmp/w5-duct/room4-duct.png', () => {
  const path = paintDuctRoom()
  console.log(`PICTURE ${path}`)
})
