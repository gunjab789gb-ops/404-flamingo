import type { SynthLoop } from '../audio/synthLoop';

/**
 * Single source of truth for music state. The switch UI, the audio engine and the
 * flamingo all go through here.
 *
 * Override policy (approved 2026-12-05, "once per visit"):
 *  - First time the visitor mutes: music stops immediately, the flamingo reaches for the
 *    switch and turns it back on at the frame its beak touches the switch.
 *  - Any later mute is honoured.
 *  - Operating the switch (or pressing Escape) while the flamingo is reacting/reaching
 *    cancels the reach: music stays off and the override counts as used.
 */
export type ControllerEvent =
  | { type: 'started'; by: 'user' | 'flamingo' }
  | { type: 'stopped'; willReach: boolean; token: number }
  | { type: 'reachCancelled' }
  | { type: 'error'; message: string };

type Listener = (e: ControllerEvent) => void;

export class MusicController {
  playing = false;
  overrideUsed = false;
  /** The flamingo is about to / currently reaching to turn music back on. */
  reaching = false;
  private token = 0;
  private busy = false;
  private listeners = new Set<Listener>();

  constructor(private engine: SynthLoop) {}

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: ControllerEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  /** Visitor pressed the switch (click, Space, Enter, tap). */
  async userToggle(): Promise<void> {
    if (this.busy) return;
    if (this.reaching) {
      // Visitor turns music back on themselves before the flamingo gets there.
      this.reaching = false;
      this.token++;
    }
    if (this.playing) {
      this.stop();
      return;
    }
    this.busy = true;
    try {
      await this.engine.start();
      this.playing = true;
      this.emit({ type: 'started', by: 'user' });
    } catch {
      this.playing = false;
      this.emit({ type: 'error', message: 'Sound could not start in this browser. Try again.' });
    } finally {
      this.busy = false;
    }
  }

  cancelReach(): void {
    if (!this.reaching) return;
    this.reaching = false;
    this.token++;
    this.emit({ type: 'reachCancelled' });
  }

  /** Called by the character on the exact frame the beak touches the switch. */
  flamingoContact(token: number): boolean {
    if (!this.reaching || token !== this.token) return false;
    this.reaching = false;
    // The AudioContext is already unlocked by the visitor's earlier gesture, so start()
    // begins synchronously. Flip state now so the switch changes on the contact frame.
    this.playing = true;
    this.emit({ type: 'started', by: 'flamingo' });
    this.engine.start().catch(() => {
      this.playing = false;
      this.emit({ type: 'error', message: 'Sound could not restart.' });
    });
    return true;
  }

  /** Page is going away: silence everything, invalidate pending reactions. */
  shutdown(): void {
    const wasActive = this.playing || this.reaching;
    this.reaching = false;
    this.token++;
    this.playing = false;
    this.engine.dispose();
    if (wasActive) this.emit({ type: 'stopped', willReach: false, token: this.token });
  }

  private stop(): void {
    this.engine.stop();
    this.playing = false;
    // Policy (user decision 2026-12-05, revised): the flamingo turns the music back on
    // after every mute. Music is meant to be always on.
    const willReach = true;
    this.overrideUsed = true;
    this.reaching = true;
    this.token++;
    this.emit({ type: 'stopped', willReach, token: this.token });
  }
}
