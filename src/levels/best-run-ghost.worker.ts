/**
 * Builds and validates a stored best-run ghost trace off the main thread. A long or malformed saved
 * run can take hundreds of milliseconds to replay; doing it here keeps the first frame and Retry
 * responsive.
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
  const result = validateStoredRun(data.encoded, data.bestTime, parseLevel(data.rows), data.rules)
  scope.postMessage({ id: data.id, trace: result.trace, timedOut: result.timedOut })
}
