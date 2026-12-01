/**
 * Demo only: the simulated pilot's hand on a switch. The Autotune chirp flow asks for "flip the switch you want to
 * use"; on a demo link the screen calls demoPilotFlipSwitch() and AUX5 (channel 9) jumps to the other end a moment
 * later, so the real detection code (MSP_RC polling) runs unchanged against the demo FC.
 */
let flipAt: number | null = null;
let high = false;

/** The simulated pilot flips the switch in about a second. */
export function demoPilotFlipSwitch(delayMs = 1200): void {
  flipAt = Date.now() + delayMs;
}

/** Pulse of the pilot's switch (AUX5): 1000 us, or 2000 us after the flip. */
export function demoPilotAux(): number {
  if (flipAt !== null && Date.now() >= flipAt) {
    high = !high;
    flipAt = null;
  }
  return high ? 2000 : 1000;
}
