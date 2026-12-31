import type { Film } from './engine'
import { ratios } from './engine'
import { draw, preload } from './draw'
import type { Atlas } from './atlas'
export function dimensions(ratio: keyof typeof ratios, size: number) {
  const r = ratios[ratio]
  return [size * Math.max(1, r), size * Math.max(1, 1 / r)].map((x) => Math.round(x / 2) * 2)
}
// iPad Safari may identify as a desktop Mac. Only use this for the
// save instructions and download behaviour, never to assume file support.
export const appleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export function canShare(file: File | null) {
  if (!file || typeof navigator.share !== 'function') return false
  if (!appleMobile && !matchMedia('(pointer: coarse)').matches) return false
  try {
    return navigator.canShare?.({ files: [file] }) ?? appleMobile
  } catch {
    return false
  }
}
export const shareVideo = (file: File) => navigator.share({ files: [file] })

// Test the same profile, level, frame rate and bitrate that the encoder will use.
async function supportedCodec(width: number, height: number, bitrate: number, fps: number) {
  // Level 3.1 supports 3600 macroblocks per frame. A 1080 square also needs level 4.
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const level = fps > 30 ? '2a' : blocks > 3600 ? '28' : '1f'
  for (const profile of ['6400', '4d00', '42e0']) {
    const codec = 'avc1.' + profile + level
    try {
      const config = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'quality',
        bitrateMode: 'variable',
      })
      if (config.supported) return codec
    } catch {
      /* A browser may throw for unsupported profiles. */
    }
  }
}

export async function encode(
  atlas: Atlas,
  film: Film,
  size: number,
  fps: number,
  signal: AbortSignal,
  onProgress: (n: number) => void,
  onAttempt: (size: number, fps: number, retry: boolean) => void,
) {
  if (typeof VideoEncoder === 'undefined')
    throw Error('Video export needs a browser with H.264 encoding. Try an updated browser over HTTPS.')
  const options = [
    [size, fps],
    [1080, 30],
    [720, 30],
  ].filter(([s, f], i) => !i || (s <= size && f <= fps && (s !== size || f !== fps)))
  let failed = false
  await preload(film)
  for (const [s, f] of options) {
    signal.throwIfAborted()
    const [w, h] = dimensions(film.trip.settings.ratio, s)
    const bitrate = s === 1080 ? (f === 60 ? 20_000_000 : 12_000_000) : f === 60 ? 12_000_000 : 8_000_000
    const codec = await supportedCodec(w, h, bitrate, f)
    if (!codec) continue
    signal.throwIfAborted()
    onProgress(0)
    onAttempt(s, f, failed)
    try {
      return await renderAttempt(atlas, film, s, f, signal, onProgress, bitrate, codec)
    } catch (error) {
      signal.throwIfAborted()
      if (atlas.renderer.getContext().isContextLost())
        throw Error('The graphics context was lost. Reload the page and try a shorter trip.')
      console.warn('Export failed at ' + s + 'p ' + f + ' fps', error)
      failed = true
    }
  }
  signal.throwIfAborted()
  throw Error(
    failed
      ? 'Export failed at all available qualities. Try a shorter video or another device.'
      : 'This browser cannot encode this video. Try an updated browser or another device.',
  )
}

async function renderAttempt(
  atlas: Atlas,
  film: Film,
  size: number,
  fps: number,
  signal: AbortSignal,
  onProgress: (n: number) => void,
  bitrate: number,
  fullCodecString: string,
) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output } = await import('mediabunny')
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  const [width, height] = dimensions(film.trip.settings.ratio, size)
  canvas.width = width
  canvas.height = height
  const output = new Output({
    target: new BufferTarget(),
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
  })
  const video = new CanvasSource(canvas, {
    codec: 'avc',
    fullCodecString,
    bitrate,
    bitrateMode: 'variable',
    latencyMode: 'quality',
    keyFrameInterval: 2,
  })
  output.addVideoTrack(video, { frameRate: fps })
  // A phone that locks its screen suspends the tab and stalls the render.
  let lock: WakeLockSentinel | undefined
  const keepAwake = async () => {
    if (document.visibilityState === 'visible')
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
  }
  document.addEventListener('visibilitychange', keepAwake)
  try {
    await output.start()
    await keepAwake()
    const frames = Math.ceil(film.duration * fps)
    for (let n = 0; n < frames; n++) {
      signal.throwIfAborted()
      await draw(atlas, canvas, film, n / fps, undefined, true)
      signal.throwIfAborted()
      if (atlas.renderer.getContext().isContextLost()) throw Error('Graphics context lost')
      await video.add(n / fps, 1 / fps)
      if (n % 6 === 0) {
        onProgress(n / frames)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    signal.throwIfAborted()
    await output.finalize()
    signal.throwIfAborted()
    return new Blob([output.target.buffer!], { type: 'video/mp4' })
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  } finally {
    canvas.width = canvas.height = 1
    document.removeEventListener('visibilitychange', keepAwake)
    void lock?.release().catch(() => {})
  }
}
