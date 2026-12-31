import {
  clamp,
  defaults,
  modes,
  presets,
  ratios,
  type Geo,
  type Settings,
  type Stop,
  type Trip,
} from './engine.ts'
const validPoint = (v: Geo) =>
  v &&
  Number.isFinite(v.lat) &&
  Number.isFinite(v.lon) &&
  Math.abs(v.lat) <= 90 &&
  Math.abs(v.lon) <= 180
const validColor = (v: string) => /^#[0-9a-f]{6}$/i.test(v)
export function importProject(data: Trip) {
  if (!data || !Array.isArray(data.stops) || typeof data.name !== 'string')
    throw Error('Invalid project')
  const stops = data.stops.map((s: Stop) => {
    if (
      !validPoint(s) ||
      typeof s.name !== 'string' ||
      !s.name.trim() ||
      typeof s.date !== 'string' ||
      typeof s.code !== 'string' ||
      !/^([A-Z]{2})?$/.test(s.code) ||
      typeof s.country !== 'string' ||
      !Object.hasOwn(modes, s.via)
    )
      throw Error('Invalid destination')
    if (s.points && (!Array.isArray(s.points) || !s.points.every(validPoint)))
      throw Error('Invalid waypoint')
    if (s.color && !validColor(s.color)) throw Error('Invalid line colour')
    return s
  })
  const settings: Settings = { ...defaults }
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const val = data.settings?.[k]
    if (typeof val === typeof defaults[k] && (typeof val !== 'number' || Number.isFinite(val)))
      Object.assign(settings, { [k]: val })
  }
  if (
    !Object.hasOwn(ratios, settings.ratio) ||
    !presets.includes(settings.pace) ||
    !validColor(settings.color)
  )
    throw Error('Invalid video settings')
  settings.zoom = clamp(settings.zoom, 0.5, 1.8)
  settings.follow = clamp(settings.follow)
  settings.line = clamp(settings.line, 0.3, 2.2)
  settings.vehicle = clamp(settings.vehicle, 0.4, 1.9)
  settings.seconds = settings.seconds ? clamp(settings.seconds, 1, 3600) : 0
  return { name: data.name, settings, stops }
}
