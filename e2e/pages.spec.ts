import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import { expect, start, stop, test, toast } from './app'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/** What an accessibility checker finds wrong on the page as it is. */
async function violations(page: Page): Promise<string[]> {
  await page.evaluate(axe)
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: { run: (options: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }
    const { violations } = await axe.run({ resultTypes: ['violations'] })
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`)
  })
}

test.describe('languages', () => {
  test('changes language in place, and keeps playing', async ({ page }) => {
    await page.goto('./')
    await start(page).click()
    await page.getByRole('link', { name: 'EN', exact: true }).click()
    await expect(page).toHaveURL(/\/en\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#play')).toHaveText(/Stop/)
    await expect(page.getByRole('combobox', { name: 'Time signature' })).toBeVisible()
    await expect(page.locator('optgroup').first()).toHaveAttribute('label', 'Quarter-note beat')
    await expect(page.getByRole('link', { name: 'Privacy and licences' })).toHaveAttribute('href', './privacy/')

    // The choice outlasts the visit, also at the other address.
    await page.goto('./')
    await expect(page).toHaveURL(/\/en\/$/)
  })

  test.describe('to somebody whose browser is in English', () => {
    test.use({ locale: 'en-US' })

    test('offers the English page, and takes no for an answer', async ({ page }) => {
      await page.goto('./')
      await expect(toast(page)).toContainText('This metronome is also in English.')
      await toast(page).getByRole('button', { name: '關閉' }).click()
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
      await expect(toast(page).getByText('This metronome is also in English.')).toBeHidden()
    })
  })
})

test.describe('the page on privacy and licences', () => {
  test('is a link away, in the language in use, and leads back', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('link', { name: '隱私權與授權' }).click()
    await expect(page).toHaveURL(/\/privacy\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('隱私權與授權')
    await page.getByRole('link', { name: 'EN', exact: true }).click()
    await expect(page).toHaveURL(/\/en\/privacy\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy and licences')
    await page.getByRole('link', { name: 'Back to the metronome' }).click()
    await expect(page).toHaveURL(/\/en\/$/)
  })

  test('comes with the full licence texts', async ({ page, request }) => {
    await page.goto('./privacy/')
    const href = await page.getByRole('link', { name: 'licences.txt' }).getAttribute('href')
    const response = await request.get(href!)
    expect(response.ok()).toBe(true)
    expect(await response.text()).toContain('SIL OPEN FONT LICENSE')
  })
})

test('stores nothing but its own settings, and no cookie', async ({ page, context }) => {
  await page.goto('./')
  await page.getByRole('button', { name: '增加拍數' }).click()
  await page.getByRole('button', { name: '存下目前設定' }).click()
  await page.getByRole('textbox', { name: '曲名' }).fill('月光')
  await page.keyboard.press('Enter')
  await page.reload()
  expect((await page.evaluate(() => Object.keys(localStorage))).sort()).toEqual([
    'metronome:accent-hint-seen',
    'metronome:pieces:v1',
    'metronome:settings:v1',
    'metronome:trainer-hint-seen',
  ])
  expect(await context.cookies()).toEqual([])
})

test('shows its own page for an address that is not there', async ({ page }) => {
  await page.goto('./404.html')
  await expect(page.getByRole('heading')).toHaveText('找不到這個頁面')
  // Its style is let through by its own policy.
  expect(await page.locator('main').evaluate((main) => getComputedStyle(main).textAlign)).toBe('center')
  await page.getByRole('link', { name: '回到節拍器' }).click()
  await expect(start(page)).toBeVisible()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('says what is missing', async ({ page }) => {
    // By its class: text inside <noscript> is passed over when looking for text.
    const notice = page.locator('noscript .notice')
    await page.goto('./')
    await expect(notice).toBeVisible()
    await expect(notice).toHaveText(/^節拍器要有 JavaScript 才能運作/)
    await page.goto('./en/')
    await expect(notice).toHaveText(/^The metronome needs JavaScript/)
  })
})

test('works offline once it has been open', async ({ page, context }) => {
  await page.goto('./')
  await expect(toast(page)).toContainText('已可離線使用', { timeout: 15_000 })
  await context.setOffline(true)
  await page.reload()
  await start(page).click()
  await page.waitForFunction(() => window.clicks.length > 0)
  await expect(stop(page)).toBeVisible()
  await page.goto('./en/privacy/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy and licences')
})

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({
      colorScheme,
      stored: {
        'metronome:settings:v1': { language: 'zh-Hant', bpm: 90, trainer: { enabled: true, step: 5, everyBars: 2, target: 120 } },
        'metronome:pieces:v1': { current: 'a', pieces: [{ id: 'a', name: '月光', bpm: 54 }, { id: 'b', name: 'Gigue', bpm: 72 }] },
      },
    })

    test('has nothing for a checker to find', async ({ page }) => {
      await page.goto('./')
      expect(await violations(page), 'the metronome, with the trainer on').toEqual([])
      await start(page).click()
      expect(await violations(page), 'while playing').toEqual([])
      await page.getByRole('button', { name: '新增', exact: true }).click()
      expect(await violations(page), 'naming a piece').toEqual([])
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: '編輯', exact: true }).click()
      expect(await violations(page), 'editing the pieces').toEqual([])
      await page.goto('./privacy/')
      expect(await violations(page), 'privacy').toEqual([])
      await page.goto('./404.html')
      expect(await violations(page), 'not found').toEqual([])
    })
  })
}
