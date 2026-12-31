import { Atlas, flagURL, image } from './atlas'
import {
  at,
  clamp,
  dot,
  geo,
  lerp,
  smooth,
  unit,
  vec,
  type Film,
  type Geo,
  type Mode,
  type Vec,
} from './engine'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Bike, Footprints, Helicopter, Plane } from 'lucide-react'
export type View = { p: Vec; r: number; selected: number; drawing: boolean }
const icons: Record<string, HTMLImageElement> = {}
const flags: Record<string, HTMLImageElement> = {}
const pending = new Map<string, Promise<void>>()
export async function assets() {
  await Promise.all(
    ['bus', 'ferry', 'bike', 'train', 'car'].map(async (k) => {
      icons[k] = await image('/icons/' + (k === 'ferry' ? 'boat' : k) + '.png')
    }),
  )
  for (const [key, icon] of Object.entries({
    flight: Plane,
    helicopter: Helicopter,
    walk: Footprints,
    bicycle: Bike,
  })) {
    const svg = renderToStaticMarkup(
      createElement(icon, {
        size: 256,
        color: 'white',
        fill: key === 'flight' ? 'white' : 'none',
        strokeWidth: 1.8,
      }),
    )
    icons[key] = await image('data:image/svg+xml,' + encodeURIComponent(svg))
  }
}
export async function preload(film: Film) {
  await Promise.all(
    film.visits.map(({ stop: { code } }) => {
      if (!pending.has(code))
        pending.set(
          code,
          image(flagURL(code))
            .then((img) => {
              flags[code] = img
            })
            .catch(() => {}),
        )
      return pending.get(code)
    }),
  )
}
export function projection(p: Vec, r: number, w: number, h: number, edit = false) {
  const east = unit([p[2], 0, -p[0]]),
    north = unit([east[2] * p[1], east[0] * p[2] - east[2] * p[0], -east[0] * p[1]]) as Vec
  const cy = h * (edit ? 0.5 : 0.46),
    R = Math.min(w, h) * r
  const xy = (v: Vec) => [w * 0.5 + R * dot(v, east), cy - R * dot(v, north)]
  function inverse(x: number, y: number): Geo | null {
    const a = (x - w * 0.5) / R,
      b = (cy - y) / R
    if (a * a + b * b > 1) return null
    const c = Math.sqrt(1 - a * a - b * b)
    return geo(p.map((v, k) => c * v + east[k] * a + north[k] * b) as Vec)
  }
  return { east, north, xy, inverse, cy, R }
}
type Ctx = CanvasRenderingContext2D
function pill(c: Ctx, x: number, y: number, text: string, size: number, code = '', opacity = 1) {
  if (opacity <= 0 || !text) return
  c.save()
  c.globalAlpha = clamp(opacity)
  c.font = '700 ' + size + 'px Arial'
  const width = Math.min(c.measureText(text).width + size * (code ? 2.95 : 1.24), c.canvas.width * 0.95)
  const h = size * 1.76
  x = clamp(x, width / 2 + 5, c.canvas.width - width / 2 - 5)
  c.fillStyle = 'rgba(7,16,30,.82)'
  c.strokeStyle = '#ffffff46'
  c.lineWidth = size * 0.035
  c.beginPath()
  c.roundRect(x - width / 2, y - h / 2, width, h, h / 2)
  c.fill()
  c.stroke()
  if (flags[code])
    c.drawImage(flags[code], x - width / 2 + size * 0.44, y - size * 0.43, size * 1.26, size * 0.86)
  c.fillStyle = '#fff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x + (code ? size * 0.76 : 0), y + size * 0.04, width - size * (code ? 2.3 : 1))
  c.restore()
}
function pin(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
  c.lineWidth = Math.max(1, r * 0.2)
  c.strokeStyle = '#fffd'
  c.stroke()
}
function label(c: Ctx, x: number, y: number, text: string, size: number, alpha: number) {
  c.save()
  c.globalAlpha = clamp(alpha)
  c.font = 'bold ' + size + 'px Arial'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = 'white'
  c.shadowColor = '#000d'
  c.shadowBlur = size * 0.18
  c.shadowOffsetY = 2
  c.fillText(text, x, y, c.canvas.width * 0.89)
  c.restore()
}
function collection(c: Ctx, film: Film, t: number, sec: number, S: number) {
  const { width: w, height: h } = c.canvas
  const columns = Math.min(12, Math.max(1, film.visits.length))
  const step = Math.min(0.084 * S, (w * 0.83) / Math.max(1, columns - 1))
  for (const [i, v] of film.visits.entries()) {
    if (t < v.start || !flags[v.stop.code]) continue
    const show = smooth((t - v.start) / (0.23 * sec)),
      age = (t - v.release) / sec,
      shrink = smooth(age / 0.32),
      slide = smooth((age - 0.16) / 0.58)
    const size = 0.047 * S,
      rad = step * (0.35 + 0.07 * slide + 0.04 * Math.sin(Math.PI * clamp((age - 0.72) / 0.2)))
    c.save()
    c.globalAlpha = show
    c.font = '700 ' + size + 'px Arial'
    c.textBaseline = 'middle'
    const length = Math.min(0.78 * w, c.measureText(v.stop.country).width + size * 2.65)
    const x = lerp(w / 2 - length / 2 + size, w * 0.085 + step * (i % columns), slide)
    const row = Math.floor(i / columns),
      last = Math.max(0, Math.floor((film.visits.filter((f) => f.start < t).length - 1) / columns) - 1)
    if (row < last) {
      c.restore()
      continue
    }
    const y =
      lerp(h * 0.726, h * 0.81 - (row - last) * step, slide) - 0.017 * S * Math.sin(Math.PI * slide)
    if (shrink < 1) {
      c.fillStyle = 'rgba(6,15,30,' + 0.82 * (1 - shrink) + ')'
      c.beginPath()
      c.roundRect(x - size, y - size, lerp(length, 2 * size, shrink), size * 2, size)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,' + (1 - smooth((age + 0.06) / 0.15)) + ')'
      c.textAlign = 'left'
      c.fillText(v.stop.country, x + size, y + size * 0.04, length - 2.4 * size)
    }
    c.shadowColor = '#0009'
    c.shadowBlur = rad * 0.3
    pin(c, x, y, rad, '#fff')
    c.shadowBlur = 0
    c.clip()
    c.drawImage(flags[v.stop.code], x - rad * 1.33, y - rad, rad * 2.66, rad * 2)
    c.restore()
  }
}
function vehicle(c: Ctx, m: Mode, x: number, y: number, dx: number, dy: number, width: number) {
  const img = icons[m]
  if (!img) return
  c.save()
  c.translate(x, y)
  c.shadowColor = '#001225b0'
  c.shadowBlur = width * 0.08
  c.shadowOffsetY = width * 0.069
  if (m === 'flight') c.rotate(Math.atan2(dy, dx) + Math.PI / 4)
  else if (dx < 0) c.scale(-1, 1)
  c.drawImage(img, -width / 2, -width / 2, width, width)
  c.restore()
}
export async function draw(
  atlas: Atlas,
  canvas: HTMLCanvasElement,
  film: Film,
  t: number,
  view?: View,
  wait = false,
) {
  const { l, u, f, p: cam, radius, pos, ending, sec } = film.sample(t)
  const s = film.trip.settings,
    stops = film.trip.stops
  const p = view?.p || cam,
    r = view?.r || radius
  const { width: w, height: h } = canvas,
    S = Math.min(w, h),
    c = canvas.getContext('2d')!
  const { xy, east, north, R, cy } = projection(p, r, w, h, !!view)
  const entering = l?.cross && !view && t < l.until && t >= l.start
  const glow = entering ? smooth((u - 0.16) / 0.33) * smooth((l.until - t) / (0.3 * sec)) : 0
  const prepared = atlas.prepare(p, r, s.theme, wait)
  if (wait) await prepared
  c.drawImage(
    atlas.draw(w, h, p, east, north, R, cy, s.theme, l?.stop.code || '', s.highlight ? glow * 0.35 : 0),
    0,
    0,
  )
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const limit = view ? film.legs.length - 1 : (l?.i ?? -1)
  for (let j = 0; j <= limit; j++) {
    const leg = film.legs[j],
      active = j === (view ? view.selected - 1 : l?.i)
    const path = leg.path
    if (
      r > 2 &&
      dot(path[80], p) < Math.cos(Math.min(Math.PI / 2, leg.km / 9000 + 2 / r)) &&
      !leg.stop.points?.length
    )
      continue
    const segment = (start: number, last: number, color: string, lineWidth: number) => {
      let up = true
      c.beginPath()
      for (let n = start; n <= last; n++) {
        const v = path[n]
        if (dot(v, p) <= 0) {
          up = true
          continue
        }
        const [x, y] = xy(v)
        if (up) c.moveTo(x, y)
        else c.lineTo(x, y)
        up = false
      }
      if (active && !view && start === 0 && !up) {
        const [a, b] = xy(pos)
        c.lineTo(a, b)
      }
      c.strokeStyle = '#08101c88'
      c.lineWidth = lineWidth * 1.82
      c.stroke()
      c.strokeStyle = color
      c.lineWidth = lineWidth
      c.stroke()
    }
    const end = active && !view ? Math.floor(f * 160) : 160
    c.globalAlpha = view && !active ? 0.63 : 1
    const lw = Math.max(0.8, S * 0.005 * s.line * (active ? 1.28 : r < 1 ? 0.45 : 0.8))
    if (leg.stop.via === 'walk') c.setLineDash([lw, 2 * lw])
    if (end < 160 && u > 0 && ['bike', 'car', 'bus'].includes(leg.stop.via))
      segment(end, 160, '#ffffff99', lw * 0.65)
    segment(0, end, leg.color, lw)
    c.globalAlpha = 1
    c.setLineDash([])
  }
  for (let j = 0; j < stops.length && j <= limit + 1; j++) {
    const v = vec(stops[j])
    if (dot(p, v) < 0 || (!view && j === limit + 1 && u < 0.28)) continue
    const [x, y] = xy(v)
    if (x < 0 || x > w || y < 0 || y > h) continue
    pin(
      c,
      x,
      y,
      S * (view ? (view.selected === j ? 0.016 : 0.007) : r < 2 ? 0.0028 : 0.007),
      view?.selected === j ? '#338eff' : 'white',
    )
  }
  if (view) {
    const leg = film.legs[view.selected - 1]
    const st = stops[view.selected]
    if (st && dot(p, vec(st)) > 0) {
      const [x, y] = xy(vec(st))
      pill(c, x, y - S * 0.07, st.name, S * 0.035, st.code)
    }
    for (const pt of leg?.stop.points || []) {
      if (dot(p, vec(pt)) > 0) {
        const [x, y] = xy(vec(pt))
        pin(c, x, y, S * 0.011, '#ff9f42')
      }
    }
    return
  }
  if (l) {
    const [x, y] = xy(pos)
    if (s.labels) {
      for (const [st, a] of [
        [l.from, 1 - smooth((u - 0.1) / 0.24)],
        [l.stop, smooth((u - 0.27) / 0.22)],
      ] as const) {
        if (a <= 0 || dot(p, vec(st)) < 0) continue
        const [tx, ty] = xy(vec(st))
        if (tx < -0.28 * w || tx > 1.28 * w || ty < 0 || ty > h) continue
        const yy = Math.abs(tx - x) < S * 0.29 ? Math.min(ty - S * 0.112, y - S * 0.135) : ty - S * 0.112
        pill(c, tx, clamp(yy, h * 0.22, h * 0.64), st.name, 0.043 * S, st.code, a * (1 - ending))
      }
    }
    if (s.vehicles && u > 0 && u < 1) {
      const [a, b] = xy(at(l.path, clamp(f - 0.013))),
        [d, e] = xy(at(l.path, clamp(f + 0.013)))
      vehicle(
        c,
        l.stop.via,
        x,
        y,
        l.stop.via === 'flight' ? d - a : xy(vec(l.stop))[0] - xy(vec(l.from))[0],
        e - b,
        S *
          (l.stop.via === 'flight' ? 0.136 : 0.189) *
          s.vehicle *
          smooth(u / 0.14) *
          smooth((1 - u) / 0.14),
      )
    }
    if (t > l.end && t - l.end < 0.32 * sec) {
      const a = (t - l.end) / (0.32 * sec)
      c.beginPath()
      c.arc(x, y, S * (0.01 + 0.055 * a), 0, Math.PI * 2)
      c.strokeStyle = 'rgba(255,255,255,' + (1 - a) + ')'
      c.lineWidth = 0.004 * S
      c.stroke()
    }
    if (s.distance && t > l.end - 0.06 && t < l.until)
      label(
        c,
        x,
        y + S * 0.086,
        '+' + l.km.toLocaleString('en-US') + ' km',
        0.036 * S,
        smooth((t - l.end + 0.06) / 0.1),
      )
    if (s.flags && l.repeat && glow)
      pill(c, w / 2, h * 0.726, l.stop.country, S * 0.049, l.stop.code, glow)
    const date = l.stop.date
    if (s.month && date && t / sec > 1.45) {
      const [year, month] = date.split('-')
      pill(
        c,
        w * 0.5,
        h * 0.125,
        new Date(+year, +month - 1, 1)
          .toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
          .toUpperCase(),
        S * 0.033,
        '',
        1 - ending,
      )
    }
  }
  if (s.flags) collection(c, film, t, sec, S)
  if (s.intro && t / sec < 1.6)
    label(c, w / 2, h * 0.13, s.intro, S * 0.065, 1 - smooth((t / sec - 1.12) / 0.45))
  if (ending) {
    const a = smooth((ending - 0.4) / 0.48)
    if (s.outro || s.intro) label(c, w / 2, h * 0.13, s.outro || s.intro, S * 0.062, a)
    if (s.stats) {
      const values = [film.places, film.legs.length, film.visits.length, film.total]
      const yy = h * 0.698
      for (let j = 0; j < 4; j++) {
        const xx = w * (0.152 + j * 0.228)
        label(c, xx, yy, Math.round(values[j] * a).toLocaleString('en-US'), S * 0.059, a)
        label(c, xx, yy + 0.052 * S, ['PLACES', 'LEGS', 'COUNTRIES', 'KM'][j], S * 0.023, a)
      }
    }
  }
}
