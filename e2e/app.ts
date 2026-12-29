import { expect, test as base, type Page } from '@playwright/test'

/** A click handed to the audio clock: when it is due, and the clock's and the page's time (s) as it was handed over. */
export interface Click {
  when: number
  now: number
  page: number
}

declare global {
  interface Window {
    clicks: Click[]
    audio: BaseAudioContext
    /** Links the page has copied, or handed to the share sheet. */
    shared: string[]
  }
}

interface Fixtures {
  /** What the browser has stored when the page first opens. */
  stored: Record<string, unknown>
}

/**
 * Every test also fails on an error, on content the page's own security policy blocks, and on a
 * request to any other site.
 */
export const test = base.extend<Fixtures>({
  stored: [{}, { option: true }],
  page: async ({ page, stored, baseURL }, use) => {
    const problems: string[] = []
    page.on('pageerror', (error) => {
      // WebKit's word for a service worker's download cut off because the page was left.
      if (/\/sw\.js due to access control checks\.$/.test(error.message)) return
      problems.push(`uncaught: ${error.message}`)
    })
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`)
    })
    page.on('request', (request) => {
      if (!request.url().startsWith(baseURL!) && !/^(data|blob):/.test(request.url())) {
        problems.push(`request to another site: ${request.url()}`)
      }
    })
    await page.addInitScript(seed, stored)
    await page.addInitScript(watch)
    await use(page)
    expect(problems, 'errors, blocked content or requests to other sites').toEqual([])
  },
})

export { expect }

function seed(stored: Record<string, unknown>): void {
  // Once: what the page stores itself after that is still there when it opens again.
  if (sessionStorage.getItem('seeded')) return
  sessionStorage.setItem('seeded', '1')
  const hints = { 'metronome:accent-hint-seen': '1', 'metronome:trainer-hint-seen': '1' }
  for (const [key, value] of Object.entries({ ...hints, ...stored })) {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
}

function watch(): void {
  // Not every browser puts these on the console by itself.
  document.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI, sample }) => {
    console.error(`blocked by the page's policy: ${effectiveDirective} ${blockedURI} ${sample}`)
  })
  window.clicks = []
  const { start } = AudioBufferSourceNode.prototype
  AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
    window.audio = this.context
    // Not the single silent sample that unlocks the sound on old iPhones.
    if (this.buffer!.length > 1) window.clicks.push({ when, now: this.context.currentTime, page: performance.now() / 1000 })
    start.call(this, when, ...rest)
  }
  window.shared = []
  const keep = (text: string) => Promise.resolve(void window.shared.push(text))
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: keep }, configurable: true })
  Object.defineProperty(navigator, 'share', { value: ({ url }: ShareData) => keep(url!), configurable: true })
}

/** The one button at the foot of the first screen (a toast can offer another 開始). */
export const start = (page: Page) => page.locator('#play', { hasText: '開始' })
export const stop = (page: Page) => page.locator('#play', { hasText: '停止' })
export const tempo = (page: Page) => page.getByRole('textbox', { name: '速度（BPM）' })
export const meter = (page: Page) => page.getByRole('combobox', { name: '拍號' })
export const toast = (page: Page) => page.locator('#toast')

/** The time signature as printed over the menu. */
export const signature = (page: Page) =>
  page.locator('.signature .time-signature').evaluate((printed) => [...printed.children].map((number) => number.textContent).join('/'))

export async function setTempo(page: Page, bpm: number): Promise<void> {
  await tempo(page).fill(String(bpm))
  await tempo(page).press('Enter')
}

/** The clicks scheduled so far. */
export const clicks = (page: Page) => page.evaluate(() => window.clicks)

/** Wait until the audio clock has moved on by `seconds` (a loaded machine may take longer). */
export async function listen(page: Page, seconds: number): Promise<void> {
  const from = await page.evaluate(() => window.audio.currentTime)
  await page.waitForFunction((until) => window.audio.currentTime >= until, from + seconds)
}
