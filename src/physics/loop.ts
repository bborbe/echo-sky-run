import { DT } from './constants.ts'

/**
 * Fixed-timestep accumulator. The simulation only ever advances in whole DT steps, so behaviour does
 * not depend on the frame rate; the renderer interpolates between the last two steps with `alpha`.
 */
export class FixedStepper {
  private accumulator = 0
  private readonly maxSteps: number
  /**
   * The wall-clock multiplier. 1 is full speed; 0.7 advances the accumulator at 70 %, so the world
   * runs slower without the fixed `DT` or the simulation changing at all — speed changes pacing,
   * never physics.
   */
  private speed = 1

  constructor(maxSteps = 5) {
    this.maxSteps = maxSteps
  }

  /**
   * Set the game speed as a percentage (70–100). A non-finite or non-positive value falls back to
   * full speed, so a bad setting can never freeze the world.
   */
  setSpeed(percent: number): void {
    this.speed = Number.isFinite(percent) && percent > 0 ? percent / 100 : 1
  }

  /**
   * Feed one frame's elapsed seconds. Returns the number of fixed steps that ran, so a caller can
   * feed the simulation and the renderer the same truth.
   */
  advance(elapsedSeconds: number, step: () => void): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return 0
    this.accumulator += elapsedSeconds * this.speed

    let steps = 0
    while (this.accumulator >= DT && steps < this.maxSteps) {
      step()
      this.accumulator -= DT
      steps += 1
    }

    // Anything still queued could not be consumed (the step cap was hit): drop it, so a long stall
    // does not leave the renderer interpolating past the current step.
    if (this.accumulator >= DT) this.accumulator = 0

    return steps
  }

  /** Blend factor in 0..1 between the last two fixed steps, for the renderer. */
  get alpha(): number {
    return this.accumulator / DT
  }

  /** The pace the stepper is running at: 1 at full speed, 0.7 at 70 %. */
  get pace(): number {
    return this.speed
  }

  reset(): void {
    this.accumulator = 0
  }
}
