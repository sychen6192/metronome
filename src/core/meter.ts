import { SUBDIVISIONS, defaultAccents, type Accent, type Subdivision } from './rhythm'

/**
 * The note that gets one beat: what the tempo counts, and what each numeral of the figure stands
 * for. A dotted quarter is the beat of compound time (6/8 in two, 9/8 in three, 12/8 in four).
 */
export const BEAT_UNITS = ['quarter', 'eighth', 'dotted-quarter', 'half'] as const
export type BeatUnit = (typeof BEAT_UNITS)[number]

export interface Meter {
  beatsPerBar: number
  beatUnit: BeatUnit
}

/** The note the lower number of the signature names, and how many of them make one beat. */
const WRITTEN: Record<BeatUnit, { note: number; perBeat: number }> = {
  half: { note: 2, perBeat: 1 },
  quarter: { note: 4, perBeat: 1 },
  eighth: { note: 8, perBeat: 1 },
  'dotted-quarter': { note: 8, perBeat: 3 },
}

/** The two numbers of the time signature, upper first: two dotted quarters are written 6/8. */
export function timeSignature({ beatsPerBar, beatUnit }: Meter): readonly [upper: number, lower: number] {
  const { note, perBeat } = WRITTEN[beatUnit]
  return [beatsPerBar * perBeat, note]
}

/** The beats of the meters offered by name, for each beat unit; − and + reach every other one. */
export const COMMON_BEATS: Record<BeatUnit, readonly number[]> = {
  quarter: [2, 3, 4, 5, 6, 7],
  eighth: [3, 5, 6, 7, 9, 12],
  'dotted-quarter': [2, 3, 4],
  half: [2, 3, 4],
}

/** How a bar counted in eighths is usually felt: the lengths of its groups. */
const EIGHTH_GROUPS: Readonly<Record<number, readonly number[]>> = {
  5: [3, 2],
  6: [3, 3],
  7: [2, 2, 3],
  9: [3, 3, 3],
  12: [3, 3, 3, 3],
}

/** The accents a meter starts with: its first beat and, counted in eighths, the start of each group. */
export function meterAccents({ beatsPerBar, beatUnit }: Meter): Accent[] {
  const accents = defaultAccents(beatsPerBar)
  let beat = 0
  for (const length of (beatUnit === 'eighth' && EIGHTH_GROUPS[beatsPerBar]) || []) {
    accents[beat] = 'accent'
    beat += length
  }
  return accents
}

/**
 * How a beat can be divided: a plain one in two, three or four; a dotted one in three (its eighths)
 * or six (its sixteenths), where `swing` is simply its long and short (a quarter and an eighth).
 */
const SIMPLE: readonly Subdivision[] = SUBDIVISIONS.filter((subdivision) => subdivision !== 'sextuplet')
const COMPOUND: readonly Subdivision[] = ['quarter', 'swing', 'triplet', 'sextuplet']

export const subdivisionsOf = (unit: BeatUnit): readonly Subdivision[] => (unit === 'dotted-quarter' ? COMPOUND : SIMPLE)

/** The same written notes in the other kind of beat: eighths stay eighths, sixteenths sixteenths. */
const TO_COMPOUND: Partial<Record<Subdivision, Subdivision>> = { eighth: 'triplet', sixteenth: 'sextuplet' }
const TO_SIMPLE: Partial<Record<Subdivision, Subdivision>> = { triplet: 'eighth', sextuplet: 'sixteenth' }

/** The subdivision to go on with when the beat becomes another note. */
export function carrySubdivision(subdivision: Subdivision, from: BeatUnit, to: BeatUnit): Subdivision {
  const compound = to === 'dotted-quarter'
  if ((from === 'dotted-quarter') === compound) return subdivision
  return (compound ? TO_COMPOUND : TO_SIMPLE)[subdivision] ?? subdivision
}
