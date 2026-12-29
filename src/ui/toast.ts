import { t, type MessageKey } from '../i18n'

/** Toasts hold message keys, not text, so they follow a language switch while shown. */
export interface ToastAction {
  label: MessageKey
  run: () => void
}

export interface ToastOptions {
  /** Called when the user closes the toast without acting on it. */
  dismissed?: () => void
  /** Language of the message and action when it isn't the page's (an offer of the other language). */
  lang?: string
  /** Stays until closed even without an action (steps to follow at leisure). */
  sticky?: boolean
  /** What fills the {places} of the message. */
  vars?: Record<string, string | number>
  /** Goes by itself after this many ms, action and all (an undo nobody needed). */
  expires?: number
  /**
   * Nothing the user has just done, and in no hurry: it waits its turn under what is showing, so it
   * never takes the place of an answer being read or of a button about to be pressed.
   */
  waits?: boolean
}

interface Toast extends ToastOptions {
  message: MessageKey
  action?: ToastAction
}

const toast = document.getElementById('toast')!
const text = document.getElementById('toast-text')!
const actionButton = document.getElementById('toast-action') as HTMLButtonElement
const closeButton = document.getElementById('toast-close') as HTMLButtonElement

/**
 * Toasts with an action (e.g. "Reload" for an update) stay until used or dismissed, unless they say
 * when they expire, and are never lost: a newer one shows on top (unless it `waits`) and the older
 * one returns afterwards. A plain message shows over them for a few seconds, unless one that needs the user
 * arrives after it.
 */
const persistent: Toast[] = []
let transient: Toast | null = null
let hideTimer: number | undefined

function close(): void {
  if (transient) clearTransient()
  else persistent.pop()?.dismissed?.()
  render()
}

closeButton.addEventListener('click', close)
// Escape closes the toast on top, unless a field is using the key (the tempo being typed).
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || toast.hidden || event.isComposing) return
  if (event.target instanceof HTMLElement && event.target.matches('input, select, textarea')) return
  close()
})
actionButton.addEventListener('click', () => {
  const top = persistent.pop()
  render()
  top?.action?.run()
})

export function showToast(message: MessageKey, action?: ToastAction, options: ToastOptions = {}): void {
  if (options.waits && !action && !toast.hidden) return // a mere note isn't worth keeping for later
  if (action || options.sticky) {
    if (!options.waits) clearTransient()
    // The same message again replaces the first, except where each is about something of its own (an undo).
    if (options.expires === undefined) dismissToast(message)
    const item: Toast = { message, action, ...options }
    if (options.waits) persistent.unshift(item)
    else persistent.push(item)
    if (options.expires !== undefined) window.setTimeout(expire, options.expires, item)
  } else {
    clearTransient()
    transient = { message, vars: options.vars }
    hideTimer = window.setTimeout(() => {
      transient = null
      render()
    }, 4000)
  }
  render()
}

/** Its time is up, unless the user is just reaching for it. */
function expire(item: Toast): void {
  const index = persistent.indexOf(item)
  if (index === -1) return
  if (index === persistent.length - 1 && toast.matches(':hover, :focus-within')) {
    window.setTimeout(expire, 2000, item)
    return
  }
  persistent.splice(index, 1)
  render()
}

/** Remove a persistent toast once it no longer applies (e.g. playback restarted). */
export function dismissToast(message: MessageKey): void {
  const index = persistent.findIndex((item) => item.message === message)
  if (index !== -1) {
    persistent.splice(index, 1)
    render()
  }
}

/** Remove a persistent toast the user has passed over, as if they had closed it. */
export function declineToast(message: MessageKey): void {
  const declined = persistent.find((item) => item.message === message)
  if (!declined) return
  dismissToast(message)
  declined.dismissed?.()
}

function clearTransient(): void {
  clearTimeout(hideTimer)
  transient = null
}

/** Show the current toast in the current language. */
export function render(): void {
  const current = transient ?? persistent.at(-1)
  toast.hidden = !current
  if (!current) return
  text.textContent = t(current.message, current.vars)
  actionButton.hidden = !current.action
  actionButton.textContent = current.action ? t(current.action.label) : ''
  for (const part of [text, actionButton]) {
    if (current.lang) part.lang = current.lang
    else part.removeAttribute('lang')
  }
}
