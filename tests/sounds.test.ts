import { describe, expect, it } from 'vitest'
import { KIND_GAIN, renderClicks, type ClickBuffers, type ClickKind } from '../src/audio/sounds'
import { SOUNDS } from '../src/core/settings'
import { SAMPLE_RATE, loudness } from './loudness'

const KINDS = ['accent', 'normal', 'sub'] as const satisfies readonly ClickKind[]

/** Just enough of BaseAudioContext for renderClicks to run outside a browser. */
function fakeContext(sampleRate = SAMPLE_RATE) {
  return {
    sampleRate,
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length)
      return { length, getChannelData: () => data }
    },
  } as unknown as BaseAudioContext
}

const samples = (clicks: ClickBuffers, kind: ClickKind) => clicks[kind].getChannelData(0)

const peak = (data: Float32Array) => data.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)

describe.each(SOUNDS)('%s sound', (sound) => {
  const clicks = renderClicks(fakeContext(), sound)

  it.each(KINDS)('%s click is finite, below full scale and silent at both ends', (kind) => {
    const data = samples(clicks, kind)
    expect(data.every(Number.isFinite)).toBe(true)
    expect(peak(data)).toBeGreaterThan(0.3)
    expect(peak(data)).toBeLessThanOrEqual(0.9)
    expect(Math.abs(data[0]!)).toBeLessThan(0.05)
    expect(Math.abs(data.at(-1)!)).toBeLessThan(0.01)
  })

  it('renders different clicks for accent, normal and subdivision', () => {
    const [accent, normal, sub] = KINDS.map((kind) => samples(clicks, kind))
    expect(accent).not.toEqual(normal)
    expect(normal).not.toEqual(sub)
  })

  it('makes accents clearly louder than beats, and beats clearly louder than subdivisions', () => {
    const [accent, normal, sub] = KINDS.map((kind) => loudness(samples(clicks, kind)) + 20 * Math.log10(KIND_GAIN[kind]))
    expect(accent! - normal!).toBeGreaterThan(3)
    expect(normal! - sub!).toBeGreaterThan(3)
  })

  it.each([4, 6])('never clips at full volume, however closely the clicks overlap (%i to a beat)', (perBeat) => {
    // The fastest there is, 300 BPM, every beat accented: the tails pile up on the next click.
    const spacing = Math.round((SAMPLE_RATE * 0.2) / perBeat)
    const mix = new Float32Array(SAMPLE_RATE * 2)
    for (let click = 0; click < 4 * perBeat; click++) {
      const kind = click % perBeat === 0 ? 'accent' : 'sub'
      samples(clicks, kind).forEach((sample, i) => (mix[click * spacing + i]! += sample * KIND_GAIN[kind]))
    }
    expect(peak(mix)).toBeLessThan(1)
  })
})

it('plays every sound equally loud, so choosing another never startles', () => {
  const accents = SOUNDS.map((sound) => loudness(samples(renderClicks(fakeContext(), sound), 'accent')))
  expect(Math.max(...accents) - Math.min(...accents)).toBeLessThan(1)
  // Loud enough to carry over an instrument: the four sit near the top of what a click can reach.
  expect(Math.min(...accents)).toBeGreaterThan(-12)
})
