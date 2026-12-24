import { describe, expect, it } from 'vitest'
import {
  DEBUG_COPY_KEY,
  debugToggle,
  debugVisible,
  readAutopilot,
  readEchoSpot,
  readFreeze,
  readGhosts,
  readLevel,
  readLoop,
  readSpawn,
  readTileRows,
  spawnQuery,
} from './overlay.ts'

describe('debug overlay visibility', () => {
  it('opens on ?debug=1 and on the ?dev=1 alias', () => {
    expect(debugVisible('?debug=1', false)).toBe(true)
    expect(debugVisible('?dev=1', false)).toBe(true)
  })

  it('stays shut on a plain production URL', () => {
    expect(debugVisible('', false)).toBe(false)
    expect(debugVisible('?level=1-1&x=10&y=20', false)).toBe(false)
  })

  it('is on by default in the dev build, and ?debug=0 overrides it there', () => {
    expect(debugVisible('', true)).toBe(true)
    expect(debugVisible('?debug=0', true)).toBe(false)
    expect(debugVisible('?debug=0', false)).toBe(false)
  })

  it('toggles on a backtick, and only on a clean one', () => {
    expect(debugToggle('Backquote', false, false, false)).toBe(true)
    expect(debugToggle('Backquote', true, false, false)).toBe(false)
    expect(debugToggle('Backquote', false, true, false)).toBe(false)
    expect(debugToggle('Backquote', false, false, true)).toBe(false)
    expect(debugToggle('KeyP', false, false, false)).toBe(false)
  })

  it('copies the spawn URL on O, so P stays the pause key', () => {
    expect(DEBUG_COPY_KEY).toBe('KeyO')
    expect(DEBUG_COPY_KEY).not.toBe('KeyP')
  })
})

describe('debug level', () => {
  it('reads the level id from ?level=, defaulting to 1-1', () => {
    expect(readLevel('?level=1-2')).toBe('1-2')
    expect(readLevel('?level=1-1&x=10&y=20')).toBe('1-1')
    expect(readLevel('')).toBe('1-1')
    expect(readLevel('?level=')).toBe('1-1')
  })
})

describe('debug spawn', () => {
  it('round-trips a spot through the URL', () => {
    const query = spawnQuery(123.4, 96.6)
    expect(query).toBe('?level=1-1&x=123&y=97')
    expect(readSpawn(query)).toEqual({ x: 123, y: 97 })
  })

  it('reads no spawn from a URL without a complete spot', () => {
    expect(readSpawn('')).toBeNull()
    expect(readSpawn('?level=1-1')).toBeNull()
    expect(readSpawn('?level=1-1&x=10')).toBeNull()
    expect(readSpawn('?level=1-1&x=abc&y=10')).toBeNull()
  })

  it('reads an Echo spot from ?echo=x,y and nothing from a malformed one', () => {
    expect(readEchoSpot('?level=1-1&echo=870,40')).toEqual({ x: 870, y: 40 })
    expect(readEchoSpot('?level=1-1')).toBeNull()
    expect(readEchoSpot('?echo=870')).toBeNull()
    expect(readEchoSpot('?echo=870,')).toBeNull()
    expect(readEchoSpot('?echo=a,b')).toBeNull()
  })

  it('freezes only on ?freeze=1, so a shot is a still frame', () => {
    expect(readFreeze('?level=1-1&x=10&y=20&freeze=1')).toBe(true)
    expect(readFreeze('?level=1-1&x=10&y=20')).toBe(false)
    expect(readFreeze('?freeze=0')).toBe(false)
    expect(readFreeze('')).toBe(false)
  })

  it('hands the level to the autopilot only on ?autopilot=1', () => {
    expect(readAutopilot('?level=1-1&autopilot=1')).toBe(true)
    expect(readAutopilot('?autopilot=1')).toBe(true)
    expect(readAutopilot('?level=1-1')).toBe(false)
    expect(readAutopilot('?autopilot=0')).toBe(false)
    expect(readAutopilot('?autopilot=yes')).toBe(false)
    expect(readAutopilot('')).toBe(false)
  })

  it('stays a single recorded clear unless ?loop=1 opts in', () => {
    expect(readLoop('?autopilot=1')).toBe(false)
    expect(readLoop('?level=1-1&autopilot=1&vol=0')).toBe(false)
    expect(readLoop('?autopilot=1&loop=0')).toBe(false)
  })

  it('loops on ?loop=1, so one page load clears over and over', () => {
    expect(readLoop('?autopilot=1&loop=1')).toBe(true)
    expect(readLoop('?level=1-1&autopilot=1&loop=1&vol=0')).toBe(true)
  })

  it('never loops without the autopilot, so loop on its own turns nothing on', () => {
    expect(readLoop('?loop=1')).toBe(false)
    expect(readLoop('?level=1-1')).toBe(false)
    expect(readLoop('')).toBe(false)
  })
})

describe('readGhosts', () => {
  it('parses the tiers it knows, tolerating spaces and case', () => {
    expect(readGhosts('?ghosts=author,gold')).toEqual(['author', 'gold'])
    expect(readGhosts('?ghosts=gold, Silver')).toEqual(['gold', 'silver'])
  })

  it('draws none when the parameter is absent or names no known tier', () => {
    // "All off" is the default, and a typo shows nothing rather than guessing a tier.
    expect(readGhosts('')).toEqual([])
    expect(readGhosts('?ghosts=')).toEqual([])
    expect(readGhosts('?ghosts=platinum')).toEqual([])
  })
})

describe('readTileRows', () => {
  it('reads the test-only row count from the URL, absent or malformed means the shipped list', () => {
    expect(readTileRows('?tileRows=6')).toBe(6)
    expect(readTileRows('?tileRows=5')).toBe(5)
    expect(readTileRows('')).toBe(0)
    expect(readTileRows('?tileRows=')).toBe(0)
    expect(readTileRows('?tileRows=abc')).toBe(0)
    expect(readTileRows('?tileRows=0')).toBe(0)
    expect(readTileRows('?tileRows=-2')).toBe(0)
    expect(readTileRows('?tileRows=2.5')).toBe(0)
    expect(readTileRows('?tileRows=99')).toBe(8)
  })
})
