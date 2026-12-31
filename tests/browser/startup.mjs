import { browser, p } from './start.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
try {
  const stops = JSON.parse(readFileSync('data/asia.json', 'utf8'))
  await p.getByRole('button', { name: 'Import', exact: true }).click()
  await p.locator('input[type=file]').setInputFiles({
    name: 'full.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ name: 'Asia 2025–2026', stops })),
  })
  await p.locator('.placeMain').nth(83).waitFor({ state: 'attached' })
  await p.getByText('Saved locally').waitFor()
  for (let i = 0; i < 2; i++) {
    await p.reload()
    await p.waitForSelector('canvas')
    assert.equal(await p.locator('.placeMain').count(), 15)
    await p.locator('.project').click()
    assert.equal(await p.locator('.projects small').count(), 2)
    if (i === 0) await p.getByRole('button', { name: 'Close', exact: true }).click()
  }
  await p.locator('.projects button').filter({ hasText: '84 stops' }).click()
  assert.equal(await p.locator('.placeMain').count(), 84)
  console.log('Two launches opened 15 stops, no duplicates, full 84 stops restored')
} finally {
  await browser.close()
}
