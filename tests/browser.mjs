import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 } })
  const viewer = await context.newPage(),
    page = await context.newPage()
  const errors = []
  for (const p of [viewer, page]) {
    p.setDefaultTimeout(30000)
    p.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    await p.goto(process.env.APP_URL || 'http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
  }
  const click = (text, p = page) => p.getByRole('button', { name: text, exact: true }).click()
  await click('Spectate', viewer)
  await click('Edit pilot Echo-01')
  await page.fill('input', 'Survey 3')
  await click('Save call sign')
  await click('Settings')
  await page.getByRole('switch', { name: /Altitude history/i }).click()
  await click('Close')
  await click('Begin flight')
  await page.locator('canvas').last().waitFor()
  await viewer.locator('dialog button').filter({ hasText: 'Survey 3' }).click()
  await viewer.locator('canvas').last().waitFor()
  await page.keyboard.press('Escape')
  await viewer.waitForSelector('text=Pilot paused')
  await click('Leave flight', viewer)
  await click('Resume')
  await page.keyboard.down('f')
  await page.waitForFunction(
    () => Number(document.querySelector('.cells i:last-child').style.opacity) < 0.5,
  )
  await page.keyboard.down('Shift')
  await page.locator('.passages').waitFor()
  assert.ok(parseInt(await page.locator('.points strong').innerText(), 10) > 0)
  await page.keyboard.up('f')
  await page.keyboard.press('ArrowLeft')
  await page.locator('.advisory').filter({ hasText: 'Banking left' }).waitFor()
  await page.keyboard.up('Shift')
  await page.locator('.advisory').filter({ hasText: 'Roof collapse' }).waitFor()
  await page.locator('.advisory').filter({ hasText: '90° down' }).waitFor()
  await page.locator('.readouts small').filter({ hasText: 'Level 2' }).waitFor()
  await click('Pause')
  await click('End flight')
  const stats = await page.locator('.stats').innerText()
  const result = await page.locator('.result strong').innerText()
  assert.match(result, /pts/i)
  console.log(stats)
  await click('Play recording')
  await page.locator('.feed button').click()
  await page.waitForSelector('text=End of recording')
  // Check the simulated flight behind the dialog independently of the saved metadata.
  assert.equal(await page.locator('.readouts small').nth(1).textContent(), 'Level 2')
  assert.equal((await page.locator('.points strong').textContent()) + ' pts', result)
  assert.equal(
    await page.locator('.integrity strong').textContent(),
    await page.locator('.stats strong').last().textContent(),
  )
  assert.equal(
    await page.locator('.readouts strong').nth(2).textContent(),
    await page.locator('.stats strong').first().textContent(),
  )
  assert.equal(await page.locator('.stats').innerText(), stats)
  assert.equal(await page.locator('.result strong').innerText(), result)
  await click('Main menu')
  await click('Flight logs')
  assert.equal(await page.locator('.row').count(), 1)
  assert.ok((await page.locator('.row b').innerText()).includes(result))
  await click('Close')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Begin flight')
  await page.locator('canvas').last().waitFor()
  await click('Fire pulse')
  await page.waitForFunction(
    () => Number(document.querySelector('.cells i:last-child').style.opacity) < 0.6,
  )
  await page.locator('.readouts button').last().hover()
  await page.mouse.down()
  await page.waitForTimeout(1900)
  console.log(await page.locator('.readouts').innerText())
  assert.equal(await page.locator('.readouts strong').first().innerText(), '0 KM/H')
  await page.mouse.up()
  assert.equal(errors.length, 0)
  console.log('Flight controls, monitoring and recording passed.')
} finally {
  await browser.close()
}
