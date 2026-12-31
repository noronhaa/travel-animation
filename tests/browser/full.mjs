import { browser, p } from './start.mjs'
try {
  await p.locator('.action .primary').click()
  const pending = p.waitForEvent('download', { timeout: 540000 })
  await p.getByText('Export MP4', { exact: true }).click()
  const log = setInterval(
    async () =>
      console.log(
        await p
          .locator('dialog')
          .innerText()
          .catch(() => ''),
      ),
    20000,
  )
  await (await pending).saveAs('qa/Asia-browser.mp4')
  clearInterval(log)
  console.log('Full download ok')
} finally {
  await browser.close()
}
