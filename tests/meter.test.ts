import { describe, expect, it } from 'vitest'
import {
  BEAT_UNITS,
  COMMON_BEATS,
  carrySubdivision,
  meterAccents,
  subdivisionsOf,
  timeSignature,
  type BeatUnit,
} from '../src/core/meter'
import { MAX_BEATS, MIN_BEATS, SUBDIVISION_OFFSETS } from '../src/core/rhythm'

const written = (beatsPerBar: number, beatUnit: BeatUnit) => timeSignature({ beatsPerBar, beatUnit }).join('/')

describe('timeSignature', () => {
  it.each([
    [4, 'quarter', '4/4'],
    [3, 'quarter', '3/4'],
    [6, 'eighth', '6/8'],
    [7, 'eighth', '7/8'],
    [2, 'dotted-quarter', '6/8'],
    [4, 'dotted-quarter', '12/8'],
    [2, 'half', '2/2'],
  ] as const)('writes %i beats of a %s as %s', (beats, unit, signature) => {
    expect(written(beats, unit)).toBe(signature)
  })
})

describe('meters offered by name', () => {
  const offered = BEAT_UNITS.flatMap((unit) => COMMON_BEATS[unit].map((beats) => written(beats, unit)))

  it('has every meter a player is likely to look for', () => {
    for (const signature of ['2/4', '3/4', '4/4', '5/4', '3/8', '5/8', '6/8', '7/8', '9/8', '12/8', '2/2', '3/2']) {
      expect(offered).toContain(signature)
    }
  })

  it('offers 6/8, 9/8 and 12/8 both ways: counted in eighths and in dotted quarters', () => {
    for (const signature of ['6/8', '9/8', '12/8']) {
      expect(offered.filter((other) => other === signature)).toHaveLength(2)
    }
  })

  it('stays within the bar lengths the metronome can play', () => {
    for (const beats of Object.values(COMMON_BEATS).flat()) {
      expect(beats).toBeGreaterThanOrEqual(MIN_BEATS)
      expect(beats).toBeLessThanOrEqual(MAX_BEATS)
    }
  })
})

describe('meterAccents', () => {
  /** The beats that start with an accent, counted from 1. */
  const accented = (beatsPerBar: number, beatUnit: BeatUnit) =>
    meterAccents({ beatsPerBar, beatUnit }).flatMap((accent, beat) => (accent === 'accent' ? [beat + 1] : []))

  it('accents the start of each group of eighths', () => {
    expect(accented(6, 'eighth')).toEqual([1, 4])
    expect(accented(9, 'eighth')).toEqual([1, 4, 7])
    expect(accented(12, 'eighth')).toEqual([1, 4, 7, 10])
    expect(accented(5, 'eighth')).toEqual([1, 4])
    expect(accented(7, 'eighth')).toEqual([1, 3, 5])
  })

  it('accents only the first beat of the rest', () => {
    expect(accented(4, 'quarter')).toEqual([1])
    expect(accented(6, 'quarter')).toEqual([1])
    expect(accented(2, 'dotted-quarter')).toEqual([1])
    expect(accented(11, 'eighth')).toEqual([1])
  })

  it('has one accent per beat', () => {
    for (const unit of BEAT_UNITS) {
      for (let beats = MIN_BEATS; beats <= MAX_BEATS; beats++) {
        expect(meterAccents({ beatsPerBar: beats, beatUnit: unit })).toHaveLength(beats)
      }
    }
  })
})

describe('subdivisions', () => {
  it('divides a dotted beat in three and six, others in two, three and four', () => {
    const clicks = (unit: BeatUnit) => subdivisionsOf(unit).map((subdivision) => SUBDIVISION_OFFSETS[subdivision].length)
    expect(clicks('dotted-quarter')).toEqual([1, 2, 3, 6])
    expect(clicks('quarter')).toEqual([1, 2, 3, 4, 2])
    expect(clicks('eighth')).toEqual(clicks('quarter'))
    expect(clicks('half')).toEqual(clicks('quarter'))
  })

  it('keeps the written notes when the beat becomes dotted, and back', () => {
    expect(carrySubdivision('eighth', 'quarter', 'dotted-quarter')).toBe('triplet')
    expect(carrySubdivision('sixteenth', 'eighth', 'dotted-quarter')).toBe('sextuplet')
    expect(carrySubdivision('triplet', 'dotted-quarter', 'quarter')).toBe('eighth')
    expect(carrySubdivision('sextuplet', 'dotted-quarter', 'half')).toBe('sixteenth')
    expect(carrySubdivision('quarter', 'quarter', 'dotted-quarter')).toBe('quarter')
    expect(carrySubdivision('triplet', 'quarter', 'eighth')).toBe('triplet')
  })

  it('always lands on a subdivision the new beat has', () => {
    for (const from of BEAT_UNITS) {
      for (const to of BEAT_UNITS) {
        for (const subdivision of subdivisionsOf(from)) {
          expect(subdivisionsOf(to)).toContain(carrySubdivision(subdivision, from, to))
        }
      }
    }
  })
})
