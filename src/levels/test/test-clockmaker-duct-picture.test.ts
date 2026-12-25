import { it } from 'vitest'
import { paintDuctPictures } from './test-clockmaker-duct-picture.ts'

it('writes the plain pictures of room 4 (the bellows duct) to /tmp/w5-duct/', () => {
  for (const p of paintDuctPictures()) console.log(`PICTURE ${p.path} ${p.width}x${p.height} — ${p.note}`)
})
