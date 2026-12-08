import type { Lang } from './data/types';
import type { EventClock, Telling } from './eventClock';

/** The part of an HTMLAudioElement the player uses, so tests and `npm run budget` can stand one in. */
export interface AudioLike {
  readonly paused: boolean;
  readonly seeking: boolean;
  readonly readyState: number;
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: 'error' | 'playing' | 'loadedmetadata', listener: () => void): void;
}

/** The longest the scene waits for its first words before going on without them. */
export const HOLD_SECONDS = 3;

const browserAudio = (src: string): AudioLike => new Audio(import.meta.env.BASE_URL + src);

/**
 * Plays an event's narration recording in the audio language (audioChoice.ts), if any.
 * The event clock is the master: the audio follows it on play, pause and seek,
 * so voice, text and animation stay together.
 *
 * Nothing is requested until `start()`, which the app calls only from the visitor's own click
 * or key: opening an event, or the opening playing by itself, downloads no audio (#193). It also
 * has to be that way on iOS, which plays nothing that was not started inside a gesture.
 * `npm run budget` replays this class to count what the front door asks for.
 */
export class Narration {
  private audio: AudioLike | null = null;
  private failed = false;
  /** A play() the browser refused: not tried again until the next `start()`. */
  private blocked = false;
  /** Started, and not heard yet. */
  private pending = false;
  private waited = 0;
  /** The second the scene is at while the recording arrives. */
  private from = 0;
  muted = false;

  private readonly src: string | undefined;
  private readonly clock: Pick<EventClock, 'duration'>;
  private readonly open: (src: string) => AudioLike;

  constructor(event: Telling, lang: Lang | null, clock: Pick<EventClock, 'duration'>, open = browserAudio) {
    this.clock = clock;
    this.open = open;
    this.src = lang ? event.audioFiles[lang]?.src : undefined;
  }

  /** There is a recording to hear. */
  get available(): boolean {
    return !!this.src && !this.failed;
  }

  /** The visitor started it and nothing has stopped it since: there is a voice. */
  get started(): boolean {
    return !!this.audio && !this.failed && !this.blocked;
  }

  /** The visitor asked to hear it from `at` seconds. Call from a click or key handler. */
  start(at: number): void {
    if (!this.available || this.muted || at >= this.clock.duration) return;
    const a = this.audio ?? this.create();
    this.blocked = false;
    if (!a.paused) return;
    this.from = at;
    if (a.readyState >= 1) this.seek(a, at);
    this.pending = true;
    this.waited = 0;
    this.play(a);
  }

  /** True while the clock should wait for the voice; `dt` is the time since the last call. */
  holds(dt: number): boolean {
    if (!this.pending) return false;
    this.waited += dt;
    return this.waited <= HOLD_SECONDS;
  }

  /** Call every frame with the playhead in seconds. Keeps a started recording in step. */
  sync(at: number, playing: boolean): void {
    const a = this.audio;
    if (!a || this.failed) return;
    if (!playing || this.muted || at >= this.clock.duration) {
      this.pending = false;
      if (!a.paused) a.pause();
      return;
    }
    // Seeking a recording that is still arriving would restart its download every frame.
    if (this.pending) { this.from = at; return; }
    if (!a.seeking) this.seek(a, at);
    if (a.paused && !this.blocked) this.play(a);
  }

  dispose(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load(); // without this the download goes on
    this.audio = null;
    this.pending = false;
  }

  private create(): AudioLike {
    const a = this.open(this.src!);
    a.addEventListener('error', () => { this.failed = true; this.pending = false; });
    a.addEventListener('playing', () => { this.pending = false; });
    // Safari ignores a seek made before it knows the length.
    a.addEventListener('loadedmetadata', () => { this.seek(a, this.from); });
    this.audio = a;
    return a;
  }

  private seek(a: AudioLike, at: number): void {
    if (Math.abs(a.currentTime - at) > 0.25) a.currentTime = at;
  }

  private play(a: AudioLike): void {
    a.play().catch((e: unknown) => {
      // A pause or a new source interrupts a pending play(); only a refusal blocks.
      if ((e as Error)?.name !== 'NotAllowedError') return;
      this.blocked = true;
      this.pending = false;
    });
  }
}
