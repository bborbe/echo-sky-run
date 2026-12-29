// The key names a level's hint text uses. Hint strings carry placeholders ({echo}, {run}, {jump},
// {up}, {down}, {left}, {right}) so the line shown names the control the player has really set, on
// the device in use. With the default keys the rendered line is exactly the words it always was.

import { keyName, type Bindings } from './bindings.ts'
import { padButtonName } from './gamepad.ts'

/** The control names a hint can name, on the device in use. */
export interface HintNames {
  readonly echo: string
  readonly run: string
  readonly jump: string
  readonly up: string
  readonly down: string
  readonly left: string
  readonly right: string
}

/** A keyboard direction as a hint shows it: the arrows for the arrow keys, else the key's name. */
function hintKey(code: string): string {
  if (code === 'ArrowLeft') return '←'
  if (code === 'ArrowRight') return '→'
  return keyName(code)
}

/** The names for the bindings and device in use. Pad Up and Down have no binding row of their own. */
export function hintNames(isPad: boolean, bindings: Bindings): HintNames {
  if (isPad) {
    return {
      echo: padButtonName('echo'),
      run: padButtonName('run'),
      jump: padButtonName('jump'),
      up: 'D-pad ↑',
      down: 'D-pad ↓',
      left: padButtonName('left'),
      right: padButtonName('right'),
    }
  }
  const name = (action: keyof HintNames): string => hintKey(bindings[action][0] ?? '')
  return { echo: name('echo'), run: name('run'), jump: name('jump'), up: name('up'), down: name('down'), left: name('left'), right: name('right') }
}

/** Replace the placeholders in a hint line with the control names. */
export function renderHint(text: string, names: HintNames): string {
  return text.replace(/\{(echo|run|jump|up|down|left|right)\}/g, (_, key: keyof HintNames) => names[key])
}
