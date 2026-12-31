import { browser, p } from './start.mjs'
try {
  const click = async (text) => p.getByRole('button', { name: text, exact: true }).first().click()
  await p.screenshot({ path: 'qa/studio2.png' })
  await click('Import')
  await p
    .locator('textarea')
    .fill(
      'TRIP | Test\nSTART | Nan, Thailand\nbus | Pua, Thailand | 2026-01\ncar | Chiang Rai, Thailand | 2026-02',
    )
  await click('Import 3 stops')
  await click('Edit map')
  await p.waitForTimeout(500)
  await p.screenshot({ path: 'qa/map.png' })
  await click('Waypoints')
  await p.locator('canvas').click({ position: { x: 302, y: 201 } })
  await click('Preview')
  await click('Custom')
  await p.getByLabel('Seconds').fill('3')
  await p.getByLabel('Seconds').press('Enter')
  console.log(await p.locator('footer').innerText())
  await p.locator('.action .primary').click()
  const download = p.waitForEvent('download', { timeout: 80000 })
  await click('Export MP4')
  await p.waitForTimeout(1800)
  console.log(await p.locator('dialog').innerText())
  await (await download).saveAs('qa/check.mp4')
  console.log('download ok')
  await click('Close')
  await p.reload()
  await p.waitForSelector('canvas')
  console.log(await p.locator('.project').innerText(), await p.locator('footer').innerText())
} finally {
  await p.screenshot({ path: 'qa/result.png' })
  await browser.close()
}
