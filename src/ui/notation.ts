import { subdivisionsOf, type BeatUnit } from '../core/meter'
import type { Subdivision } from '../core/rhythm'
import type { MessageKey } from '../i18n'

/** The note a metronome mark counts, in the engraved face (SMuFL; scripts/build-fonts.py). */
export const BEAT_NOTE: Record<BeatUnit, string> = {
  half: '\uECA3',
  quarter: '\uECA5',
  eighth: '\uECA7',
  'dotted-quarter': '\uECA5\uECB7',
}

// Tiny inline-SVG note glyphs for the subdivision picker. Unicode music symbols (♩ ♫ ♬) render
// inconsistently across platforms, so the notes are drawn instead.

const HEAD_Y = 28
const STEM_TOP = 11
const STEM_W = 1.5
/** From one beam, or flag, to the next. */
const BEAM_GAP = 4.2

const at = (x: number) => `cx="${x}" cy="${HEAD_Y}" transform="rotate(-20 ${x} ${HEAD_Y})"`
const head = (x: number) => `<ellipse ${at(x)} rx="3.7" ry="2.7"/>`
const openHead = (x: number) => `<ellipse ${at(x)} rx="3.2" ry="2.1" fill="none" stroke="currentColor" stroke-width="1.5"/>`
const stemX = (x: number) => x + 2.3
const stem = (x: number) =>
  `<rect x="${stemX(x)}" y="${STEM_TOP}" width="${STEM_W}" height="${HEAD_Y - STEM_TOP}"/>`
const dot = (x: number) => `<circle cx="${x + 7.4}" cy="${HEAD_Y}" r="1.4"/>`
const beam = (from: number, to: number, y: number) =>
  `<rect x="${stemX(from)}" y="${y}" width="${stemX(to) - stemX(from) + STEM_W}" height="2.6"/>`
const flag = (x: number, y: number) =>
  `<path d="M${stemX(x) + STEM_W} ${y} c0 4 6 5 4.5 11" fill="none" stroke="currentColor" stroke-width="1.5"/>`
// The engraved tuplet 3 (SMuFL U+E883) from the app's Bravura subset, with plain score digits for
// when that face is blocked.
const tuplet =
  `<text class="tuplet" x="22" y="8" text-anchor="middle" font-size="18" font-family="Metronome Engraved">\uE883</text>` +
  `<text class="tuplet-plain" x="22" y="7" text-anchor="middle" font-size="8" font-weight="700" font-family="Old Standard TT, Georgia, serif">3</text>`

/** One note standing alone: a quarter, or with `flags` an eighth or shorter. */
const note = (x: number, flags = 0) =>
  head(x) + stem(x) + Array.from({ length: flags }, (_, i) => flag(x, STEM_TOP + i * BEAM_GAP)).join('')
const half = (x: number) => openHead(x) + stem(x)
const notes = (xs: readonly number[]) => xs.map((x) => note(x)).join('')

/** Notes under `beams` beams. */
function beamed(xs: readonly number[], beams: number): string {
  const [first, last] = [xs[0]!, xs.at(-1)!]
  return notes(xs) + Array.from({ length: beams }, (_, i) => beam(first, last, STEM_TOP + i * BEAM_GAP)).join('')
}

const TWO = [12, 28]
const THREE = [7, 20, 33]
const FOUR = [4, 14.5, 25, 35.5]
const SIX = [4, 13.4, 22.8, 32.2, 41.6, 51]
/** Where the long and the short of a swung pair stand. */
const [LONG, SHORT] = [10, 29]

interface Written {
  /** What the notes are called. */
  label: MessageKey
  drawing: string
}

/** How each division of the beat is written, which depends on the note the beat is. */
const WRITTEN: Record<BeatUnit, Partial<Record<Subdivision, Written>>> = {
  quarter: {
    quarter: { label: 'note.quarter', drawing: note(20) },
    eighth: { label: 'note.eighth', drawing: beamed(TWO, 1) },
    triplet: { label: 'note.triplet', drawing: tuplet + beamed(THREE, 1) },
    sixteenth: { label: 'note.sixteenth', drawing: beamed(FOUR, 2) },
    // Quarter + eighth under a triplet: the swung pair.
    swing: { label: 'note.swing', drawing: tuplet + note(LONG) + note(SHORT, 1) },
  },
  eighth: {
    quarter: { label: 'note.eighth', drawing: note(18, 1) },
    eighth: { label: 'note.sixteenth', drawing: beamed(TWO, 2) },
    triplet: { label: 'note.triplet', drawing: tuplet + beamed(THREE, 2) },
    sixteenth: { label: 'note.thirtySecond', drawing: beamed(FOUR, 3) },
    swing: { label: 'note.swing', drawing: tuplet + note(LONG, 1) + note(SHORT, 2) },
  },
  half: {
    quarter: { label: 'note.half', drawing: half(20) },
    eighth: { label: 'note.quarter', drawing: notes(TWO) },
    triplet: { label: 'note.triplet', drawing: tuplet + notes(THREE) },
    sixteenth: { label: 'note.eighth', drawing: beamed(FOUR, 1) },
    swing: { label: 'note.swing', drawing: tuplet + half(LONG) + note(SHORT) },
  },
  'dotted-quarter': {
    quarter: { label: 'note.dottedQuarter', drawing: note(17) + dot(17) },
    swing: { label: 'note.longShort', drawing: note(LONG) + note(SHORT, 1) },
    triplet: { label: 'note.eighth', drawing: beamed(THREE, 1) },
    sextuplet: { label: 'note.sixteenth', drawing: beamed(SIX, 2) },
  },
}

export interface WrittenSubdivision {
  id: Subdivision
  label: MessageKey
  /** Markup of the notes, drawn. */
  icon: string
}

/** The divisions a beat of `unit` offers, as they are written. */
export function writtenSubdivisions(unit: BeatUnit): WrittenSubdivision[] {
  return subdivisionsOf(unit).map((id) => {
    const { label, drawing } = WRITTEN[unit][id]!
    // Six notes need more room than the box the others share.
    const width = id === 'sextuplet' ? 56 : 44
    const icon = `<svg viewBox="0 0 ${width} 34" width="${width}" height="34" fill="currentColor" aria-hidden="true">${drawing}</svg>`
    return { id, label, icon }
  })
}
