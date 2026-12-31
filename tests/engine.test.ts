import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import {
  compile,
  defaults,
  vec,
  geo,
  angle,
  route,
  at,
  presets,
  type Trip,
  type Stop,
} from '../src/engine.ts'
import { importProject } from '../src/project.ts'
import { parseTrip, find, loadCities } from '../src/places.ts'
// The full itinerary is private and ignored by git. A fresh clone runs the same checks on the demo.
const full = existsSync('data/asia.json')
const stops: Stop[] = JSON.parse(readFileSync(full ? 'data/asia.json' : 'public/demo.json', 'utf8'))
const trip: Trip = { id: 'demo', name: 'Asia', stops, settings: { ...defaults, seconds: 60 } }
test('corrected itinerary and incoming mode semantics', { skip: !full }, () => {
  const film = compile(trip)
  assert.deepEqual([film.legs.length, film.visits.length, film.places, film.total], [83, 11, 62, 51561])
  assert.deepEqual(
    film.visits.map((v) => v.stop.code),
    ['GB', 'TH', 'LK', 'KH', 'VN', 'KR', 'JP', 'PH', 'ID', 'SG', 'MY'],
  )
  assert.equal(film.legs[28].stop.via, 'flight')
  assert.equal(film.legs[42].stop.name, 'Bohol')
  assert.equal(film.legs[65].stop.name, 'Krabi')
  assert.ok(stops[58].points?.length)
  assert.equal(film.legs.filter((l) => l.stop.via === 'bus').length, 16)
  for (const l of film.legs) {
    assert.equal(film.active(l.start), l)
    assert.ok(angle(l.path[0], vec(l.from)) < 1e-6)
    assert.ok(angle(l.path[160], vec(l.stop)) < 1e-6)
  }
})
test('empty, single and duplicate locations are safe', () => {
  for (const seq of [[], [stops[0]], [stops[0], stops[0]]]) {
    const f = compile({ ...trip, stops: seq })
    for (const t of [0, 4, 30, 60]) assert.ok(f.sample(t).p.every(Number.isFinite))
    assert.equal(f.total, 0)
  }
})
test('all four camera profiles keep vehicles in frame, irrespective of target duration', () => {
  for (const pace of presets) {
    const f = compile({ ...trip, settings: { ...defaults, pace, seconds: 45 } })
    assert.equal(f.duration, 45)
    for (let n = 0; n < 45 * 30; n++) {
      const v = f.sample(n / 30)
      assert.ok(v.p.every(Number.isFinite))
      if (v.u > 0 && v.u < 1) assert.ok(v.radius * Math.sin(angle(v.pos, v.p)) < 0.341)
    }
  }
})
test('antimeridian and cardinal coordinate conversions', () => {
  const a = { ...stops[0], lat: 0, lon: 179 },
    b = { ...stops[1], lat: 0, lon: -179, style: 'direct' as const }
  assert.ok(Math.abs(geo(at(route(a, b), 0.5)).lon) > 179.99)
  assert.ok(Math.abs(geo(vec(a)).lon - 179) < 0.00001)
})
test('waypoints keep the input order', () => {
  const a = { ...stops[0], lat: 0, lon: 0 },
    b = { ...stops[1], lat: 0, lon: 2, points: [{ lat: 0, lon: 1 }] }
  const path = route(a, b).map((v) => geo(v).lon)
  assert.ok(path.every((x, i) => !i || x >= path[i - 1]))
})
test('project file retains settings and rejects invalid coordinates', () => {
  assert.deepEqual(importProject(trip).settings, trip.settings)
  assert.throws(() => importProject({ ...trip, stops: [{ ...stops[0], lat: 140 }] }))
})
test('local search and itinerary import', async () => {
  const old = global.fetch
  try {
    global.fetch = async (url) => new Response(readFileSync('public' + url))
    await loadCities()
    assert.equal(find('Eiffel Tower')[0].code, 'FR')
    assert.equal(find('51.5074,-0.1278')[0].name, 'London')
    assert.equal(find('Bangkok')[0].code, 'TH')
    assert.equal(find('Bali')[0].code, 'ID')
    assert.equal(find('Lond')[0].name, 'London')
    for (const [q, code] of [
      ['Bohol', 'PH'],
      ['Canggu', 'ID'],
      ['Gili Trawangan', 'ID'],
      ['Santorini', 'GR'],
    ])
      assert.equal(find(q)[0]?.code, code, q)
    assert.ok(find('Gili').some((p) => p.name === 'Gili Air'))
    assert.ok(find('san').length === 8)
    const result = parseTrip(
      'TRIP | Asia\nSTART | London, United Kingdom\nflight | Bangkok, Thailand | 2025-12-01\nbus | Krabi, Thailand | 2025-12\nEND',
    )
    assert.equal(result.title, 'Asia')
    assert.deepEqual(result.errors, [])
    assert.equal(result.stops[2].via, 'bus')
    assert.equal(result.stops[2].date, '2025-12')
    assert.equal(parseTrip('bus | NoSuchTown').errors.length, 1)
  } finally {
    global.fetch = old
  }
})

import { simpleTrip } from '../src/simple.ts'
test('simplified playback preserves hidden project preferences and adapts to trip length', () => {
  const legacy: Trip = {
    ...trip,
    settings: { ...trip.settings, theme: 'Midnight', vehicles: false, outro: 'Custom', seconds: 0 },
  }
  const before = structuredClone(legacy)
  const view = simpleTrip(legacy)
  assert.equal(view.settings.theme, 'Satellite')
  assert.equal(view.settings.vehicles, true)
  assert.equal(view.settings.pace, full ? 'Social' : 'Cinematic')
  assert.equal(simpleTrip({ ...legacy, stops: stops.slice(0, 3) }).settings.pace, 'Original')
  assert.equal(
    simpleTrip({ ...legacy, settings: { ...legacy.settings, seconds: 30 } }).settings.pace,
    full ? 'Fast' : 'Original',
  )
  assert.deepEqual(legacy, before)
})

test('public files hold the short demo only', () => {
  const demo: Stop[] = JSON.parse(readFileSync('public/demo.json', 'utf8'))
  assert.equal(demo.length, 15)
  // Month precision only: the site must not publish exact arrival days.
  assert.ok(demo.every((s) => /^(\d{4}-\d{2})?$/.test(s.date)))
  assert.deepEqual(
    readdirSync('public')
      .filter((f) => f.endsWith('.json'))
      .sort(),
    ['countries.json', 'demo.json'],
  )
  assert.equal(defaults.intro, '')
})

test('all published regional tiles and coverage masks are present', () => {
  const grid = JSON.parse(readFileSync('src/mapIndex.json', 'utf8'))
  assert.equal(grid.masks.length, 15)
  assert.equal(new Set(grid.masks).size, 15)
  for (const key of grid.masks) assert.ok(existsSync('public/maps/' + key + '.jpg'), key)
  for (const key of grid.tiles) assert.ok(existsSync('public/maps/layers-v1/' + key + '.jpg'), key)
  const png = readFileSync('public/maps/layers-v1/coverage.png')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1500, 900])
})
