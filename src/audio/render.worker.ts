/**
 * Renders every sound off the main thread and posts it in the order it is needed: the effects first
 * (small, needed at the first input), then the music bank (World 1's loop, the boss theme and the
 * ending), then World 3's loop on its own. Rendering music on the main thread would stall a frame.
 */
import { renderEffects, renderMusicBank } from './bank.ts'
import { renderPrismMusic } from './score.ts'
import type { BankMessage } from './engine.ts'

interface WorkerScope {
  postMessage(message: BankMessage, transfer: Transferable[]): void
  onmessage: ((event: MessageEvent) => void) | null
}

const scope = self as unknown as WorkerScope

scope.onmessage = () => {
  const fx = renderEffects()
  scope.postMessage(
    { kind: 'effects', bank: fx },
    Object.values(fx.effects).map((samples) => samples.buffer),
  )
  const music = renderMusicBank()
  scope.postMessage({ kind: 'music', bank: music }, [music.music.buffer, music.boss.buffer])
  // World 3's loop is posted separately, after the others, so its render never delays world 1's music.
  const prism = renderPrismMusic()
  scope.postMessage({ kind: 'music-track', track: 'world-3', samples: prism }, [prism.buffer])
}
