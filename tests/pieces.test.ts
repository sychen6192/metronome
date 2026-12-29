import { describe, expect, it } from 'vitest'
import {
  MAX_NAME,
  MAX_PIECES,
  addPiece,
  changePiece,
  cleanName,
  decodePieces,
  encodePieces,
  findPiece,
  loadProgramme,
  movePiece,
  pieceSettings,
  receivePieces,
  removePiece,
  restorePiece,
  sameSettings,
  sanitizeProgramme,
  saveProgramme,
  type NewPiece,
  type Programme,
} from '../src/core/pieces'
import { defaultSettings, type Settings } from '../src/core/settings'

const piece = (name: string, settings: Partial<Settings> = {}): NewPiece => ({
  name,
  ...pieceSettings({ ...defaultSettings(), ...settings }),
})
const empty: Programme = { pieces: [], current: null }
const programme = (...names: string[]) => names.reduce((all, name) => addPiece(all, piece(name)), empty)
const names = ({ pieces }: Programme) => pieces.map(({ name }) => name)

describe('a programme', () => {
  it('adds at the end and practises what was added', () => {
    const after = programme('A', 'B')
    expect(names(after)).toEqual(['A', 'B'])
    expect(after.current).toBe(after.pieces[1]!.id)
    expect(new Set(after.pieces.map(({ id }) => id)).size).toBe(2)
  })

  it('moves a piece up and down, and no further than the ends', () => {
    const before = programme('A', 'B', 'C')
    const [first, , last] = before.pieces
    expect(names(movePiece(before, last!.id, -1))).toEqual(['A', 'C', 'B'])
    expect(names(movePiece(before, first!.id, 1))).toEqual(['B', 'A', 'C'])
    expect(movePiece(before, first!.id, -1)).toBe(before)
    expect(movePiece(before, last!.id, 1)).toBe(before)
  })

  it('takes a piece out, and puts it back where it was', () => {
    const before = programme('A', 'B', 'C')
    const removed = before.pieces[1]!
    const after = removePiece(before, removed.id)
    expect(names(after)).toEqual(['A', 'C'])
    expect(restorePiece(after, removed, 1).pieces).toEqual(before.pieces)
    // Undone twice (two windows), it is still there once.
    expect(names(restorePiece(before, removed, 1))).toEqual(['A', 'B', 'C'])
  })

  it('practises nothing once the piece being practised is gone', () => {
    const before = programme('A', 'B')
    expect(removePiece(before, before.current!).current).toBeNull()
    expect(removePiece(before, before.pieces[0]!.id).current).toBe(before.current)
  })

  it('changes one piece only', () => {
    const before = programme('A', 'B')
    const after = changePiece(before, before.pieces[0]!.id, { bpm: 66 })
    expect(after.pieces.map(({ bpm }) => bpm)).toEqual([66, 120])
  })

  it('stops at the most it can hold', () => {
    const full = receivePieces(empty, Array.from({ length: MAX_PIECES + 5 }, (_, i) => piece(`Piece ${i}`)))
    expect(full.pieces).toHaveLength(MAX_PIECES)
    expect(addPiece(full, piece('One more'))).toBe(full)
  })

  it('takes shared pieces in once: the same one again is passed over, a changed one is added', () => {
    const before = programme('A')
    const after = receivePieces(before, [piece('A'), piece('A', { bpm: 66 }), piece('B')])
    expect(names(after)).toEqual(['A', 'A', 'B'])
    expect(receivePieces(after, [piece('B')]).pieces).toEqual(after.pieces)
    expect(after.current).toBe(before.current)
    expect(findPiece(after.pieces, piece('A', { bpm: 66 }))).toBe(after.pieces[1])
  })
})

describe('a full list', () => {
  const full = receivePieces(empty, Array.from({ length: MAX_PIECES }, (_, i) => piece(`Piece ${i}`)))

  it('loses nothing when a deletion is taken back after another piece was added', () => {
    const [first] = full.pieces
    const over = restorePiece(addPiece(removePiece(full, first!.id), piece('New')), first!, 0)
    expect(sanitizeProgramme(JSON.parse(JSON.stringify(over)))).toEqual(over)
    expect(names(over).at(-1)).toBe('New')
    expect(addPiece(over, piece('One more'))).toBe(over)
  })
})

describe('sameSettings', () => {
  it('compares what a piece keeps, and nothing else', () => {
    const settings = defaultSettings()
    expect(sameSettings(settings, { ...settings, volume: 0.1, sound: 'wood' } as Settings)).toBe(true)
    expect(sameSettings(settings, { ...settings, bpm: 121 })).toBe(false)
    expect(sameSettings(settings, { ...settings, accents: ['accent', 'mute', 'normal', 'normal'] })).toBe(false)
    expect(sameSettings(settings, { ...settings, trainer: { ...settings.trainer, target: 90 } })).toBe(false)
  })
})

describe('cleanName', () => {
  it('keeps one tidy line of a limited length', () => {
    expect(cleanName('  Sonata\n in C\t ')).toBe('Sonata in C')
    expect(cleanName('奏鳴曲')).toBe('奏鳴曲')
    expect(cleanName(' \n ')).toBe('')
    expect(cleanName(42)).toBe('')
    expect([...cleanName('🎻'.repeat(100))]).toHaveLength(MAX_NAME)
  })
})

describe('keeping a programme', () => {
  function memoryStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial))
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    }
  }

  it('comes back as it was', () => {
    const storage = memoryStorage()
    const kept = programme('A', 'B')
    expect(saveProgramme(storage, kept)).toBe(true)
    expect(loadProgramme(storage)).toEqual(kept)
  })

  it('says when it could not be kept', () => {
    const full = {
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(saveProgramme(full, programme('A'))).toBe(false)
    expect(saveProgramme(undefined, programme('A'))).toBe(false)
  })

  it('makes sense of whatever is stored', () => {
    expect(loadProgramme(undefined)).toEqual(empty)
    expect(loadProgramme(memoryStorage({ 'metronome:pieces:v1': '{oops' }))).toEqual(empty)
    expect(sanitizeProgramme([])).toEqual(empty)
    const repaired = sanitizeProgramme({
      current: 'x',
      pieces: [{ id: 'x', name: 'A', bpm: 9999 }, { id: 'x', name: 'B' }, { name: ' ' }, null, { name: 'C', beatUnit: 'half' }],
    })
    expect(repaired.pieces.map(({ name, bpm, beatUnit }) => [name, bpm, beatUnit])).toEqual([
      ['A', 300, 'quarter'],
      ['B', 120, 'quarter'],
      ['C', 120, 'half'],
    ])
    expect(new Set(repaired.pieces.map(({ id }) => id)).size).toBe(3)
    expect(repaired.current).toBe('x')
    expect(sanitizeProgramme({ pieces: [], current: 'gone' }).current).toBeNull()
  })
})

describe('sharing pieces in a link', () => {
  const shared = [
    piece('貝多芬《悲愴》第二樂章 🎹', { bpm: 60, beatsPerBar: 2, accents: ['accent', 'normal'] }),
    piece('Gigue "BWV 1007" <b>&', {
      bpm: 72,
      beatsPerBar: 2,
      beatUnit: 'dotted-quarter',
      subdivision: 'sextuplet',
      accents: ['accent', 'mute'],
      trainer: { enabled: true, step: 3, everyBars: 8, target: 96 },
    }),
  ]

  it('gives back the very same pieces', () => {
    expect(decodePieces(encodePieces(shared))).toEqual(shared)
  })

  it('knows its own pieces again, whatever a speed trainer that is off is set to', () => {
    const { trainer } = defaultSettings()
    const own = receivePieces(empty, [piece('A', { trainer: { ...trainer, step: 10, target: 200 } })])
    expect(receivePieces(own, decodePieces(encodePieces(own.pieces))!).pieces).toEqual(own.pieces)
    const switchedOn = piece('A', { trainer: { ...trainer, enabled: true, step: 10, target: 200 } })
    expect(receivePieces(own, [switchedOn]).pieces).toHaveLength(2)
  })

  it('is safe to put in an address, and short', () => {
    const text = encodePieces(shared)
    expect(text).toMatch(/^[\w-]+$/)
    expect(encodePieces(Array.from({ length: 20 }, (_, i) => piece(`Étude no. ${i + 1}`))).length).toBeLessThan(1500)
  })

  it('refuses a damaged link instead of half reading it', () => {
    const text = encodePieces(shared)
    for (const damaged of [text.slice(0, -10), text.slice(5), 'x', '', '%%%', 'a'.repeat(200_000)]) {
      expect(decodePieces(damaged)).toBeNull()
    }
  })

  it('reads a link nobody honest made as valid pieces or none', () => {
    const link = (data: unknown) => btoa(JSON.stringify(data)).replace(/=+$/, '')
    expect(decodePieces(link({ pieces: [] }))).toBeNull()
    expect(decodePieces(link([2, ['From the future', 120]]))).toBeNull()
    expect(decodePieces(link([1]))).toBeNull()
    expect(decodePieces(link([1, 'x', null, [], [{}], ['']]))).toBeNull()
    const [odd] = decodePieces(link([1, ['X', -5, 1e9, 'zz', '9', 'aq?', 'x', {}, null]])) ?? []
    expect(odd).toMatchObject({ name: 'X', bpm: 20, beatsPerBar: 16, beatUnit: 'quarter', subdivision: 'quarter' })
    expect(odd!.accents).toHaveLength(16)
    expect(odd!.accents.slice(0, 3)).toEqual(['accent', 'normal', 'normal'])
    expect(odd!.trainer).toEqual({ enabled: true, step: 5, everyBars: 4, target: 160 })
  })
})
