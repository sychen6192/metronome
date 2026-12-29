import { expect, meter, signature, test } from './app'

test('offers the common time signatures by name, each with its own accents', async ({ page }) => {
  await page.goto('./')
  expect(await signature(page)).toBe('4/4')

  await meter(page).selectOption({ label: '7/8' })
  expect(await signature(page)).toBe('7/8')
  const accents = page.getByRole('button', { name: /重音$/ })
  await expect(accents).toHaveText(['1', '3', '5'])

  // 6/8 is there twice: in six (eighths) and in two (dotted quarters).
  await expect(meter(page).locator('option', { hasText: '6/8' })).toHaveCount(2)
  await meter(page).selectOption('dotted-quarter 2')
  expect(await signature(page)).toBe('6/8')
  await expect(accents).toHaveText(['1'])
  await expect(page.locator('.beat')).toHaveCount(2)
})

test('divides the beat into the notes it is made of', async ({ page }) => {
  await page.goto('./')
  const names = () => page.getByRole('radiogroup', { name: '細分拍' }).getByRole('radio').evaluateAll((radios) => radios.map((radio) => radio.ariaLabel ?? radio.getAttribute('aria-label')))
  expect(await names()).toEqual(['四分音符', '八分音符', '三連音', '十六分音符', '搖擺（Shuffle）'])
  await page.getByRole('radio', { name: '八分音符' }).check({ force: true })

  await meter(page).selectOption('dotted-quarter 3')
  expect(await names()).toEqual(['附點四分音符', '長短（四分＋八分）', '八分音符', '十六分音符'])
  // Eighths stay eighths, now three to the beat.
  await expect(page.getByRole('radio', { name: '八分音符' })).toBeChecked()
})

test('reaches every other bar length with − and +, and names it', async ({ page }) => {
  await page.goto('./')
  await meter(page).selectOption({ label: '12/8' })
  await meter(page).selectOption('eighth 12')
  await page.getByRole('button', { name: '減少拍數' }).click()
  expect(await signature(page)).toBe('11/8')
  await expect(meter(page).locator('option:checked')).toHaveText('11/8')
  await expect(page.locator('#meter-status')).toHaveText('11/8')
  await page.getByRole('button', { name: '增加拍數' }).click()
  await expect(meter(page).locator('option', { hasText: '11/8' })).toHaveCount(0)
})
