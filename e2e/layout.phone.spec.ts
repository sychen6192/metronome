import { clicks, expect, signature, start, stop, tempo, test, toast } from './app'

const PIECES = {
  'metronome:pieces:v1': {
    current: null,
    pieces: [
      { id: 'a', name: '小步舞曲', bpm: 120, beatsPerBar: 3 },
      { id: 'b', name: 'Étude in E minor, op. 25 no. 5, slow practice, hands separate', bpm: 300, beatUnit: 'eighth', beatsPerBar: 6 },
    ],
  },
}

/** The widest there is: long names and labels, three digits, a flagged note, a full bar, the trainer's line. */
const WIDEST = { bpm: 300, beatUnit: 'eighth', beatsPerBar: 16, trainer: { enabled: true, step: 50, everyBars: 64, target: 299 } }

test.describe('the first screen', () => {
  for (const language of ['zh-Hant', 'en'] as const) {
    for (const [width, height] of [[320, 568], [360, 640], [390, 664], [430, 932], [844, 390], [768, 1024]] as const) {
      for (const [name, settings] of [['as it opens', {}], ['at its widest', WIDEST]] as const) {
        test.describe(() => {
          test.use({ stored: { ...PIECES, 'metronome:settings:v1': { language, ...settings } }, viewport: { width, height } })

          test(`holds the figure, the tempo and Start: ${width} × ${height}, ${language}, ${name}`, async ({ page }) => {
            await page.goto(language === 'en' ? './en/' : './')
            await page.evaluate(() => document.fonts.ready)
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'nothing runs off the side').toBeLessThanOrEqual(0)
            for (const selector of ['#pattern', '.signature', '.metronome-mark', '#bpm-slider', '#tap', '#play', '#trainer-toggle']) {
              await expect(page.locator(selector), selector).toBeInViewport({ ratio: 0.98 })
            }
            // Side by side, not on top of each other.
            const boxes = await Promise.all(['#slower', '.metronome-mark', '#faster'].map((selector) => page.locator(selector).boundingBox()))
            expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x + 0.5)
            expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(boxes[2]!.x + 0.5)
          })
        })
      }
    }
  }
})

test.describe('by touch', () => {
  test.use({ stored: PIECES })

  test('plays, and counts a beat with a tap on its numeral', async ({ page }) => {
    await page.goto('./')
    await start(page).tap()
    await page.waitForFunction(() => window.clicks.length > 1)
    await page.getByRole('button', { name: '第 2 拍：一般' }).tap()
    await expect(page.getByRole('button', { name: '第 2 拍：靜音' })).toBeVisible()
    await stop(page).tap()
    await expect(start(page)).toBeVisible()
    expect((await clicks(page)).length).toBeGreaterThan(1)
  })

  test('sets the tempo by tapping', async ({ page }) => {
    await page.goto('./')
    const tap = page.getByRole('button', { name: '打拍' })
    // Events carry their own time: 100 BPM, however long each takes to arrive.
    await tap.evaluate((button) => {
      for (let i = 0; i < 5; i++) {
        const event = new PointerEvent('pointerdown', { bubbles: true, button: 0 })
        Object.defineProperty(event, 'timeStamp', { value: 1000 + i * 600 })
        button.dispatchEvent(event)
      }
    })
    await expect(tempo(page)).toHaveValue('100')
  })

  test('goes back up to the tempo and Start once a piece is chosen', async ({ page }) => {
    await page.goto('./')
    const chosen = page.locator('#piece-list').getByRole('button', { name: '小步舞曲' })
    await chosen.scrollIntoViewIfNeeded()
    await expect(page.locator('.metronome-mark')).not.toBeInViewport()
    await chosen.tap()
    await expect(page.locator('.metronome-mark')).toBeInViewport({ ratio: 1 })
    await expect(start(page)).toBeInViewport({ ratio: 1 })
    expect(await signature(page)).toBe('3/4')
  })

  test('shares through the phone’s own sheet', async ({ page, baseURL }) => {
    await page.goto('./')
    await page.getByRole('button', { name: '編輯', exact: true }).tap()
    await page.getByRole('button', { name: '分享「小步舞曲」' }).tap()
    await expect.poll(() => page.evaluate(() => window.shared.length)).toBe(1)
    expect((await page.evaluate(() => window.shared))[0]).toContain(`${baseURL}#pieces=`)
    // The sheet says itself that it is done.
    await expect(toast(page).getByText('已複製分享連結')).toBeHidden()
  })
})
