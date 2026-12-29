import type { BeatUnit } from './meter'
import type { Accent, Subdivision } from './rhythm'
import { isRecord, sanitizeSettings, type Settings } from './settings'

/** What a piece is practised with. The sound, volume and language belong to the device instead. */
export type PieceSettings = Pick<Settings, 'bpm' | 'beatsPerBar' | 'beatUnit' | 'subdivision' | 'accents' | 'trainer'>

export interface NewPiece extends PieceSettings {
  name: string
}

export interface Piece extends NewPiece {
  id: string
}

/** The pieces kept on this device, in the player's own order, and the one being practised. */
export interface Programme {
  readonly pieces: readonly Piece[]
  readonly current: string | null
}

export const PIECES_KEY = 'metronome:pieces:v1'
export const MAX_PIECES = 200
export const MAX_NAME = 60

const EMPTY: Programme = { pieces: [], current: null }

export function pieceSettings({ bpm, beatsPerBar, beatUnit, subdivision, accents, trainer }: PieceSettings): PieceSettings {
  return { bpm, beatsPerBar, beatUnit, subdivision, accents, trainer }
}

export function sameSettings(a: PieceSettings, b: PieceSettings): boolean {
  return JSON.stringify(pieceSettings(a)) === JSON.stringify(pieceSettings(b))
}

/** A name on one line, without space around it and no longer than fits; '' when there is none. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return [...raw.replace(/[\s\p{Cc}]+/gu, ' ').trim()].slice(0, MAX_NAME).join('').trim()
}

function sanitizePiece(raw: unknown): NewPiece | null {
  if (!isRecord(raw)) return null
  const name = cleanName(raw.name)
  return name ? { name, ...pieceSettings(sanitizeSettings(raw)) } : null
}

// ---------------------------------------------------------------------------------------------
// Storage

/** Turn anything (JSON written by another version, or by hand) into a valid programme. */
export function sanitizeProgramme(raw: unknown): Programme {
  if (!isRecord(raw) || !Array.isArray(raw.pieces)) return EMPTY
  const pieces: Piece[] = []
  // All of them, also past MAX_PIECES: that limits adding, and an undo may go one over it.
  for (const item of raw.pieces as unknown[]) {
    const piece = sanitizePiece(item)
    if (!piece) continue
    const id = isRecord(item) && typeof item.id === 'string' && item.id !== '' ? item.id : ''
    pieces.push({ id: id && !pieces.some((other) => other.id === id) ? id : newId(pieces), ...piece })
  }
  const current = pieces.some((piece) => piece.id === raw.current) ? (raw.current as string) : null
  return { pieces, current }
}

export function loadProgramme(storage: Pick<Storage, 'getItem'> | undefined): Programme {
  try {
    return sanitizeProgramme(JSON.parse(storage?.getItem(PIECES_KEY) ?? 'null'))
  } catch {
    return EMPTY
  }
}

/** Whether it was kept: storage can be blocked or full, and then the player must be told. */
export function saveProgramme(storage: Pick<Storage, 'setItem'> | undefined, programme: Programme): boolean {
  try {
    if (!storage) return false
    storage.setItem(PIECES_KEY, JSON.stringify(programme))
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------------------------
// Changes, each returning a new programme

function newId(pieces: readonly Piece[]): string {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 10)
    if (id && !pieces.some((piece) => piece.id === id)) return id
  }
}

/** Add a piece at the end and practise it. */
export function addPiece(programme: Programme, piece: NewPiece): Programme {
  if (programme.pieces.length >= MAX_PIECES) return programme
  const id = newId(programme.pieces)
  return { pieces: [...programme.pieces, { id, ...piece }], current: id }
}

export function changePiece(programme: Programme, id: string, change: Partial<NewPiece>): Programme {
  return { ...programme, pieces: programme.pieces.map((piece) => (piece.id === id ? { ...piece, ...change } : piece)) }
}

export function movePiece(programme: Programme, id: string, by: number): Programme {
  const pieces = programme.pieces.slice()
  const from = pieces.findIndex((piece) => piece.id === id)
  const to = from + by
  if (from === -1 || to < 0 || to >= pieces.length) return programme
  pieces.splice(to, 0, ...pieces.splice(from, 1))
  return { ...programme, pieces }
}

export function removePiece({ pieces, current }: Programme, id: string): Programme {
  return { pieces: pieces.filter((piece) => piece.id !== id), current: current === id ? null : current }
}

/** Put a removed piece back where it was. */
export function restorePiece(programme: Programme, piece: Piece, index: number): Programme {
  if (programme.pieces.some((other) => other.id === piece.id)) return programme
  const pieces = programme.pieces.slice()
  pieces.splice(index, 0, piece)
  return { ...programme, pieces }
}

/** Add pieces someone shared, passing over the ones already here just as they are. */
export function receivePieces(programme: Programme, received: readonly NewPiece[]): Programme {
  const pieces = programme.pieces.slice()
  for (const piece of received) {
    if (pieces.length >= MAX_PIECES) break
    if (!findPiece(pieces, piece)) pieces.push({ id: newId(pieces), ...piece })
  }
  return { ...programme, pieces }
}

/** The piece that a link would write the same: the numbers of a speed trainer that is off don't count. */
export function findPiece(pieces: readonly Piece[], piece: NewPiece): Piece | undefined {
  const written = JSON.stringify(row(piece))
  return pieces.find((other) => other.name === piece.name && JSON.stringify(row(other)) === written)
}

// ---------------------------------------------------------------------------------------------
// Sharing: the pieces written into a link

const UNIT_CODES: Record<BeatUnit, string> = { quarter: 'q', eighth: 'e', 'dotted-quarter': 'd', half: 'h' }
const SUBDIVISION_CODES: Record<Subdivision, string> = {
  quarter: '1',
  eighth: '2',
  triplet: '3',
  sixteenth: '4',
  sextuplet: '6',
  swing: 's',
}
const ACCENT_CODES: Record<Accent, string> = { accent: 'a', normal: 'n', mute: 'm' }

const decode = <T extends string>(codes: Record<T, string>, code: unknown): T | undefined =>
  (Object.keys(codes) as T[]).find((key) => codes[key] === code)

/** The first item of what a link holds: how the rest is written. */
const LINK_VERSION = 1
/** Far more than MAX_PIECES take: a longer text isn't one of ours. */
const MAX_LINK = 100_000

/** One piece as a link writes it. A speed trainer that is off isn't sent along. */
function row({ name, bpm, beatsPerBar, beatUnit, subdivision, accents, trainer }: NewPiece): unknown[] {
  return [
    name,
    bpm,
    beatsPerBar,
    UNIT_CODES[beatUnit],
    SUBDIVISION_CODES[subdivision],
    accents.map((accent) => ACCENT_CODES[accent]).join(''),
    ...(trainer.enabled ? [trainer.step, trainer.everyBars, trainer.target] : []),
  ]
}

/** Pieces as short text for a link. */
export function encodePieces(pieces: readonly NewPiece[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify([LINK_VERSION, ...pieces.map(row)]))
  const base64 = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The pieces a link holds, or null when it is damaged (cut short by a chat, say) or not ours. */
export function decodePieces(text: string): NewPiece[] | null {
  if (text.length > MAX_LINK) return null
  try {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0))
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!Array.isArray(data) || data[0] !== LINK_VERSION) return null
    const pieces = data.slice(1, MAX_PIECES + 1).flatMap((item: unknown) => {
      if (!Array.isArray(item)) return []
      const [name, bpm, beatsPerBar, unit, subdivision, accents, step, everyBars, target] = item as unknown[]
      const piece = sanitizePiece({
        name,
        bpm,
        beatsPerBar,
        beatUnit: decode(UNIT_CODES, unit),
        subdivision: decode(SUBDIVISION_CODES, subdivision),
        accents: typeof accents === 'string' ? [...accents].map((code) => decode(ACCENT_CODES, code)) : undefined,
        trainer: step === undefined ? undefined : { enabled: true, step, everyBars, target },
      })
      return piece ? [piece] : []
    })
    return pieces.length > 0 ? pieces : null
  } catch {
    return null
  }
}
