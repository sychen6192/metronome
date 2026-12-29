import { cp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { clicks, expect, start, stop, test as base, toast } from './app'

interface Site {
  url: string
  /** Take the server away. */
  close: () => Promise<void>
  /** Put another version on it: the same page, marked. */
  publish: (version: string) => Promise<void>
}

/** A copy of the build on a server of its own, to be taken away (offline for real, in every browser) or updated. */
const test = base.extend<{ site: Site }>({
  site: async ({}, use, testInfo) => {
    const outDir = testInfo.outputPath('site')
    await cp(fileURLToPath(new URL('../dist', import.meta.url)), outDir, { recursive: true })
    const server = await preview({ build: { outDir }, preview: { port: 0 } })
    let open = true
    const close = async () => {
      if (open) await server.close()
      open = false
    }
    const edit = async (file: string, from: RegExp, to: string) => {
      const path = join(outDir, file)
      const before = await readFile(path, 'utf8')
      const after = before.replace(from, to)
      if (after === before) throw new Error(`Nothing in ${file} to mark a new version with`)
      await writeFile(path, after)
    }
    await use({
      url: server.resolvedUrls!.local[0]!,
      close,
      publish: async (version) => {
        await edit('index.html', /<html /, `<html data-version="${version}" `)
        await edit('sw.js', /(url:"index\.html",revision:")[^"]*/, `$1${version}`)
      },
    })
    await close()
  },
  baseURL: async ({ site }, use) => use(site.url),
})

test('works without a connection once it has been open', async ({ page, site }) => {
  await page.goto('./')
  await expect(toast(page)).toContainText('已可離線使用', { timeout: 15_000 })
  await site.close()
  await page.reload()
  await start(page).click()
  await page.waitForFunction(() => window.clicks.length > 0)
  await expect(stop(page)).toBeVisible()
  await page.goto('./en/privacy/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy and licences')
})

test('never takes a first visit for a new version, however often it is opened again', async ({ page }) => {
  for (let i = 0; i < 6; i++) {
    await page.goto('./')
    await page.waitForTimeout(100 * i)
  }
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active)
  await expect(toast(page)).not.toContainText('有新版本可用')
})

test('lets a new version wait its turn under what is being answered', async ({ page, site }) => {
  await page.goto('./')
  await expect(toast(page)).toContainText('已可離線使用', { timeout: 15_000 })
  const shared = Buffer.from(JSON.stringify([1, ['Gigue', 72, 2, 'd', '3', 'an']])).toString('base64url')
  await page.goto(`./#pieces=${shared}`)
  await expect(toast(page)).toContainText('收到曲目「Gigue」')
  await site.publish('next')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting)
  await page.waitForTimeout(500)
  await expect(toast(page)).toContainText('收到曲目「Gigue」')
  await toast(page).getByRole('button', { name: '加入' }).click()
  await expect(toast(page)).toContainText('已加入曲目清單')
  await expect(toast(page)).toContainText('有新版本可用')
})

// On the first visit the page isn't run by the service worker yet; on later ones it is.
for (const visit of ['first', 'second'] as const) {
  test(`plays on while a new version waits, and takes it when told to: ${visit} visit`, async ({ page, site }) => {
    await page.goto('./')
    await expect(toast(page)).toContainText('已可離線使用', { timeout: 15_000 })
    if (visit === 'second') await page.reload()
    await start(page).click()
    await site.publish('next')
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await expect(toast(page)).toContainText('有新版本可用')
    const played = (await clicks(page)).length
    await page.waitForFunction((count) => window.clicks.length > count, played)
    await expect(page.locator('html')).not.toHaveAttribute('data-version')

    await toast(page).getByRole('button', { name: '重新載入' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-version', 'next')
    await expect(start(page)).toBeVisible()
  })
}
