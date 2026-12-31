import type { Geo, Place, Mode, Stop } from './engine.ts'
import { modes } from './engine.ts'
const regions = new Intl.DisplayNames(['en'], { type: 'region' })
export const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\d]/gu, '')
export const country = (code: string) => regions.of(code) || code
type Entry = Place & { key: string; landmark: boolean }
let cities: Entry[] = []
const aliases: Record<string, string> = {
  uk: 'GB',
  usa: 'US',
  us: 'US',
  uae: 'AE',
  southkorea: 'KR',
  vietnam: 'VN',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
}
export async function loadCities() {
  const names = new Map<string, string>()
  const [response, landmarks] = await Promise.all([fetch('/places.tsv'), fetch('/landmarks.tsv')])
  if (!response.ok || !landmarks.ok) throw Error('Could not load places')
  const parse = (text: string, landmark: boolean) =>
    text
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [name, code, lat, lon] = line.split('\t')
        if (!names.has(code)) names.set(code, country(code))
        return {
          name,
          code,
          country: names.get(code)!,
          lat: +lat,
          lon: +lon,
          key: normalize(name),
          landmark,
        }
      })
  // Landmarks come first so that an exact match such as Bali beats small towns of the same name.
  cities = [...parse(await landmarks.text(), true), ...parse(await response.text(), false)]
}
export function find(query: string, exact = false): Place[] {
  const coords = query.trim().split(',').map(Number)
  if (
    coords.length === 2 &&
    query
      .trim()
      .split(',')
      .every((x) => x.trim()) &&
    Math.abs(coords[0]) <= 90 &&
    Math.abs(coords[1]) <= 180
  )
    return [nearest({ lat: coords[0], lon: coords[1] })]
  const [raw, region = ''] = query.split(','),
    key = normalize(raw),
    reg = normalize(region)
  if (!key) return []
  const matches: Entry[] = [],
    partial: Entry[] = [],
    landmarks: Entry[] = []
  for (const entry of cities) {
    if (!entry.key.startsWith(key)) continue
    if (
      reg &&
      entry.code !== aliases[reg] &&
      entry.code.toLowerCase() !== reg &&
      !normalize(entry.country).startsWith(reg)
    )
      continue
    if (entry.key === key) matches.push(entry)
    else if (!exact && entry.landmark) landmarks.push(entry)
    else if (!exact && partial.length < 8) partial.push(entry)
    if (matches.length >= 8) break
  }
  // Cities lead partial matches, with up to two rows kept for landmarks and islands.
  const extras = landmarks.slice(0, Math.max(2, 8 - matches.length - partial.length))
  const room = Math.max(0, 8 - matches.length - extras.length)
  return [...matches, ...partial.slice(0, room), ...extras]
    .slice(0, 8)
    .map(({ key, landmark, ...p }) => p)
}
export function nearest({ lat, lon }: Geo): Place {
  let best = Infinity,
    place: Place = { lat, lon, code: '', name: 'Map pin', country: '' }
  const weight = Math.cos((lat * Math.PI) / 180)
  for (const p of cities) {
    const d = ((p.lon - lon) * weight) ** 2 + (p.lat - lat) ** 2
    if (d < best) {
      best = d
      place = p
    }
  }
  if (best > 0.45) return { lat, lon, code: '', country: '', name: 'Map pin' }
  return { lat, lon, name: place.name, country: place.country, code: place.code }
}
const transport: Record<string, Mode> = {
  plane: 'flight',
  fly: 'flight',
  boat: 'ferry',
  motorbike: 'bike',
  motorcycle: 'bike',
  walking: 'walk',
  start: 'flight',
  rail: 'train',
}
export function parseTrip(text: string) {
  const stops: Stop[] = [],
    errors: string[] = []
  let title = ''
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.trim().toUpperCase() === 'END') return
    const tokens = line.split('|').map((s) => s.trim())
    if (tokens[0].toUpperCase() === 'TRIP') {
      title = tokens[1] || ''
      return
    }
    const mode = normalize(tokens.length === 1 ? 'flight' : tokens[0])
    const via = transport[mode] || (mode as Mode)
    const name = tokens.length === 1 ? tokens[0] : tokens[1]
    const date = tokens[2] || ''
    const result = find(name, true)[0]
    if (!Object.hasOwn(modes, via)) errors.push('Line ' + (i + 1) + ' • Unknown transport ' + mode)
    else if (!result) errors.push('Line ' + (i + 1) + ' • No match for ' + name)
    else if (date && !/^\d{4}-(0[1-9]|1[0-2])(-([0-2]\d|3[01]))?$/.test(date))
      errors.push('Line ' + (i + 1) + ' • Use YYYY-MM or YYYY-MM-DD')
    else stops.push({ ...result, via, date })
  })
  return { stops, errors, title }
}

export const countryOptions = Array.from({ length: 676 }, (_, n) =>
  String.fromCharCode(65 + Math.floor(n / 26), 65 + (n % 26)),
)
  .map((code) => ({ code, name: country(code) }))
  .filter((x) => x.code !== x.name)
  .sort((a, b) => a.name.localeCompare(b.name))
