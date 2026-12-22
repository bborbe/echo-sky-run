/**
 * Renders sounds off the main thread. On `startup` it posts them in the order they are needed: the effects
 * first (small, needed at the first input), then the music bank (World 1's loop, the boss theme and the
 * ending). Any other track is rendered only on `render-track`; one that arrives during the startup render
 * waits its turn. Rendering music on the main thread would stall a frame.
 */
import { EXTRA_TRACKS, renderEffects, renderMusicBank } from './bank.ts'
import type { BankMessage, RenderRequest } from './engine.ts'

interface WorkerScope {
  postMessage(message: BankMessage, transfer: Transferable[]): void
  onmessage: ((event: MessageEvent<RenderRequest>) => void) | null
}

const scope = self as unknown as WorkerScope

scope.onmessage = ({ data }) => {
  if (data.kind === 'render-track') {
    const samples = EXTRA_TRACKS[data.track]()
    scope.postMessage({ kind: 'music-track', track: data.track, samples }, [samples.buffer])
    return
  }
  const fx = renderEffects()
  scope.postMessage(
    { kind: 'effects', bank: fx },
    Object.values(fx.effects).map((samples) => samples.buffer),
  )
  const music = renderMusicBank()
  scope.postMessage({ kind: 'music', bank: music }, [music.music.buffer, music.boss.buffer])
}
