import { describe, expect, it } from 'vitest'
import { BEAT_UNITS, subdivisionsOf } from '../src/core/meter'
import { SUBDIVISION_OFFSETS } from '../src/core/rhythm'
import { messagesFor } from '../src/i18n'
import { writtenSubdivisions } from '../src/ui/notation'

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0

describe.each(BEAT_UNITS)('divisions of a beat of one %s', (unit) => {
  const written = writtenSubdivisions(unit)

  it('writes every division the beat has, each with its own name and drawing', () => {
    expect(written.map(({ id }) => id)).toEqual(subdivisionsOf(unit))
    expect(new Set(written.map(({ label }) => label)).size).toBe(written.length)
    expect(new Set(written.map(({ icon }) => icon)).size).toBe(written.length)
    for (const { label } of written) expect(messagesFor('en')[label]).toBeTruthy()
  })

  it('draws as many notes as there are clicks', () => {
    for (const { id, icon } of written) expect(count(icon, /<ellipse/g)).toBe(SUBDIVISION_OFFSETS[id].length)
  })
})
