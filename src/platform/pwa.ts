import { registerSW } from 'virtual:pwa-register'
import { showToast } from '../ui/toast'

/** Chromium-only event, not in the TypeScript DOM library. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const UPDATE_CHECK_MS = 60 * 60 * 1000

export function setupPwa(installButton: HTMLButtonElement, isPlaying: () => boolean): void {
  // Updates wait for the user to press "Reload" so a new version never interrupts playback.
  let reloadRequested = false
  let registration: ServiceWorkerRegistration | undefined
  /** Whether a version is installed and at work, so that the next one is an update. */
  let inPlace = false
  if ('serviceWorker' in navigator) void navigator.serviceWorker.ready.then(() => (inPlace = true))
  const takeUpdate = () => {
    const next = registration?.waiting
    if (!next) return window.location.reload() // another window has already let it in
    reloadRequested = true
    if (!navigator.serviceWorker.controller) {
      // On the first visit no service worker runs this page yet, so none hands it on to the next
      // (onNeedReload below is never called): open the new version once it is in place.
      next.addEventListener('statechange', () => {
        if (next.state === 'activated') window.location.reload()
      })
    }
    void updateServiceWorker(true)
  }
  const updateServiceWorker = registerSW({
    onNeedRefresh() {
      // Opened again while the first visit was still being set up, that very version is reported
      // as a new one. (Whether it waits doesn't tell: where no page is run by the old version yet,
      // a real update takes over at once.)
      if (!inPlace && !navigator.serviceWorker.controller) return
      showToast('updateAvailable', { label: 'reload', run: takeUpdate }, { waits: true })
    },
    // The new version took over. That also happens when "Reload" was pressed in another window
    // of the app, so only reload here if this window asked for it or isn't playing.
    onNeedReload() {
      if (reloadRequested || !isPlaying()) {
        window.location.reload()
      } else {
        showToast('updateAvailable', { label: 'reload', run: () => window.location.reload() }, { waits: true })
      }
    },
    onOfflineReady() {
      showToast('offlineReady', undefined, { waits: true })
    },
    onRegisteredSW(_url, registered) {
      registration = registered
      // An installed app can stay open for days; check for new versions periodically.
      setInterval(() => {
        if (!navigator.onLine || !registered || registered.installing) return
        registered.update().catch(() => {}) // out of reach after all: the next check may get through
      }, UPDATE_CHECK_MS)
    },
  })

  // iPhone and iPad browsers never offer an install prompt; Add to Home Screen sits in the Share
  // menu, so the button shows the steps instead.
  const manualInstall = needsManualInstall()
  if (manualInstall) installButton.hidden = false

  let installPrompt: BeforeInstallPromptEvent | null = null
  window.addEventListener('beforeinstallprompt', (event) => {
    // Show our own button instead of the browser's mini-infobar.
    event.preventDefault()
    installPrompt = event as BeforeInstallPromptEvent
    installButton.hidden = false
  })
  installButton.addEventListener('click', async () => {
    if (!installPrompt) {
      if (manualInstall) showToast('installSteps', undefined, { sticky: true })
      return
    }
    const prompt = installPrompt
    installPrompt = null
    installButton.hidden = true
    await prompt.prompt()
  })
  window.addEventListener('appinstalled', () => {
    installPrompt = null
    installButton.hidden = true
  })
}

/** On iOS or iPadOS, in the browser rather than opened from the Home Screen. */
function needsManualInstall(): boolean {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const fromHomeScreen =
    matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !fromHomeScreen
}
