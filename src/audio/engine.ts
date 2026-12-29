import { Sequencer, type ClickEvent } from '../core/sequencer'
import type { Settings, SoundId } from '../core/settings'
import { KIND_GAIN, renderClicks, type ClickBuffers, type ClickKind } from './sounds'
import type { TimerMessage } from './timer.worker'

/** How often the scheduler runs. */
const TICK_MS = 25
/**
 * How far ahead clicks are handed to the audio clock. Must comfortably exceed TICK_MS and the
 * longest the page is held up on a slow phone (turning it on its side redraws everything, about
 * 100 ms): scheduling that comes later than this drops a click. What the player changes is heard
 * after the clicks already handed over, so it can't be much longer either.
 */
const LOOKAHEAD = 0.2
/** Background tabs may only get one timer tick per second, so schedule further ahead there. */
const HIDDEN_LOOKAHEAD = 1.5
/** Gap before the first click, so it is never scheduled in the past. */
const START_DELAY = 0.06
/**
 * Clicks later than this (scheduler stalled) are skipped rather than played late. Kept to about
 * one render quantum: a later click would land on top of the next one at fast subdivisions.
 */
const LATE_TOLERANCE = 0.005
/** Let the audio device sleep this long after stopping (saves battery on phones). */
const SUSPEND_AFTER_MS = 1500
/**
 * Longest to wait for the audio device to wake. A Bluetooth route can take a second; one that never
 * answers would otherwise leave the page silent for good, showing that it plays.
 */
const WAKE_TIMEOUT_MS = 2000
/** The audio clock standing still this long means the device has died without saying so. */
const STALL_LIMIT_MS = 3000
/** The most one tick adds to that: a computer that slept between two ticks has not stalled. */
const STALL_STEP_MS = 250
const MAX_PENDING_VISUALS = 64

/** Perceived loudness is roughly logarithmic; squaring makes the slider feel even. */
const volumeToGain = (volume: number) => volume * volume

/**
 * Playback changed without the page asking: `interrupted` (phone call, Siri, a lost audio device)
 * or `paused` from outside (lock screen, headphones, media keys) stop it; `resumed` restarts it
 * from outside.
 */
export type ExternalChange = 'interrupted' | 'paused' | 'resumed'

/**
 * Web Audio metronome using the lookahead pattern from "A Tale of Two Clocks" (web.dev) and
 * cwilso/metronome: a worker timer wakes the scheduler, which queues every click in the next
 * LOOKAHEAD seconds on the sample-accurate audio clock.
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private levels: Record<ClickKind, GainNode> | null = null
  private buffers: { sound: SoundId; clicks: ClickBuffers } | null = null
  private worker: Worker | null = null
  private fallbackTimer: number | undefined
  private suspendTimer: number | undefined
  /** Scheduled sources and their start times, so stop() can cancel clicks not yet heard. */
  private readonly sources = new Map<AudioBufferSourceNode, number>()
  /** Scheduled clicks the UI hasn't shown yet. */
  private pending: ClickEvent[] = []
  private readonly sequencer: Sequencer
  private running = false
  /** True once start() has resumed the context and begun scheduling. */
  private scheduling = false
  /** Paused from the lock screen / headphones, so their Play button may resume us. */
  private pausedExternally = false
  /** Bumped by every start/stop so a start() still waiting for the device can tell it is stale. */
  private generation = 0
  /** The audio clock at the last tick, and for how long it has stood still. */
  private clock = { time: 0, seenAt: 0, stalled: 0 }

  constructor(
    private readonly getSettings: () => Settings,
    onTempoChange: (bpm: number) => void,
    /** Called when the browser or OS starts or stops the audio, see ExternalChange. */
    private readonly onExternalChange: (change: ExternalChange) => void = () => {},
  ) {
    this.sequencer = new Sequencer(getSettings, onTempoChange)
  }

  get playing(): boolean {
    return this.running
  }

  /** Must be called from a user gesture (click/keydown), or browsers keep the audio muted. */
  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    this.pausedExternally = false
    const generation = ++this.generation
    let ctx: AudioContext
    try {
      ctx = await this.wake()
    } catch (error) {
      if (generation === this.generation) this.running = false
      throw error
    }
    if (generation !== this.generation) return // stopped (or restarted) while waking

    // The clicks are rendered before the clock is read, so the first one is never late.
    this.clicksFor(this.getSettings().sound)
    this.sequencer.start(ctx.currentTime + START_DELAY)
    this.clock = { time: ctx.currentTime, seenAt: performance.now(), stalled: 0 }
    this.scheduling = true
    this.schedule()
    this.startTimer()
  }

  stop(): void {
    this.halt(true)
  }

  /** While playing, go on from the first beat of a new bar, as another piece begins. */
  restart(): void {
    if (!this.ctx || !this.scheduling) return
    this.cancelScheduled()
    this.sequencer.start(this.ctx.currentTime + START_DELAY)
    this.schedule()
  }

  /** Stop scheduling; `sleep` lets the audio device suspend once idle. */
  private halt(sleep: boolean): void {
    if (!this.running) return
    this.running = false
    this.scheduling = false
    this.generation++
    this.stopTimer()
    this.cancelScheduled()
    if (sleep) this.scheduleSuspend()
  }

  /** Take back the clicks that haven't begun. */
  private cancelScheduled(): void {
    this.pending = []
    const now = this.ctx?.currentTime ?? 0
    for (const [source, startTime] of this.sources) {
      // Clicks already sounding ring out naturally; cutting them would itself click.
      if (startTime > now) source.stop()
    }
  }

  setVolume(volume: number): void {
    if (!this.ctx || !this.master) return
    this.master.gain.setTargetAtTime(volumeToGain(volume), this.ctx.currentTime, 0.01)
  }

  /** Play one accented click, e.g. after choosing a new sound while stopped. */
  async preview(sound: SoundId): Promise<void> {
    if (this.running) return
    try {
      // This waking is the page's own: after a pause from outside it must not restart playback.
      this.pausedExternally = false
      const ctx = await this.wake()
      if (this.running) return // playback started while waking
      this.play('accent', this.clicksFor(sound), ctx.currentTime + 0.01)
      this.scheduleSuspend()
    } catch {
      // Audio unavailable; the preview is only a nicety.
    }
  }

  /** Audio-clock time of what is coming out of the speakers now (0 before audio starts). */
  audibleNow(): number {
    return this.ctx ? this.audibleTime(this.ctx) : 0
  }

  /**
   * When the next beat (not sub-click) will be heard: its scheduled time once it has one, until
   * then where the tempo now set puts it (a tempo change mid-beat moves it).
   */
  nextBeatTime(): number | undefined {
    const scheduled = this.pending.find((click) => click.sub === 0)?.time
    return scheduled ?? (this.scheduling ? this.sequencer.nextBeatTime : undefined)
  }

  /** Clicks that have reached the speakers since the last call, oldest first. */
  takeAudibleClicks(): ClickEvent[] {
    if (!this.ctx || this.pending.length === 0) return []
    const now = this.audibleTime(this.ctx)
    let count = 0
    while (count < this.pending.length && this.pending[count]!.time <= now) count++
    return this.pending.splice(0, count)
  }

  /**
   * The audio context, running. One the system has closed, or that doesn't answer, can't be brought
   * back, so it is given up for a new one, once. (Safari may only let that one sound at the next
   * tap; the failure this then ends in offers one.)
   */
  private async wake(): Promise<AudioContext> {
    const attempt = async (): Promise<AudioContext> => {
      const ctx = this.ensureContext()
      clearTimeout(this.suspendTimer)
      try {
        // Resume even if the state reads 'running': right after the idle suspend() is issued,
        // Firefox and Safari still report 'running' until it completes, and skipping resume()
        // would leave the context suspended.
        await withTimeout(ctx.resume(), WAKE_TIMEOUT_MS)
      } catch (error) {
        this.discard(ctx)
        throw error
      }
      return ctx
    }
    try {
      return await attempt()
    } catch {
      return attempt()
    }
  }

  /** Give up a context that no longer works; the next start opens a new one. */
  private discard(ctx: AudioContext): void {
    if (ctx !== this.ctx) return
    this.ctx = this.master = this.levels = this.buffers = null
    this.sources.clear()
    if (ctx.state !== 'closed') void ctx.close().catch(() => {})
  }

  /** The audio device is gone: if playing, stop and say so, rather than play on in silence. */
  private lose(ctx: AudioContext): void {
    if (ctx !== this.ctx) return
    this.discard(ctx)
    this.pausedExternally = false
    // Not playing yet, wake() finds out for itself and opens a new one.
    if (!this.scheduling) return
    this.halt(false)
    this.onExternalChange('interrupted')
  }

  private ensureContext(): AudioContext {
    if (this.ctx?.state === 'closed') this.discard(this.ctx)
    if (this.ctx) return this.ctx

    usePlaybackAudioSession()
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    const master = ctx.createGain()
    master.gain.value = volumeToGain(this.getSettings().volume)
    master.connect(ctx.destination)

    const level = (kind: ClickKind) => {
      const gain = ctx.createGain()
      gain.gain.value = KIND_GAIN[kind]
      gain.connect(master)
      return gain
    }
    this.levels = { accent: level('accent'), normal: level('normal'), sub: level('sub') }
    this.ctx = ctx
    this.master = master

    // The OS can take the audio away while playing; report it rather than showing "playing"
    // while silent. The page only suspends the context itself when stopped, so a suspend while
    // scheduling came from outside.
    ctx.addEventListener('error', () => this.lose(ctx))
    ctx.addEventListener('statechange', () => {
      if (ctx !== this.ctx) return
      const state: string = ctx.state
      if (state === 'closed') {
        this.lose(ctx)
      } else if (this.scheduling && state === 'suspended') {
        // Paused from the lock screen, headphones or media keys: a user's choice, not an error.
        // Skip the idle suspend() so the system's Play button can still resume this context.
        this.halt(false)
        this.pausedExternally = true
        this.onExternalChange('paused')
      } else if (this.scheduling && state !== 'running') {
        // 'interrupted' (phone call, Siri).
        this.halt(true)
        this.onExternalChange('interrupted')
      } else if (state === 'running' && this.pausedExternally && !this.running) {
        this.start().then(
          () => this.onExternalChange('resumed'),
          () => {},
        )
      }
    })

    // Older iOS versions only unlock audio after something plays inside the user gesture.
    const silence = ctx.createBufferSource()
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    silence.connect(ctx.destination)
    silence.start()
    return ctx
  }

  /**
   * Hand over every click that is due soon. The timer calls this; so does each frame the page
   * draws, because one that was held up draws first and hears the timer afterwards. Either may
   * still come from the last run while a new start waits for the device: not before that is ready.
   */
  readonly schedule = (): void => {
    const ctx = this.ctx
    if (!ctx || !this.scheduling) return
    if (this.clockStalled(ctx)) return this.lose(ctx)

    const lookahead = document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD
    // A newly chosen sound is rendered first: what that takes counts as lateness, to be skipped,
    // not played late.
    const clicks = this.clicksFor(this.getSettings().sound)
    this.sequencer.followTempo(ctx.currentTime)
    this.sequencer.catchUp(ctx.currentTime, LATE_TOLERANCE)

    for (const event of this.sequencer.scheduleUntil(ctx.currentTime + lookahead)) {
      this.pending.push(event)
      if (event.level !== 'mute') this.play(event.level, clicks, event.time)
    }
    // The UI drains this from requestAnimationFrame, which doesn't run in background tabs.
    if (this.pending.length > MAX_PENDING_VISUALS) {
      this.pending.splice(0, this.pending.length - MAX_PENDING_VISUALS)
    }
  }

  /** Whether the audio clock has stopped, though the context still says that it runs. */
  private clockStalled(ctx: AudioContext): boolean {
    const now = performance.now()
    const since = Math.min(now - this.clock.seenAt, STALL_STEP_MS)
    const stalled = ctx.currentTime === this.clock.time ? this.clock.stalled + since : 0
    this.clock = { time: ctx.currentTime, seenAt: now, stalled }
    return stalled >= STALL_LIMIT_MS
  }

  private play(kind: ClickKind, clicks: ClickBuffers, time: number): void {
    if (!this.ctx || !this.levels) return
    const source = this.ctx.createBufferSource()
    source.buffer = clicks[kind]
    source.connect(this.levels[kind])
    source.onended = () => {
      source.disconnect()
      this.sources.delete(source)
    }
    this.sources.set(source, time)
    source.start(time)
  }

  private clicksFor(sound: SoundId): ClickBuffers {
    if (this.buffers?.sound !== sound) {
      this.buffers = { sound, clicks: renderClicks(this.ctx!, sound) }
    }
    return this.buffers.clicks
  }

  /** Context time of the sample currently coming out of the speakers. */
  private audibleTime(ctx: AudioContext): number {
    // currentTime runs ahead of what is heard by the output latency (100 ms+ on Bluetooth).
    const latency = ctx.outputLatency || 0
    const stamp = ctx.getOutputTimestamp?.()
    if (stamp?.contextTime && stamp.performanceTime) {
      const elapsed = (performance.now() - stamp.performanceTime) / 1000
      // Firefox shifts both stamp fields by the latency, which cancels out here; capping by
      // currentTime - outputLatency keeps the compensation there too.
      return Math.min(ctx.currentTime - latency, stamp.contextTime + elapsed)
    }
    return ctx.currentTime - (latency || ctx.baseLatency || 0)
  }

  private startTimer(): void {
    try {
      this.worker ??= new Worker(new URL('./timer.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = this.schedule
      this.worker.onerror = () => this.useFallbackTimer()
      this.worker.postMessage({ type: 'start', interval: TICK_MS } satisfies TimerMessage)
    } catch {
      this.useFallbackTimer()
    }
  }

  private useFallbackTimer(): void {
    this.worker = null
    if (this.running && this.fallbackTimer === undefined) {
      this.fallbackTimer = window.setInterval(this.schedule, TICK_MS)
    }
  }

  private stopTimer(): void {
    this.worker?.postMessage({ type: 'stop' } satisfies TimerMessage)
    clearInterval(this.fallbackTimer)
    this.fallbackTimer = undefined
  }

  private scheduleSuspend(): void {
    clearTimeout(this.suspendTimer)
    this.suspendTimer = window.setTimeout(() => {
      // Refused by a context the system closed meanwhile; the next start replaces that one.
      if (!this.running) this.ctx?.suspend().catch(() => {})
    }, SUSPEND_AFTER_MS)
  }
}

/** What `promise` settles to, or a rejection once it has taken `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The audio device did not answer')), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/**
 * On iOS the ring/silent switch mutes Web Audio unless the audio session is "playback"
 * (Audio Session API, Safari 16.4+). A metronome must sound even in silent mode.
 */
function usePlaybackAudioSession(): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) {
    try {
      session.type = 'playback'
    } catch {
      // Unsupported value in this browser; keep the default session.
    }
  }
}
