import { DOWNBEAT, SUBDIVISION_OFFSETS, nextPulse, type Accent, type Pulse } from './rhythm'
import type { Settings } from './settings'
import { beatDuration, rampTempo } from './tempo'

export type ClickLevel = Accent | 'sub'

export interface ClickEvent {
  /** Audio-clock time (seconds) at which the click starts. */
  time: number
  beat: number
  sub: number
  level: ClickLevel
  /** Seconds per beat at the tempo this click was scheduled with. */
  beatLength: number
}

/**
 * Turns the current settings into a stream of timed clicks. It knows nothing about audio, so the
 * timing rules can be unit tested; the audio engine asks it for every click inside its lookahead
 * window ("A Tale of Two Clocks", web.dev).
 *
 * Settings are read on every step, so bar length, subdivision and accent changes take effect from
 * the next click without restarting; a tempo change does at once (see followTempo).
 */
export class Sequencer {
  private pulse: Pulse = DOWNBEAT
  private nextTime = 0
  /** Time of the click before that one. */
  private lastTime = 0
  /** The tempo that put `nextTime` where it is. */
  private bpm = 0
  private barsSinceRamp = 0
  private trainerEnabled = false

  constructor(
    private readonly getSettings: () => Settings,
    /** Called when the speed trainer changes the tempo; the caller must store the new BPM. */
    private readonly onTempoChange: (bpm: number) => void = () => {},
  ) {}

  /** Restart from the first beat of a bar at `time`. */
  start(time: number): void {
    const settings = this.getSettings()
    this.pulse = DOWNBEAT
    this.nextTime = this.lastTime = time
    this.bpm = settings.bpm
    this.barsSinceRamp = 0
    this.trainerEnabled = settings.trainer.enabled
  }

  /** Time of the next click that has not been scheduled yet. */
  get nextClickTime(): number {
    return this.nextTime
  }

  /**
   * When the next beat (not sub-click) that has not been scheduled yet will sound, at the tempo
   * now set: the clicks already scheduled keep their times, the rest of the beat follows the tempo.
   */
  get nextBeatTime(): number {
    if (this.pulse.sub === 0) return this.nextTime
    return this.nextTime + (1 - this.pulse.frac) * beatDuration(this.getSettings().bpm)
  }

  /**
   * Make a tempo the user has changed heard at once rather than after the beat in progress, which
   * at 20 BPM lasts three seconds: what is left of it is played at the new tempo, so the beat goes
   * on from where it was. Clicks already scheduled keep their times.
   */
  followTempo(now: number): void {
    const { bpm } = this.getSettings()
    if (bpm === this.bpm) return
    const from = Math.max(now, this.lastTime)
    if (this.nextTime > from) this.nextTime = from + (this.nextTime - from) * (this.bpm / bpm)
    this.bpm = bpm
  }

  /**
   * If the scheduler fell behind (e.g. a stalled main thread or throttled tab), skip the clicks
   * that are more than `tolerance` seconds late instead of firing them all at once. Whole pulses
   * are skipped, so the beat grid and bar position stay where they were; a click that is only
   * slightly late is kept and plays immediately.
   */
  catchUp(now: number, tolerance: number): void {
    // Skipped bars were never heard, so they don't count towards the speed trainer.
    while (this.nextTime < now - tolerance) this.advance(false)
  }

  /** Return every click that starts before `until`, advancing the sequencer past them. */
  scheduleUntil(until: number): ClickEvent[] {
    const events: ClickEvent[] = []
    while (this.nextTime < until) {
      events.push(this.currentEvent())
      this.advance()
    }
    return events
  }

  private currentEvent(): ClickEvent {
    const { beat, sub } = this.pulse
    const settings = this.getSettings()
    const level: ClickLevel = sub === 0 ? (settings.accents[beat] ?? 'normal') : 'sub'
    return { time: this.nextTime, beat, sub, level, beatLength: beatDuration(settings.bpm) }
  }

  private advance(countBars = true): void {
    const settings = this.getSettings()
    if (settings.trainer.enabled !== this.trainerEnabled) {
      this.trainerEnabled = settings.trainer.enabled
      // Only whole bars played with the trainer on count. The pulse just scheduled was played
      // with the new setting: if it is a downbeat its whole bar counts, otherwise the bar in
      // progress doesn't.
      this.barsSinceRamp = this.pulse.beat === 0 && this.pulse.sub === 0 ? 0 : -1
    }
    const { pulse, beats } = nextPulse(
      this.pulse,
      settings.beatsPerBar,
      SUBDIVISION_OFFSETS[settings.subdivision],
    )
    this.lastTime = this.nextTime
    this.nextTime += beats * beatDuration(settings.bpm)
    this.pulse = pulse

    if (countBars && pulse.beat === 0 && pulse.sub === 0) this.onNewBar(settings)
    // A step of the speed trainer starts at the bar line; the downbeat itself stays where it was.
    this.bpm = this.getSettings().bpm
  }

  private onNewBar(settings: Settings): void {
    const { trainer } = settings
    if (!trainer.enabled) return
    this.barsSinceRamp += 1
    if (this.barsSinceRamp < trainer.everyBars) return
    this.barsSinceRamp = 0
    const bpm = rampTempo(settings.bpm, trainer.target, trainer.step)
    if (bpm !== settings.bpm) this.onTempoChange(bpm)
  }
}
