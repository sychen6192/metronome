import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MetronomeEngine, type ExternalChange } from '../src/audio/engine'
import { defaultSettings, type Settings } from '../src/core/settings'

/** What the audio device does when asked to wake. */
type Device = 'works' | 'hangs' | 'refuses'

/** A fake of the parts of the Web Audio API the engine uses, with a clock the test turns. */
class FakeContext extends EventTarget {
  static opened: FakeContext[] = []
  static device: (index: number) => Device = () => 'works'

  readonly sampleRate = 48_000
  readonly destination = {}
  readonly outputLatency = 0
  state = 'suspended'
  /** The device gone dead: the clock stands still though the state still says it runs. */
  frozen = false
  /** Start times of the clicks scheduled (not the silent sample that unlocks old iPhones). */
  readonly starts: number[] = []
  /** Start times of the clicks taken back before they began. */
  readonly cancelled: number[] = []
  private readonly device: Device
  private readonly openedAt = Date.now()

  constructor() {
    super()
    this.device = FakeContext.device(FakeContext.opened.length)
    FakeContext.opened.push(this)
  }

  private stoppedAt = 0
  get currentTime() {
    return this.frozen ? this.stoppedAt : (Date.now() - this.openedAt) / 1000
  }

  freeze() {
    this.stoppedAt = this.currentTime
    this.frozen = true
  }

  become(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }

  resume() {
    if (this.state === 'closed') return Promise.reject(new Error('InvalidStateError'))
    if (this.device === 'hangs') return new Promise<void>(() => {})
    if (this.device === 'refuses') return Promise.reject(new Error('NotAllowedError'))
    this.become('running')
    return Promise.resolve()
  }

  suspend() {
    this.become('suspended')
    return Promise.resolve()
  }

  close() {
    this.become('closed')
    return Promise.resolve()
  }

  createGain() {
    return { gain: { value: 1, setTargetAtTime() {} }, connect() {} }
  }

  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length)
    return { length, getChannelData: () => data }
  }

  createBufferSource() {
    const { starts, cancelled } = this
    let begins = 0
    return {
      buffer: null as { length: number } | null,
      onended: null,
      connect() {},
      disconnect() {},
      stop: () => void cancelled.push(begins),
      start(when = 0) {
        begins = when
        if (this.buffer && this.buffer.length > 1) starts.push(when)
      },
    }
  }
}

/** The scheduler's worker timer, on the test's clock. */
class FakeWorker {
  onmessage: (() => void) | null = null
  onerror: (() => void) | null = null
  private timer: ReturnType<typeof setInterval> | undefined

  postMessage(message: { type: string; interval?: number }) {
    clearInterval(this.timer)
    if (message.type === 'start') this.timer = setInterval(() => this.onmessage?.(), message.interval)
  }
}

let settings: Settings
let changes: ExternalChange[]
let engine: MetronomeEngine

const contexts = FakeContext.opened
const seconds = (value: number) => vi.advanceTimersByTimeAsync(value * 1000)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('Worker', FakeWorker)
  FakeContext.opened.length = 0
  FakeContext.device = () => 'works'
  settings = { ...defaultSettings(), bpm: 120 }
  changes = []
  engine = new MetronomeEngine(
    () => settings,
    (bpm) => (settings = { ...settings, bpm }),
    (change) => changes.push(change),
  )
})

afterEach(() => {
  engine.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('playing', () => {
  it('schedules evenly spaced clicks, each before it is due', async () => {
    await engine.start()
    await seconds(3)
    const { starts } = contexts[0]!
    expect(starts.length).toBeGreaterThanOrEqual(6)
    starts.forEach((time, k) => expect(time).toBeCloseTo(starts[0]! + k * 0.5, 9))
  })

  it('misses nothing when the page is held up for 170 ms and draws before the timer runs', async () => {
    settings = { ...settings, bpm: 300, subdivision: 'sixteenth' }
    await engine.start()
    for (let i = 0; i < 5; i++) {
      await seconds(0.2)
      vi.setSystemTime(Date.now() + 170)
      engine.schedule()
    }
    const { starts } = contexts[0]!
    starts.forEach((time, k) => expect(time).toBeCloseTo(starts[0]! + k * 0.05, 9))
  })

  it('plays nothing of the last run when stopped and started between two frames', async () => {
    settings = { ...settings, bpm: 300, subdivision: 'sixteenth' }
    await engine.start()
    await seconds(1)
    const { starts } = contexts[0]!
    vi.setSystemTime(Date.now() + 100) // the page held up, with both presses waiting
    engine.stop()
    starts.length = 0
    const starting = engine.start()
    const pressed = contexts[0]!.currentTime
    engine.schedule() // the frame still to come from before
    await starting
    expect(starts[0]).toBeCloseTo(pressed + 0.06, 9)
    starts.forEach((time, k) => expect(time).toBeCloseTo(starts[0]! + k * 0.05, 9))
  })

  it('begins another piece on its first beat, and takes back the clicks of the last one', async () => {
    settings = { ...settings, bpm: 240, subdivision: 'sixteenth' }
    await engine.start()
    await seconds(1)
    const { starts, cancelled } = contexts[0]!
    const switched = contexts[0]!.currentTime
    const old = starts.splice(0)
    settings = { ...settings, bpm: 60, beatsPerBar: 3, subdivision: 'quarter' }
    engine.restart()
    const upcoming = old.filter((time) => time > switched)
    expect(upcoming.length).toBeGreaterThan(0)
    expect(cancelled).toEqual(upcoming)
    await seconds(3.5)
    expect(starts).toHaveLength(4)
    starts.forEach((time, k) => expect(time).toBeCloseTo(switched + 0.06 + k, 9))
    expect(engine.takeAudibleClicks().map(({ beat }) => beat)).toEqual([0, 1, 2, 0])
  })

  it('stays silent when asked for another piece while stopped', async () => {
    engine.restart()
    await engine.start()
    engine.stop()
    const played = contexts[0]!.starts.length
    engine.restart()
    await seconds(1)
    expect(contexts[0]!.starts).toHaveLength(played)
  })

  it('plays a tempo changed mid-beat without waiting for the next beat', async () => {
    settings = { ...settings, bpm: 20 }
    await engine.start()
    await seconds(1)
    settings = { ...settings, bpm: 200 }
    await seconds(1)
    const [first, second] = contexts[0]!.starts
    // One second into a three-second beat: two thirds of a 0.3 s beat are left.
    expect(second! - first!).toBeGreaterThan(1)
    expect(second! - first!).toBeLessThan(1.3)
  })
})

describe('when the audio device fails', () => {
  it('opens a new context when the system has closed the old one', async () => {
    await engine.start()
    contexts[0]!.become('closed')
    expect(changes).toEqual(['interrupted'])
    expect(engine.playing).toBe(false)

    await engine.start()
    await seconds(1)
    expect(contexts).toHaveLength(2)
    expect(contexts[1]!.starts.length).toBeGreaterThan(1)
  })

  it('opens a new context when the old one was closed while stopped', async () => {
    await engine.start()
    engine.stop()
    contexts[0]!.become('closed')
    await seconds(2) // past the idle suspend, which a closed context refuses
    expect(changes).toEqual([])
    await engine.start()
    expect(engine.playing).toBe(true)
    expect(contexts).toHaveLength(2)
  })

  it('tries a new context when the device never answers', async () => {
    FakeContext.device = (index) => (index === 0 ? 'hangs' : 'works')
    const starting = engine.start()
    await seconds(2.1)
    await starting
    await seconds(1)
    expect(engine.playing).toBe(true)
    expect(contexts[0]!.state).toBe('closed')
    expect(contexts[1]!.starts.length).toBeGreaterThan(1)
  })

  it.each(['hangs', 'refuses'] as const)('fails, rather than pretend to play, when a device %s for good', async (device) => {
    FakeContext.device = () => device
    const failed = expect(engine.start()).rejects.toThrow()
    await seconds(5)
    await failed
    expect(engine.playing).toBe(false)

    // Trying again starts over with the device as it is then.
    FakeContext.device = () => 'works'
    await engine.start()
    expect(engine.playing).toBe(true)
  })

  it('notices a clock that has stopped, though the context says it runs', async () => {
    await engine.start()
    await seconds(1)
    contexts[0]!.freeze()
    await seconds(2.5)
    expect(engine.playing).toBe(true) // a short hiccup (a change of headphones) is waited out
    await seconds(1)
    expect(engine.playing).toBe(false)
    expect(changes).toEqual(['interrupted'])
  })

  it('does not take a computer that slept for a stopped clock', async () => {
    await engine.start()
    await seconds(1)
    const [context] = contexts
    context!.freeze()
    vi.setSystemTime(Date.now() + 3_600_000) // an hour asleep, between two ticks
    await seconds(0.1)
    expect(engine.playing).toBe(true)
  })

  it('stays stopped when stopped while a device was still not answering', async () => {
    FakeContext.device = (index) => (index === 0 ? 'hangs' : 'works')
    const starting = engine.start()
    await seconds(1)
    engine.stop()
    await seconds(3)
    await starting
    expect(engine.playing).toBe(false)
    expect(contexts.flatMap((context) => context.starts)).toEqual([])
  })
})

describe('when the system pauses it', () => {
  it('reports a pause from outside, and plays on when resumed from there', async () => {
    await engine.start()
    contexts[0]!.become('suspended')
    expect(engine.playing).toBe(false)
    contexts[0]!.become('running')
    await seconds(0)
    expect(engine.playing).toBe(true)
    expect(changes).toEqual(['paused', 'resumed'])
    expect(contexts).toHaveLength(1)
  })

  it('reports a phone call as an interruption', async () => {
    await engine.start()
    contexts[0]!.become('interrupted')
    expect(engine.playing).toBe(false)
    expect(changes).toEqual(['interrupted'])
  })
})
