import { clicks, expect, listen, setTempo, start, stop, tempo, test, toast, type Click } from './app'

/** How far each click is from an even grid of `period` seconds, and how many the grid is missing. */
function compare(all: readonly Click[], period: number) {
  const first = all[0]!.when
  const steps = all.map(({ when }) => (when - first) / period)
  const off = steps.map((step) => Math.abs(step - Math.round(step)) * period)
  return { worst: Math.max(...off), missing: Math.round(steps.at(-1)!) - (all.length - 1), latest: Math.max(...all.map(({ when, now }) => now - when)) }
}

/** Where clicks are missing, and how far the audio clock and the page's own moved on meanwhile. */
function gaps(all: readonly Click[], period: number): string {
  const s = (seconds: number) => seconds.toFixed(3)
  return all
    .slice(1)
    .map((click, i) => ({ click, last: all[i]! }))
    .filter(({ click, last }) => click.when - last.when > period * 1.5)
    .map(({ click, last }) => `${s(last.when)} to ${s(click.when)}: handed over at ${s(last.now)} and ${s(click.now)}, ${s(click.page - last.page)} s apart for the page`)
    .join('; ')
}

test.describe('timing', () => {
  for (const { name, settings, period } of [
    { name: 'quarters at 120', settings: { bpm: 120 }, period: 0.5 },
    { name: 'triplets at 187', settings: { bpm: 187, subdivision: 'triplet' }, period: 60 / 187 / 3 },
    { name: 'the fastest there is', settings: { bpm: 300, beatUnit: 'dotted-quarter', beatsPerBar: 2, subdivision: 'sextuplet' }, period: 0.2 / 6 },
  ]) {
    test.describe(name, () => {
      test.use({ stored: { 'metronome:settings:v1': { language: 'zh-Hant', ...settings } } })

      test('puts every click exactly on the beat, also while the page is busy', async ({ page }) => {
        await page.goto('./')
        await start(page).click()
        await page.waitForFunction(() => window.clicks.length > 0)
        for (let i = 0; i < 8; i++) {
          await listen(page, 0.35)
          // The page held up for 90 ms, as redrawing on a slow phone does.
          await page.evaluate(() => {
            const end = performance.now() + 90
            while (performance.now() < end);
          })
        }
        const all = await clicks(page)
        const { worst, missing, latest } = compare(all, period)
        expect(worst).toBeLessThan(1e-6)
        expect(missing, `clicks left out: ${gaps(all, period)}`).toBe(0)
        expect(latest, 'handed over before it was due').toBeLessThan(0)
      })
    })
  }

  test.describe('a slow tempo', () => {
    test.use({ stored: { 'metronome:settings:v1': { language: 'zh-Hant', bpm: 20 } } })

    test('gives way at once to a faster one', async ({ page }) => {
      await page.goto('./')
      await start(page).click()
      await page.waitForFunction(() => window.clicks.length === 1)
      await listen(page, 0.4)
      await setTempo(page, 200)
      const changed = await page.evaluate(() => window.audio.currentTime)
      await page.waitForFunction(() => window.clicks.length > 1)
      const next = (await clicks(page))[1]!.when
      expect(next - changed).toBeLessThan(0.45)
    })
  })
})

test.describe('starting and stopping', () => {
  test('starts and stops with the button and with Space', async ({ page }) => {
    await page.goto('./')
    await start(page).click()
    await expect(stop(page)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(start(page)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(stop(page)).toBeVisible()
  })

  test('leaves Space to Start after a menu was used by hand', async ({ page }) => {
    await page.goto('./')
    await page.getByLabel('音色').selectOption('wood')
    await page.keyboard.press('Space')
    await expect(stop(page)).toBeVisible()
    await expect(page.getByLabel('音色')).toHaveValue('wood')
  })

  test('starts again after the system has taken the sound away', async ({ page }) => {
    await page.goto('./')
    await start(page).click()
    await page.waitForFunction(() => window.clicks.length > 0)
    await page.evaluate(() => (window.audio as AudioContext).close())
    await expect(toast(page)).toContainText('音訊被系統中斷')
    await expect(start(page)).toBeVisible()
    const before = (await clicks(page)).length
    await toast(page).getByRole('button', { name: '開始' }).click()
    await page.waitForFunction((count) => window.clicks.length > count + 1, before)
    await expect(stop(page)).toBeVisible()
  })

  test('says so when the sound never comes', async ({ page }) => {
    await page.addInitScript(() => {
      AudioContext.prototype.resume = () => new Promise(() => {})
    })
    await page.goto('./')
    await start(page).click()
    await expect(toast(page)).toContainText('無法啟動音訊', { timeout: 10_000 })
    await expect(start(page)).toBeVisible()
  })
})

test.describe('the speed trainer', () => {
  test.use({
    stored: { 'metronome:settings:v1': { language: 'zh-Hant', bpm: 280, beatsPerBar: 1, trainer: { enabled: true, step: 5, everyBars: 1, target: 300 } } },
  })

  test('climbs to its target, and Stop goes back to where it started', async ({ page }) => {
    await page.goto('./')
    await expect(page.locator('#direction')).toContainText('accel.')
    await start(page).click()
    await expect(tempo(page)).toHaveValue('300')
    await stop(page).click()
    await expect(tempo(page)).toHaveValue('280')
  })
})

test('carries on from the settings of the last visit', async ({ page }) => {
  await page.goto('./')
  await setTempo(page, 66)
  await page.getByLabel('音色').selectOption('cowbell')
  await page.getByRole('button', { name: '第 2 拍：一般' }).click()
  await page.reload()
  await expect(tempo(page)).toHaveValue('66')
  await expect(page.getByLabel('音色')).toHaveValue('cowbell')
  await expect(page.getByRole('button', { name: '第 2 拍：靜音' })).toBeVisible()
})
