import { browser, p } from './start.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
try {
  await click('Custom')
  await p.getByLabel('Seconds').fill('1')
  await p.getByLabel('Seconds').press('Enter')
  await p.evaluate(() => {
    const supports = VideoEncoder.isConfigSupported.bind(VideoEncoder)
    const encode = VideoEncoder.prototype.encode
    VideoEncoder.isConfigSupported = async (cfg) => {
      if (window.scenario === 'unsupported' && cfg.framerate === 60) return { supported: false }
      return supports(cfg)
    }
    VideoEncoder.prototype.encode = function (frame, opts) {
      if (window.scenario === 'runtime' && frame.displayWidth === 1080 && frame.timestamp > 100000) {
        window.failures.push(frame.timestamp)
        throw new DOMException('Simulated device failure', 'EncodingError')
      }
      return encode.call(this, frame, opts)
    }
    window.failures = []
  })
  for (const [scenario, width, fps] of [
    ['unsupported', 1080, 30],
    ['runtime', 720, 30],
    ['reset', 1080, 60],
  ]) {
    await p.evaluate((s) => {
      window.scenario = s
    }, scenario)
    await p.locator('.action .primary').click()
    const download = p.waitForEvent('download', { timeout: 90000 })
    await click('Export MP4')
    const path = 'qa/' + scenario + '.mp4'
    await (await download).saveAs(path)
    const [stream] = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', path]),
    ).streams
    assert.equal(stream.width, width)
    assert.equal(stream.r_frame_rate, fps + '/1')
    assert.equal(stream.nb_frames, String(fps))
    assert.match(await p.locator('dialog').innerText(), new RegExp(width + 'p · ' + fps + ' fps'))
    await click('Close')
    console.log(scenario, width, fps, 'OK')
  }
  assert.equal(await p.evaluate(() => window.failures.length), 2)
  await p.locator('.action .primary').click()
  await click('Export MP4')
  await click('Cancel export')
  await p.getByRole('button', { name: 'Export MP4' }).waitFor()
  assert.equal(await p.locator('dialog video').count(), 0)
  console.log('Cancellation OK')
} finally {
  await browser.close()
}
