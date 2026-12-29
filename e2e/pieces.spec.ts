import type { Page } from '@playwright/test'
import { clicks, expect, listen, meter, setTempo, signature, start, stop, tempo, test, toast } from './app'

const list = (page: Page) => page.locator('#piece-list')
const piece = (page: Page, name: string | RegExp) => list(page).getByRole('button', { name })
const names = (page: Page) => page.locator('.piece-name').allTextContents()
const update = (page: Page) => page.getByRole('button', { name: /更新成目前設定$/ })

async function save(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: /^(存下目前設定|新增)$/ }).click()
  await page.getByRole('textbox', { name: '曲名' }).fill(name)
  await page.getByRole('textbox', { name: '曲名' }).press('Enter')
}

const kept = (...pieces: object[]) => ({ 'metronome:pieces:v1': { current: null, pieces } })
const MINUET = { id: 'minuet', name: '小步舞曲', bpm: 120, beatsPerBar: 3 }
const GIGUE = { id: 'gigue', name: 'Gigue', bpm: 72, beatsPerBar: 4, beatUnit: 'dotted-quarter', subdivision: 'triplet' }
const SONG = { id: 'song', name: '望春風', bpm: 76 }

test('keeps what is set under a name, and brings it back', async ({ page }) => {
  await page.goto('./')
  await setTempo(page, 54)
  await meter(page).selectOption({ label: '2/2' })
  await save(page, '月光')
  await expect(piece(page, '月光')).toHaveAttribute('aria-current', 'true')
  await expect(piece(page, '月光')).toContainText('2/2，54 BPM')

  // Space starts straight after the name was typed, rather than pressing the new row.
  await page.keyboard.press('Space')
  await expect(stop(page)).toBeVisible()
  await page.keyboard.press('Space')

  await setTempo(page, 80)
  await meter(page).selectOption({ label: '4/4' })
  await expect(update(page)).toBeVisible()
  await piece(page, '月光').click()
  await expect(tempo(page)).toHaveValue('54')
  expect(await signature(page)).toBe('2/2')
  await expect(update(page)).toBeHidden()

  await page.reload()
  await expect(piece(page, '月光')).toHaveAttribute('aria-current', 'true')
  await expect(tempo(page)).toHaveValue('54')
})

test('updates the piece being practised', async ({ page }) => {
  await page.goto('./')
  await save(page, '練習曲')
  await setTempo(page, 126)
  await update(page).click()
  await expect(piece(page, '練習曲')).toContainText('4/4，126 BPM')
  await expect(update(page)).toBeHidden()
  await page.reload()
  await expect(piece(page, '練習曲')).toContainText('4/4，126 BPM')
})

test('needs a name, not just spaces', async ({ page }) => {
  await page.goto('./')
  await save(page, '   ')
  await expect(page.getByRole('textbox', { name: '曲名' })).toBeFocused()
  await expect(list(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '存下目前設定' })).toBeFocused()
})

test.describe('with pieces', () => {
  test.use({ stored: kept(MINUET, GIGUE, SONG) })

  test('goes on with another piece from its first beat, while playing', async ({ page }) => {
    await page.goto('./')
    await piece(page, '小步舞曲').click()
    await start(page).click()
    await page.waitForFunction(() => window.clicks.length > 1)
    const before = (await clicks(page)).length
    await piece(page, 'Gigue').click()
    await expect(stop(page)).toBeVisible()
    await listen(page, 1.2)
    const [first, second, third] = (await clicks(page)).slice(before)
    // Eighths of a dotted quarter at 72.
    expect(second!.when - first!.when).toBeCloseTo(60 / 72 / 3, 6)
    expect(third!.when - second!.when).toBeCloseTo(60 / 72 / 3, 6)
    expect(await signature(page)).toBe('12/8')
  })

  test('renames, moves and deletes, and takes a deletion back', async ({ page }) => {
    await page.goto('./')
    await piece(page, 'Gigue').click()
    await page.getByRole('button', { name: '編輯', exact: true }).click()

    const name = page.getByRole('textbox', { name: '曲名' }).nth(2)
    await name.fill('望春風（慢練）')
    // Straight from the field to a button of the same list: both count.
    await page.getByRole('button', { name: '上移「望春風' }).click()
    await expect(page.locator('#pieces-status')).toHaveText('「望春風（慢練）」移到第 2 首')
    await page.getByRole('button', { name: '刪除「Gigue」' }).click()
    await expect(toast(page)).toContainText('已刪除「Gigue」')
    await page.getByRole('button', { name: '完成' }).click()
    expect(await names(page)).toEqual(['小步舞曲', '望春風（慢練）'])

    await toast(page).getByRole('button', { name: '復原' }).click()
    expect(await names(page)).toEqual(['小步舞曲', '望春風（慢練）', 'Gigue'])
    await expect(piece(page, 'Gigue')).toHaveAttribute('aria-current', 'true')
    await page.reload()
    expect(await names(page)).toEqual(['小步舞曲', '望春風（慢練）', 'Gigue'])
  })

  test('takes back every deletion, the last one first', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: '編輯', exact: true }).click()
    await page.getByRole('button', { name: '刪除「小步舞曲」' }).click()
    await page.getByRole('button', { name: '刪除「望春風」' }).click()
    await page.getByRole('button', { name: '完成' }).click()
    await toast(page).getByRole('button', { name: '復原' }).click()
    expect(await names(page)).toEqual(['Gigue', '望春風'])
    await expect(toast(page)).toContainText('已刪除「小步舞曲」')
    await toast(page).getByRole('button', { name: '復原' }).click()
    expect(await names(page)).toEqual(['小步舞曲', 'Gigue', '望春風'])
  })

  test('is edited with the keyboard: Space presses the same button again', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: '編輯', exact: true }).click()
    const up = page.getByRole('button', { name: '上移「望春風」' })
    // Safari's Tab passes over buttons; there it is Alt and Tab.
    for (const key of ['Tab', 'Alt+Tab']) {
      if (await up.evaluate((button) => button === document.activeElement)) break
      await page.getByRole('textbox', { name: '曲名' }).nth(2).press(key)
    }
    await expect(up).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.locator('#pieces-status')).toHaveText('「望春風」移到第 2 首')
    await page.keyboard.press('Space')
    await expect(page.locator('#pieces-status')).toHaveText('「望春風」移到第 1 首')
    await expect(start(page)).toBeVisible()
  })

  test('shares one piece as a link that somebody else can add', async ({ page, browser, baseURL }) => {
    await page.goto('./')
    await page.getByRole('button', { name: '編輯', exact: true }).click()
    await page.getByRole('button', { name: '分享「Gigue」' }).click()
    await expect(toast(page)).toContainText('已複製分享連結')
    const [link] = await page.evaluate(() => window.shared)
    expect(link).toContain(`${baseURL}#pieces=`)

    const context = await browser.newContext({ locale: 'zh-TW' })
    const theirs = await context.newPage()
    await theirs.goto(link!)
    await expect(toast(theirs)).toContainText('收到曲目「Gigue」')
    await expect(tempo(theirs)).toHaveValue('120')
    // Still offered when the page opens again before it was added (a new version, say).
    await theirs.reload()
    await expect(toast(theirs)).toContainText('收到曲目「Gigue」')
    await toast(theirs).getByRole('button', { name: '加入' }).click()
    await expect(tempo(theirs)).toHaveValue('72')
    expect(await signature(theirs)).toBe('12/8')
    await expect(piece(theirs, 'Gigue')).toHaveAttribute('aria-current', 'true')
    expect(new URL(theirs.url()).hash).toBe('')

    // The same link again adds nothing twice.
    await theirs.goto(link!)
    await toast(theirs).getByRole('button', { name: '加入' }).click()
    expect(await names(theirs)).toEqual(['Gigue'])
    await context.close()
  })

  test('takes a whole list from a pasted link', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: '編輯', exact: true }).click()
    await page.getByRole('button', { name: '分享全部' }).click()
    const [link] = await page.evaluate(() => window.shared)
    await page.getByRole('button', { name: '刪除「Gigue」' }).click()
    await page.getByRole('button', { name: '刪除「望春風」' }).click()
    await page.getByRole('button', { name: '完成' }).click()

    await page.getByRole('button', { name: '新增', exact: true }).click()
    // In one go but with no paste event, as some phone keyboards put the clipboard in.
    await page.getByRole('textbox', { name: '曲名' }).fill(`看這個：${link}`)
    await expect(toast(page)).toContainText('已加入 2 首曲目')
    expect(await names(page)).toEqual(['小步舞曲', 'Gigue', '望春風'])
  })

  test('follows the list as another window changes it', async ({ page, context }) => {
    await page.goto('./')
    const other = await context.newPage()
    await other.goto('./')
    await save(other, '第四首')
    await expect(piece(page, '第四首')).toBeVisible()
    await save(page, '第五首')
    await expect(piece(other, '第五首')).toBeVisible()
    expect(await names(other)).toEqual(['小步舞曲', 'Gigue', '望春風', '第四首', '第五首'])
  })
})

test.describe('with room for one more', () => {
  test.use({ stored: kept(...Array.from({ length: 199 }, (_, i) => ({ id: `p${i}`, name: `Étude ${i + 1}` }))) })

  test('says how many of the shared pieces found a place', async ({ page }) => {
    const rows = ['A', 'B', 'C'].map((name) => [name, 90, 4, 'q', '1', 'annn'])
    await page.goto(`./#pieces=${Buffer.from(JSON.stringify([1, ...rows])).toString('base64url')}`)
    await toast(page).getByRole('button', { name: '加入' }).click()
    await expect(toast(page)).toContainText('已加入 1／3 首，最多存 200 首曲目')
    await expect(piece(page, /^A/)).toBeInViewport()
    await page.goto(`./#pieces=${Buffer.from(JSON.stringify([1, ...rows.slice(1)])).toString('base64url')}`)
    await toast(page).getByRole('button', { name: '加入' }).click()
    await expect(toast(page)).toContainText('最多存 200 首曲目')
    await expect(toast(page)).not.toContainText('已')
  })
})

test('says so when a shared link is damaged', async ({ page }) => {
  await page.goto('./#pieces=WzEsWyJN')
  await expect(toast(page)).toContainText('分享連結不完整')
  expect(new URL(page.url()).hash).toBe('')
  await expect(list(page)).toBeHidden()
})

test('shows a name as text, whatever is in it', async ({ page }) => {
  await page.goto('./')
  const name = '<img src=x onerror=alert(1)> "&amp;'
  await save(page, name)
  expect(await names(page)).toEqual([name])
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '曲名' })).toHaveValue(name)
  await page.getByRole('button', { name: /^刪除/ }).click()
  await expect(toast(page)).toContainText(name)
  await expect(page.locator('.pieces img, #toast img')).toHaveCount(0)
})

test('says so when the browser will not keep the list', async ({ page }) => {
  await page.addInitScript(() => {
    const { setItem } = Storage.prototype
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('metronome:pieces')) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
  })
  await page.goto('./')
  await save(page, '第一首')
  await expect(toast(page)).toContainText('瀏覽器不允許儲存')
  await save(page, '第二首')
  expect(await names(page)).toEqual(['第一首', '第二首'])
})
