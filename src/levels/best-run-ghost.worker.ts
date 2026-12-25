/**
 * Builds and validates a stored best-run ghost trace off the main thread: an 18,000-frame run takes
 * about 60 ms on the laptop and 190–350 ms with the CPU slowed, so the replay stays off the frame.
 */
import type { BestRunGhostRequest, BestRunGhostResponse } from './best-run-ghost.ts'
import { validateStoredRun } from './best-run-ghost.ts'
import { parseLevel } from '../physics/tilemap.ts'

interface WorkerScope {
  postMessage(message: BestRunGhostResponse): void
  onmessage: ((event: MessageEvent<BestRunGhostRequest>) => void) | null
}

const scope = self as unknown as WorkerScope

scope.onmessage = ({ data }) => {
  const trace = validateStoredRun(data.encoded, data.bestTime, parseLevel(data.rows), data.rules)
  scope.postMessage({ id: data.id, trace })
}
