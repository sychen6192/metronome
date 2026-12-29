import { describe, expect, it } from 'vitest'
import { Swing } from '../src/core/swing'

describe('Swing', () => {
  it('travels evenly from one beat to the next', () => {
    const swing = new Swing()
    swing.strike(2, 3)
    expect([2, 2.25, 2.5, 3].map((now) => swing.at(now, 3))).toEqual([0, 0.25, 0.5, 1])
  })

  it('waits at the next beat when that is late, and at the last one when it is early', () => {
    const swing = new Swing()
    swing.strike(2, 3)
    expect(swing.at(3.4, 3)).toBe(1)
    expect(swing.at(1.9, 3)).toBe(0)
  })

  it('goes on from where it is when the next beat moves', () => {
    const swing = new Swing()
    swing.strike(0, 3) // 20 BPM
    expect(swing.at(1, 3)).toBeCloseTo(1 / 3, 9)
    // Now 200 BPM: the next beat comes at 1.2. The baton doesn't jump, it covers what's left by then.
    expect(swing.at(1, 1.2)).toBeCloseTo(1 / 3, 9)
    expect(swing.at(1.1, 1.2)).toBeCloseTo(2 / 3, 9)
    expect(swing.at(1.2, 1.2)).toBe(1)
  })

  it('starts afresh at each beat, on its own time rather than when it was drawn', () => {
    const swing = new Swing()
    swing.strike(0, 1)
    swing.at(1.01, 1)
    swing.strike(1, 2)
    expect(swing.at(1.01, 2)).toBeCloseTo(0.01, 9)
  })
})
