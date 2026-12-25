// When the lamp hint's line belongs on screen: only while the play field is showing. The pause menu,
// the settings, the results, the ending and the controls card each take the screen over, and the hint
// must not sit on top of them.

import type { GameScreen } from '../ui/screens.ts'

/** True when the lamp hint's line is shown: the hint applies, the level is being played, no controls card is open. */
export function lampHintShown(lampHint: boolean, screen: GameScreen, controlsOpen: boolean): boolean {
  return lampHint && screen === 'level' && !controlsOpen
}
