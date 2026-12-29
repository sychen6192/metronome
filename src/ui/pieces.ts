import { timeSignature } from '../core/meter'
import {
  MAX_NAME,
  MAX_PIECES,
  PIECES_KEY,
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
  saveProgramme,
  type NewPiece,
  type Piece,
  type PieceSettings,
  type Programme,
} from '../core/pieces'
import { t, type MessageKey } from '../i18n'
import { BEAT_NOTE } from './notation'
import { showToast } from './toast'

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

/** What the list needs of the metronome around it. */
export interface PieceListHost {
  storage: () => Storage | undefined
  /** What is set now, as a piece would keep it. */
  settings: () => PieceSettings
  /** Set the metronome to a piece. */
  open: (piece: PieceSettings) => void
  /** This page's address, which a shared link goes on from. */
  address: () => string
}

/** Pieces in a link: the part after the #, which never reaches a server. */
const SHARED = /#pieces=([\w-]*)/
const UNDO_MS = 10_000

/** What can be done to one piece while the list is being edited, and the icon for it. */
const TOOLS = [
  { tool: 'up', label: 'pieceUp', icon: 'M12 19V5m0 0-6 6m6-6 6 6' },
  { tool: 'down', label: 'pieceDown', icon: 'M12 5v14m0 0 6-6m-6 6-6-6' },
  { tool: 'share', label: 'pieceShare', icon: 'M12 15V3.5m0 0L8 7.5m4-4 4 4M7.5 11H5.5v9.5h13V11h-2' },
  { tool: 'remove', label: 'pieceRemove', icon: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 11v5M13.7 11v5' },
] as const satisfies readonly { tool: string; label: MessageKey; icon: string }[]
type Tool = (typeof TOOLS)[number]['tool']

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...content: (Node | string)[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag)
  made.className = className
  made.append(...content)
  return made
}

function hiddenFromReaders<T extends Element>(made: T): T {
  made.setAttribute('aria-hidden', 'true')
  return made
}

/**
 * The pieces being practised, set like a concert programme: name, leader, how it is played. A tap
 * sets the metronome to a piece; editing renames, moves, shares and removes them. They are kept on
 * this device only, and shared as a link that holds them whole.
 */
export class PieceList {
  private readonly head = byId('pieces-actions')
  private readonly list = byId<HTMLOListElement>('piece-list')
  private readonly status = byId('pieces-status')
  private readonly updateButton = byId<HTMLButtonElement>('piece-update')
  private readonly addButton = byId<HTMLButtonElement>('piece-add')
  private readonly addLabel = byId('piece-add-label')
  private readonly shareButton = byId<HTMLButtonElement>('pieces-share')
  private readonly editButton = byId<HTMLButtonElement>('pieces-edit')
  private readonly form = byId<HTMLFormElement>('piece-form')
  private readonly nameField = byId<HTMLInputElement>('piece-name')

  private programme: Programme
  private editing = false
  /** Whether the browser keeps the list. If not, it lives as long as the page does. */
  private kept = true
  private askedToPersist = false

  constructor(private readonly host: PieceListHost) {
    this.programme = loadProgramme(host.storage())

    this.addButton.addEventListener('click', () => this.openForm())
    this.updateButton.addEventListener('click', () => this.updateCurrent())
    this.shareButton.addEventListener('click', () => void this.share(this.programme.pieces))
    this.editButton.addEventListener('click', () => {
      this.editing = !this.editing
      this.render()
    })

    this.form.addEventListener('submit', (event) => {
      event.preventDefault()
      this.addNamed()
    })
    this.form.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.isComposing) this.closeForm(this.addButton)
    })
    byId('piece-cancel').addEventListener('click', () => this.closeForm(this.addButton))
    // An app on the home screen can't be opened by a link (iPhone), so a link can be pasted here.
    // On input: some keyboards put the clipboard in as if it were typed. (cleanName keeps a name short;
    // a limit on the field would cut the link.)
    this.nameField.addEventListener('input', () => {
      const link = SHARED.exec(this.nameField.value)
      if (!link || link[1] === '') return
      this.closeForm(this.addButton)
      this.receive(decodePieces(link[1]!), 'asked')
    })

    this.list.addEventListener('click', (event) => {
      const button = (event.target as Element).closest('button')
      const piece = button && this.pieceOf(button)
      if (!piece) return
      if (button.dataset.tool) this.use(button.dataset.tool as Tool, piece)
      else this.open(piece)
    })
    this.list.addEventListener('change', (event) => this.rename(event.target as HTMLInputElement))
    this.list.addEventListener('keydown', (event) => {
      if (!(event.target instanceof HTMLInputElement) || event.isComposing) return
      if (event.key === 'Escape') event.target.value = this.pieceOf(event.target)?.name ?? ''
      if (event.key === 'Escape' || event.key === 'Enter') event.target.blur()
    })

    // Changed in another window: show it here too, unless a name is being typed.
    window.addEventListener('storage', (event) => {
      if ((event.key !== PIECES_KEY && event.key !== null) || !this.kept) return
      this.programme = this.latest()
      const focused = document.activeElement
      if (!(focused instanceof HTMLInputElement && this.list.contains(focused))) this.render()
    })
    window.addEventListener('hashchange', () => this.readLink())
  }

  /** The whole list, in the current language. The keyboard stays on the control it was on. */
  render(): void {
    const { pieces } = this.programme
    if (pieces.length === 0) this.editing = false
    const focused = document.activeElement
    const { id, tool } = focused instanceof HTMLElement && this.list.contains(focused) ? focused.dataset : {}
    this.list.hidden = pieces.length === 0
    this.list.replaceChildren(
      ...pieces.map((piece, index) => (this.editing ? this.editRow(piece, index) : this.row(piece))),
    )
    if (id) this.control(id, tool)?.focus({ preventScroll: true })
    this.addButton.hidden = this.editing
    this.addLabel.textContent = t(pieces.length === 0 ? 'pieceSave' : 'pieceAdd')
    this.nameField.placeholder = t('pieceNameHint')
    this.shareButton.hidden = !this.editing || pieces.length < 2
    this.editButton.hidden = pieces.length === 0
    this.editButton.textContent = t(this.editing ? 'piecesDone' : 'piecesEdit')
    this.refresh()
  }

  /** Mark the piece being practised, and offer to update it once what is set is no longer what it keeps. */
  refresh(): void {
    const current = this.current
    for (const button of this.list.querySelectorAll<HTMLElement>('.piece')) {
      if (button.dataset.id === current?.id) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    }
    const changed = current !== undefined && !this.editing && !sameSettings(current, this.host.settings())
    this.updateButton.hidden = !changed
    if (changed) this.updateButton.setAttribute('aria-label', t('pieceUpdateLabel', { name: current.name }))
  }

  /**
   * Pieces in the address (a shared link was opened), offered. They stay in it until the offer is
   * taken or closed, so opening the page again (a new version, another browser) doesn't lose them.
   */
  readLink(): void {
    const link = SHARED.exec(location.hash)
    if (link) this.receive(decodePieces(link[1]!), 'offer')
  }

  private clearLink(): void {
    if (SHARED.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search)
  }

  // -------------------------------------------------------------------------------------------
  // Rows

  private row(piece: Piece): HTMLLIElement {
    const [upper, lower] = timeSignature(piece)
    const button = element(
      'button',
      'piece',
      element('span', 'piece-name', piece.name),
      hiddenFromReaders(element('span', 'piece-leader')),
      hiddenFromReaders(
        element('span', 'time-signature', element('span', '', String(upper)), element('span', '', String(lower))),
      ),
      hiddenFromReaders(
        element(
          'span',
          'piece-mark',
          element('span', 'mark-note', BEAT_NOTE[piece.beatUnit]),
          element('span', 'mark-equals', '='),
          element('span', '', String(piece.bpm)),
        ),
      ),
      element('span', 'sr-only', t('pieceValues', { signature: `${upper}/${lower}`, bpm: piece.bpm })),
    )
    button.type = 'button'
    button.dataset.id = piece.id
    return element('li', '', button)
  }

  private editRow(piece: Piece, index: number): HTMLLIElement {
    const name = element('input', '')
    name.type = 'text'
    name.value = piece.name
    name.maxLength = MAX_NAME
    name.autocomplete = 'off'
    name.enterKeyHint = 'done'
    name.setAttribute('aria-label', t('pieceName'))
    name.dataset.id = piece.id
    const tools = TOOLS.map(({ tool, icon }) => {
      const button = element('button', 'icon-button')
      button.type = 'button'
      button.dataset.id = piece.id
      button.dataset.tool = tool
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}" /></svg>`
      button.disabled = (tool === 'up' && index === 0) || (tool === 'down' && index === this.programme.pieces.length - 1)
      return button
    })
    const row = element('li', 'piece-edit', name, element('span', 'piece-tools', ...tools))
    this.labelTools(row, piece.name)
    return row
  }

  private labelTools(row: Element, name: string): void {
    for (const { tool, label } of TOOLS) row.querySelector(`[data-tool="${tool}"]`)?.setAttribute('aria-label', t(label, { name }))
  }

  /** One of a piece's tools; without a name, the piece itself (its name, while editing). */
  private control(id: string, tool?: string): HTMLElement | null {
    return this.list.querySelector(`[data-id="${CSS.escape(id)}"]${tool ? `[data-tool="${tool}"]:not(:disabled)` : ''}`)
  }

  private pieceOf(control: HTMLElement): Piece | undefined {
    return this.programme.pieces.find((piece) => piece.id === control.dataset.id)
  }

  private get current(): Piece | undefined {
    return this.programme.pieces.find((piece) => piece.id === this.programme.current)
  }

  // -------------------------------------------------------------------------------------------
  // Changes

  /** Change the list and keep it. Another window may have changed it since: from what is stored now. */
  private change(by: (programme: Programme) => Programme): void {
    this.programme = by(this.latest())
    const kept = saveProgramme(this.host.storage(), this.programme)
    if (!kept && this.kept) showToast('piecesNotKept', undefined, { sticky: true })
    this.kept = kept
  }

  /** The list as stored, with the piece being practised in this window. */
  private latest(): Programme {
    if (!this.kept) return this.programme
    const { pieces } = loadProgramme(this.host.storage())
    const { current } = this.programme
    return { pieces, current: pieces.some((piece) => piece.id === current) ? current : null }
  }

  private open(piece: Piece): void {
    this.change((programme) => ({ ...programme, current: piece.id }))
    this.host.open(pieceSettings(piece))
    this.refresh()
  }

  private updateCurrent(): void {
    const current = this.current
    if (!current) return
    this.change((programme) => changePiece(programme, current.id, pieceSettings(this.host.settings())))
    this.render()
    this.focusCurrent()
  }

  /** The button pressed is gone: the keyboard goes on from the piece it was about. */
  private focusCurrent(): void {
    this.list.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true })
  }

  private openForm(): void {
    if (this.programme.pieces.length >= MAX_PIECES) {
      showToast('piecesFull', undefined, { vars: { n: MAX_PIECES } })
      return
    }
    this.head.hidden = true
    this.form.hidden = false
    this.nameField.value = ''
    this.nameField.focus()
  }

  private closeForm(next?: HTMLElement): void {
    this.form.hidden = true
    this.head.hidden = false
    next?.focus()
  }

  private addNamed(): void {
    const name = cleanName(this.nameField.value)
    if (name === '') {
      // Nothing but spaces: emptied, the field says itself that it needs a name.
      this.nameField.value = ''
      this.form.reportValidity()
      return
    }
    this.change((programme) => addPiece(programme, { name, ...pieceSettings(this.host.settings()) }))
    this.askToPersist()
    this.closeForm()
    this.render()
    this.focusCurrent()
  }

  /** A phone short of space then leaves the list alone. Once a visit: Firefox puts it to the player. */
  private askToPersist(): void {
    if (this.askedToPersist) return
    this.askedToPersist = true
    void navigator.storage?.persist?.().catch(() => false)
  }

  private rename(field: HTMLInputElement): void {
    const piece = this.pieceOf(field)
    if (!piece) return
    const name = cleanName(field.value) || piece.name
    field.value = name
    if (name === piece.name) return
    this.change((programme) => changePiece(programme, piece.id, { name }))
    // Not drawn again: the tap that ended the typing may be on its way to a button in this list.
    this.labelTools(field.closest('li')!, name)
  }

  private use(tool: Tool, piece: Piece): void {
    if (tool === 'share') void this.share([piece])
    else if (tool === 'remove') this.remove(piece)
    else this.move(piece, tool === 'up' ? -1 : 1)
  }

  private move(piece: Piece, by: -1 | 1): void {
    this.change((programme) => movePiece(programme, piece.id, by))
    this.render()
    // At either end the arrow just pressed goes out: the other one takes over.
    const [arrow, other] = by < 0 ? ['up', 'down'] : ['down', 'up']
    ;(this.control(piece.id, arrow) ?? this.control(piece.id, other))?.focus()
    const n = this.programme.pieces.findIndex(({ id }) => id === piece.id) + 1
    this.status.textContent = t('pieceMoved', { name: piece.name, n })
  }

  private remove(piece: Piece): void {
    const index = this.programme.pieces.findIndex(({ id }) => id === piece.id)
    const practised = this.programme.current === piece.id
    this.change((programme) => removePiece(programme, piece.id))
    this.render()
    const next = this.programme.pieces[index] ?? this.programme.pieces.at(-1)
    if (next) this.control(next.id, 'remove')?.focus()
    else this.addButton.focus()
    const undo = () => {
      this.change((programme) => {
        const restored = restorePiece(programme, piece, index)
        return practised && restored.current === null ? { ...restored, current: piece.id } : restored
      })
      this.render()
    }
    showToast('pieceRemoved', { label: 'undo', run: undo }, { vars: { name: piece.name }, expires: UNDO_MS })
  }

  // -------------------------------------------------------------------------------------------
  // Sharing

  /** On a phone through its share sheet; elsewhere the link is copied. */
  private async share(pieces: readonly Piece[]): Promise<void> {
    const url = `${this.host.address()}#pieces=${encodePieces(pieces)}`
    const title = pieces.length === 1 ? pieces[0]!.name : t('piecesTitle', { n: pieces.length })
    if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
      try {
        return await navigator.share({ title, text: title, url })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return // the sheet was closed
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      showToast('linkCopied')
    } catch {
      showToast('shareFailed')
    }
  }

  /** Pieces from a link: `offer` them (the link was opened) or add them (it was pasted here). */
  private receive(pieces: NewPiece[] | null, how: 'offer' | 'asked'): void {
    if (!pieces) {
      this.clearLink()
      return showToast('linkBroken')
    }
    const add = () => (pieces.length === 1 ? this.addOne(pieces[0]!) : this.addSeveral(pieces))
    if (how === 'asked') return add()
    const taken = () => {
      this.clearLink()
      add()
    }
    const action = { label: 'addShared', run: taken } as const
    const dismissed = () => this.clearLink()
    if (pieces.length === 1) showToast('sharedPiece', action, { vars: { name: pieces[0]!.name }, dismissed })
    else showToast('sharedPieces', action, { vars: { n: pieces.length }, dismissed })
  }

  /** One piece is there to be played: it is added and opened. */
  private addOne(received: NewPiece): void {
    this.change((programme) => receivePieces(programme, [received]))
    this.render()
    const piece = findPiece(this.programme.pieces, received)
    if (!piece) return showToast('piecesFull', undefined, { vars: { n: MAX_PIECES } })
    this.open(piece)
    showToast('pieceAdded')
  }

  /** Several are there to choose from: they are added, and shown. */
  private addSeveral(received: NewPiece[]): void {
    const before = this.programme.pieces.length
    this.change((programme) => receivePieces(programme, received))
    this.render()
    const n = this.programme.pieces.length - before
    const full = received.some((piece) => !findPiece(this.programme.pieces, piece))
    if (full && n === 0) showToast('piecesFull', undefined, { vars: { n: MAX_PIECES } })
    else if (full) showToast('piecesPartly', undefined, { vars: { n, total: received.length, max: MAX_PIECES } })
    else if (n === 0) showToast('piecesKnown')
    else if (n === 1) showToast('pieceAdded')
    else showToast('piecesAdded', undefined, { vars: { n } })
    // The added ones are the last; those that were there already can be anywhere.
    ;(n > 0 ? this.list.lastElementChild : this.list)?.scrollIntoView({ block: 'center' })
  }
}
