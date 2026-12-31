import type { Film } from './engine'
import { ratios } from './engine'
import { draw, preload } from './draw'
import type { Atlas } from './atlas'
export function dimensions(ratio: keyof typeof ratios, size: number) {
  const r = ratios[ratio]
  return [size * Math.max(1, r), size * Math.max(1, 1 / r)].map((x) => Math.round(x / 2) * 2)
}
// Phones save a blob download to Files. The share sheet also offers Photos and social apps.
export const canShare = (file: File | null) =>
  !!file && matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] })
export const shareVideo = (file: File) => navigator.share({ files: [file] })

export async function encode(
  atlas: Atlas,
  film: Film,
  size: number,
  fps: number,
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } =
    await import('mediabunny')
  const canvas = document.createElement('canvas')
  const [width, height] = dimensions(film.trip.settings.ratio, size)
  canvas.width = width
  canvas.height = height
  const bitrate = Math.round(width * height * fps * 0.155)
  if (!(await canEncodeVideo('avc', { width, height, bitrate })))
    throw new Error(
      'This browser cannot create the video. Update it, or open this page in Chrome on a computer.',
    )
  await preload(film)
  const output = new Output({
    target: new BufferTarget(),
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
  })
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 })
  output.addVideoTrack(video, { frameRate: fps })
  await output.start()
  // A phone that locks its screen suspends the tab and stalls the render.
  let lock: WakeLockSentinel | undefined
  const keepAwake = async () => {
    if (document.visibilityState === 'visible')
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
  }
  document.addEventListener('visibilitychange', keepAwake)
  try {
    await keepAwake()
    const frames = Math.ceil(film.duration * fps)
    for (let n = 0; n < frames; n++) {
      signal.throwIfAborted()
      await draw(atlas, canvas, film, n / fps, undefined, true)
      await video.add(n / fps, 1 / fps)
      if (n % 6 === 0) {
        onProgress(n / frames)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    signal.throwIfAborted()
    await output.finalize()
    return new Blob([output.target.buffer!], { type: 'video/mp4' })
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  } finally {
    document.removeEventListener('visibilitychange', keepAwake)
    void lock?.release().catch(() => {})
  }
}
