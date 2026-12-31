export const modes = {
  flight: 'Flight',
  bus: 'Bus',
  car: 'Car',
  ferry: 'Ferry',
  train: 'Train',
  bike: 'Motorbike',
  bicycle: 'Bicycle',
  walk: 'Walking',
  helicopter: 'Helicopter',
}
export type Mode = keyof typeof modes
export type Geo = { lat: number; lon: number }
export type Place = Geo & { name: string; code: string; country: string }
export type Stop = Place & {
  via: Mode
  date: string
  points?: Geo[]
  style?: 'auto' | 'direct' | 'arc' | 'winding'
  color?: string
}
export const ratios = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 0.8 }
export const presets = ['Original', 'Cinematic', 'Social', 'Fast'] as const
export const defaults = {
  theme: 'Satellite',
  ratio: '9:16' as keyof typeof ratios,
  pace: 'Social' as (typeof presets)[number],
  seconds: 0,
  zoom: 1,
  follow: 0.8,
  vehicle: 1,
  line: 1,
  palette: 'Spectrum',
  color: '#63b8ff',
  labels: true,
  stats: true,
  highlight: true,
  flags: true,
  month: true,
  distance: false,
  vehicles: true,
  intro: '',
  outro: '',
  start: 'Globe',
  end: 'Globe',
}
export type Settings = typeof defaults
export type Trip = { id: string; name: string; stops: Stop[]; settings: Settings }
export const palette = [
  '#65c3ff',
  '#ffae54',
  '#58edc3',
  '#bc93ff',
  '#ff849a',
  '#85eaff',
  '#ff9572',
  '#ffdd72',
]
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(n, b))
export const smooth = (n: number) => {
  let x = clamp(n)
  return x * x * (3 - 2 * x)
}
export const lerp = (a: number, b: number, f: number) => a + (b - a) * f
export const rad = Math.PI / 180
export type Vec = [number, number, number]
export function vec({ lat, lon }: Geo): Vec {
  const y = lat * rad,
    x = lon * rad
  return [Math.cos(y) * Math.sin(x), Math.sin(y), Math.cos(y) * Math.cos(x)]
}
export function geo([x, y, z]: Vec): Geo {
  return { lat: Math.atan2(y, Math.hypot(x, z)) / rad, lon: Math.atan2(x, z) / rad }
}
export const unit = (p: Vec): Vec => {
  const h = Math.hypot(...p) || 1
  return [p[0] / h, p[1] / h, p[2] / h]
}
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const mix = (a: Vec, b: Vec, f: number): Vec =>
  unit([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)])
export function angle(a: Vec, b: Vec) {
  return Math.acos(clamp(dot(a, b), -1, 1))
}
export function along(a: Vec, b: Vec, f: number): Vec {
  const w = angle(a, b)
  if (w < 0.001) return mix(a, b, f)
  if (w > Math.PI - 0.00001) {
    const mid = unit([-a[2], 0, a[0]])
    return f < 0.5 ? along(a, mid, f * 2) : along(mid, b, f * 2 - 1)
  }
  const x = Math.sin((1 - f) * w),
    y = Math.sin(f * w)
  return unit([x * a[0] + y * b[0], x * a[1] + y * b[1], x * a[2] + y * b[2]])
}
export function center(points: Vec[]): Vec {
  const sum = points.reduce<Vec>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0])
  return Math.hypot(...sum) < 0.01 ? points[0] || [0, 0, 1] : unit(sum)
}
export const at = (path: Vec[], f: number) => {
  const t = clamp(f) * (path.length - 1),
    i = Math.min(path.length - 2, Math.floor(t))
  return mix(path[i], path[i + 1], t - i)
}
function resample(points: Vec[]) {
  const lens = [0]
  for (let i = 1; i < points.length; i++) lens.push(lens[i - 1] + angle(points[i - 1], points[i]))
  let j = 1
  return Array.from({ length: 161 }, (_, i) => {
    const s = (lens.at(-1)! * i) / 160
    while (j < points.length - 1 && lens[j] < s) j++
    return mix(points[j - 1], points[j], (s - lens[j - 1]) / (lens[j] - lens[j - 1] || 1))
  })
}
export function route(a: Stop, b: Stop): Vec[] {
  const x = vec(a),
    y = vec(b)
  if (b.points?.length) {
    let p = [x, ...b.points.map(vec), y]
    for (let k = 0; k < 3; k++) {
      const next = [x]
      for (let i = 1; i < p.length; i++) next.push(mix(p[i - 1], p[i], 0.25), mix(p[i - 1], p[i], 0.75))
      p = [...next, y]
    }
    return resample(p)
  }
  const style = b.style || 'auto',
    m = b.via
  const winding =
    style === 'winding' || (style === 'auto' && ['bus', 'car', 'bike', 'walk', 'bicycle'].includes(m))
  const strength =
    style === 'direct'
      ? 0
      : style === 'arc'
        ? 0.115
        : m === 'flight'
          ? 0.105
          : m === 'train'
            ? 0.025
            : 0.065
  const side = unit([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]])
  const phase = (a.lat + b.lat) * 0.94
  return resample(
    Array.from({ length: 161 }, (_, i) => {
      const f = i / 160,
        p = along(x, y, f)
      const bend = winding
        ? 0.06 * Math.sin(f * 11 + phase) + 0.027 * Math.sin(f * 24) + 0.014 * Math.cos(f * 35)
        : strength
      const offset = Math.min(angle(x, y), 0.75) * Math.sin(f * Math.PI) * bend
      return unit([p[0] + side[0] * offset, p[1] + side[1] * offset, p[2] + side[2] * offset])
    }),
  )
}
export function compile(trip: Trip) {
  const { stops, settings: s } = trip,
    pace = presets.indexOf(s.pace)
  const seen = new Set<string>(),
    visits: { stop: Stop; start: number; release: number }[] = []
  const speed = [1, 0.76, 0.63, 0.49][pace]
  let time = 2.08 * speed,
    total = 0
  function visit(stop: Stop, start: number, release: number) {
    if (!stop.code || seen.has(stop.code)) return
    seen.add(stop.code)
    visits.push({ stop, start, release })
  }
  if (stops[0]) visit(stops[0], 0.18 * speed, 1.1 * speed)
  const legs = stops.slice(1).map((stop, i) => {
    const from = stops[i],
      km = Math.round(angle(vec(from), vec(stop)) * 6371),
      cross = stop.code !== from.code
    const path = route(from, stop)
    const start = time
    let duration = 0.69 + 0.055 * Math.log(Math.max(km, 20) / 20) + (cross ? 0.25 : 0)
    if (pace >= 2)
      duration =
        (0.33 +
          0.105 * Math.log1p(km / 40) +
          (cross ? 0.25 : 0) +
          (['bus', 'car', 'bike', 'train'].includes(stop.via) ? 0.055 : 0)) *
        (pace === 3 ? 0.71 : 1)
    if (pace === 1) duration *= 0.82
    if (!i) duration = [2.05, 1.75, 1.75, 1.35][pace]
    const end = start + duration
    time = end + [0.29, 0.135, 0.105, 0.067][pace] + (cross ? 0.065 : 0)
    const repeat = !!stop.code && seen.has(stop.code)
    visit(stop, start + 0.2 * duration, end + 0.035)
    total += km
    return {
      from,
      stop,
      path,
      i,
      km,
      start,
      end,
      cross,
      repeat,
      until: time,
      radius: clamp(4250 / (km + 25), 0.51, [112, 92, 72, 55][pace]),
      color: stop.color || (s.palette === 'Spectrum' ? palette[i % palette.length] : s.color),
    }
  })
  const outro = time,
    base = time + 4.25 * speed
  const duration = s.seconds || Math.round(base * 10) / 10,
    scale = duration / base
  for (const l of legs) {
    l.start *= scale
    l.end *= scale
    l.until *= scale
  }
  for (const v of visits) {
    v.start *= scale
    v.release *= scale
  }
  const overview = center(stops.map(vec))
  const active = (t: number) => {
    let lo = 0,
      hi = legs.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (legs[mid].start <= t) lo = mid + 1
      else hi = mid
    }
    return legs[Math.max(0, lo - 1)]
  }
  const groups = new Map<number, { p: Vec; r: number }>()
  if (pace >= 2) {
    for (let i = 0; i < legs.length; i++) {
      let j = i
      while (j < legs.length && legs[j].km < 340 && !legs[j].cross && j - i < 6) j++
      if (j - i < 2) continue
      const pts = stops.slice(i, j + 1).map(vec),
        p = center(pts)
      const r = 0.36 / Math.max(0.0008, ...pts.map((q) => angle(p, q)))
      for (let a = i; a < j; a++) groups.set(a, { p, r })
      i = j - 1
    }
  }
  function camera(t: number) {
    const leg = active(t)
    if (!leg) return { p: overview, r: 0.43 }
    const u = smooth((t - leg.start) / (leg.end - leg.start))
    let p = at(leg.path, u),
      r = leg.radius
    const g = groups.get(leg.i)
    if (g) {
      const k = pace === 3 ? 0.87 : 0.57
      p = mix(p, g.p, k)
      r = lerp(r, g.r, k)
    }
    p = mix(at(leg.path, 0.5), p, s.follow)
    return { p, r }
  }
  function sample(t: number) {
    const l = active(t),
      u = l ? clamp((t - l.start) / (l.end - l.start)) : 0,
      f = smooth(u)
    const sec = speed * scale
    const ending = smooth((t - outro * scale) / (2.65 * sec)),
      intro = smooth((t / sec - 0.32) / 1.4)
    let x = 0,
      y = 0,
      z = 0,
      r = 0,
      w = 0
    for (let i = -8; i <= 8; i++) {
      const c = camera(t + i * 0.059 * sec),
        a = Math.exp((-i * i) / 9)
      x += c.p[0] * a
      y += c.p[1] * a
      z += c.p[2] * a
      r += Math.log(c.r) * a
      w += a
    }
    let p = unit([x, y, z]),
      radius = Math.exp(r / w) * s.zoom
    if (s.start === 'Globe') {
      radius = Math.exp(lerp(Math.log(0.43), Math.log(radius), intro))
      p = mix(stops.length ? vec(stops[0]) : overview, p, intro)
    }
    if (s.end === 'Globe') {
      radius = Math.exp(lerp(Math.log(radius), Math.log(0.43), ending))
      p = mix(p, overview, ending)
    }
    // Keep the active vehicle in frame across changes in scale.
    const pos = l ? at(l.path, f) : overview
    if (!ending && l) {
      const a = angle(p, pos)
      if (a * radius > 0.34) p = along(pos, p, 0.34 / (a * radius))
    }
    return { l, u, f, p, radius, pos, ending, intro, sec }
  }
  return {
    trip,
    legs,
    visits,
    duration,
    total,
    overview,
    sample,
    active,
    outro: outro * scale,
    places: new Set(stops.map((x) => x.code + x.name)).size,
  }
}
export type Film = ReturnType<typeof compile>
export const clock = (t: number) =>
  Math.floor(t / 60) +
  ':' +
  String(Math.floor(t % 60)).padStart(2, '0') +
  '.' +
  Math.floor((t * 10) % 10)
