import { useState, useEffect, useRef, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { get, set } from 'idb-keyval'
import {
  Check,
  ChevronDown,
  Download,
  Film,
  Folder,
  Globe2,
  Map,
  Minus,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  Redo2,
  SkipBack,
  SkipForward,
  Undo2,
  Trash2,
  Copy,
  Save,
  Share,
  Maximize,
  Compass,
  ChartNoAxesGantt,
  SlidersHorizontal,
  Route,
} from 'lucide-react'
import {
  type Trip,
  type Stop,
  type Place,
  type Settings,
  type Film as Movie,
  clock,
  compile,
  defaults,
  clamp,
} from './engine'
import { Atlas } from './atlas'
import { assets, preload } from './draw'
import { loadCities } from './places'
import { Studio } from './Studio'
import { Journey, Design, Modal, StopDialog, Importer, icons } from './Panels'
import { appleMobile, canShare, dimensions, encode, shareVideo } from './export'
import { Flag } from './Panels'
import { VideoSettings, Quality, fullControls } from './VideoSettings'
import { simpleTrip, formatTime } from './simple'
import './style.css'
import './simple.css'
function buildFilm(trip: Trip) {
  return compile(fullControls ? trip : simpleTrip(trip))
}

const defaultTitle = '2026 Recap'
const id = () => crypto.randomUUID()
const demo = (stops: Stop[]): Trip => ({
  id: id(),
  name: defaultTitle,
  stops,
  settings: { ...defaults, seconds: 30, intro: defaultTitle },
})
const newTrip = (name: string, stops: Stop[]): Trip => ({
  id: id(),
  name: name || defaultTitle,
  stops,
  settings: { ...defaults, pace: 'Original', intro: name || defaultTitle },
})
function download(url: string, name: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
}
function Timeline({
  film,
  t,
  seek,
  playing,
  play,
  next,
}: {
  film: Movie
  t: number
  seek: (n: number) => void
  playing: boolean
  play: () => void
  next: (dir: number) => void
}) {
  const [detailed, showDetail] = useState(fullControls)
  const [zoom, setZoom] = useState(1)
  const ref = useRef<HTMLDivElement>(null)
  const scale = film.duration
  const tick =
    [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((n) => scale / n < 16 * zoom) || 600
  const current = film.active(t)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const left = (t / scale) * el.scrollWidth
    if (left < el.scrollLeft || left > el.scrollLeft + el.clientWidth)
      el.scrollLeft = Math.max(0, left - 120)
  }, [t, zoom, detailed])
  const place = current && t >= current.start ? current.stop : film.trip.stops[0]
  const date = place?.date
    ? new Date(Number(place.date.slice(0, 4)), Number(place.date.slice(5, 7)) - 1, 1).toLocaleDateString(
        'en-GB',
        { month: 'short', year: 'numeric' },
      )
    : ''
  return (
    <footer className={detailed ? 'detailed' : 'compact'}>
      <div className="transport">
        <div className="now">
          {place && (
            <>
              <Flag code={place.code} />
              <span>{place.name}</span>
              {date && <small>{date}</small>}
            </>
          )}
        </div>
        <div className="row controls">
          <button title="Previous stop" onClick={() => next(-1)}>
            <SkipBack />
          </button>
          <button
            className="play"
            disabled={!film.legs.length}
            title={playing ? 'Pause' : 'Play'}
            onClick={play}
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <button title="Next stop" onClick={() => next(1)}>
            <SkipForward />
          </button>
        </div>
        <div className="row timeline-options">
          {detailed && (
            <>
              <button title="Zoom out timeline" onClick={() => setZoom(Math.max(1, zoom / 2))}>
                <Minus />
              </button>
              <span className="zoomval">{zoom}×</span>
              <button title="Zoom in timeline" onClick={() => setZoom(Math.min(32, zoom * 2))}>
                <Plus />
              </button>
            </>
          )}
          <button
            aria-expanded={detailed}
            title={detailed ? 'Collapse timeline' : 'Expand timeline'}
            onClick={() => showDetail(!detailed)}
          >
            <ChartNoAxesGantt />
            <span>Timeline</span>
          </button>
        </div>
      </div>
      {!detailed ? (
        <div className="scrubber">
          <span>{formatTime(t)}</span>
          <input
            aria-label="Video time"
            type="range"
            min="0"
            max={scale}
            step=".01"
            value={t}
            style={{ '--elapsed': (100 * t) / scale + '%' } as React.CSSProperties}
            onChange={(e) => seek(+e.target.value)}
          />
          <span>{formatTime(scale)}</span>
        </div>
      ) : (
        <div ref={ref} className="scroll">
          <div
            className="track"
            style={{ width: zoom * 100 + '%' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              const b = e.currentTarget.getBoundingClientRect()
              seek((scale * (e.clientX - b.left)) / b.width)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const b = e.currentTarget.getBoundingClientRect()
                seek((scale * (e.clientX - b.left)) / b.width)
              }
            }}
          >
            {Array.from({ length: Math.ceil(scale / tick) }, (_, n) => (
              <span key={n} className="tick" style={{ left: ((n * tick) / scale) * 100 + '%' }}>
                {clock(n * tick).replace(/\.0$/, '')}
              </span>
            ))}
            <div className="rail">
              {film.legs.map((l) => {
                const Icon = icons[l.stop.via],
                  width = ((l.until - l.start) / scale) * 100
                return (
                  <div
                    key={l.i}
                    title={l.from.name + ' → ' + l.stop.name}
                    className={'block ' + (l === current ? 'hot' : '')}
                    style={{
                      left: (l.start / scale) * 100 + '%',
                      width: width + '%',
                      color: l.color,
                      background: l.color + (l === current ? '66' : '27'),
                      borderTopColor: l.color,
                    }}
                  >
                    {width * zoom > 1.9 && <Icon />}
                    {width * zoom > 6 && l.stop.name}
                  </div>
                )
              })}
            </div>
            <div className="needle" style={{ left: (t / scale) * 100 + '%' }} />
            <input
              aria-label="Video time"
              type="range"
              min={0}
              max={scale}
              step=".01"
              value={t}
              onChange={(e) => seek(+e.target.value)}
              className="sr-only"
            />
          </div>
        </div>
      )}
    </footer>
  )
}
function App({
  atlas,
  initial,
  projects,
  autoplay,
  example,
}: {
  atlas: Atlas
  initial: Trip
  projects: Trip[]
  autoplay: boolean
  example: Stop[]
}) {
  // Edits make a new object, leaving the unmodified example out of saved projects.
  const [template, setTemplate] = useState<Trip | null>(projects.length ? null : initial)
  const [trip, put] = useState(initial),
    [library, saveAll] = useState(projects),
    [saved, mark] = useState('Saved locally')
  const film = useMemo(() => buildFilm(trip), [trip])
  const firstSave = useRef(true)
  const initialPreview = useRef(!autoplay)
  const [t, time] = useState(() =>
    !autoplay && initial.stops.length > 2 ? (film.legs[0].start + film.legs[0].end) / 2 : 0,
  )
  const [playing, run] = useState(autoplay),
    [edit, editing] = useState(false),
    [selected, select] = useState(initial.stops.length > 1 ? 1 : 0),
    [modal, open] = useState('')
  const [mobile, panel] = useState(initial.stops.length > 1 ? 'Preview' : 'Journey'),
    [ready, loaded] = useState(false),
    [error, fail] = useState('')
  const [pinRequest, requestPin] = useState(0)
  const [attempt, setAttempt] = useState<{ size: number; fps: number; retry: boolean } | null>(null)
  const [size, res] = useState(1080),
    [fps, rate] = useState(60),
    [progress, report] = useState(-1),
    [result, url] = useState(''),
    [video, setVideo] = useState<File | null>(null)
  const controller = useRef<AbortController | null>(null),
    past = useRef<Trip[]>([]),
    future = useRef<Trip[]>([])
  const last = useRef({ key: '', at: 0 })
  const busy = progress >= 0
  const [w, h] = dimensions(trip.settings.ratio, size)
  const fileName = (trip.name.replace(/[\\/:*?"<>|]/g, ' ').trim() || defaultTitle) + '.mp4'

  useEffect(() => {
    loadCities()
      .then(() => loaded(true))
      .catch((e) => fail(String(e)))
  }, [])
  useEffect(() => {
    if (modal) run(false)
  }, [modal])
  useEffect(() => {
    // Skip only the initial load. Undo may return to that same object later.
    if (firstSave.current) {
      firstSave.current = false
      return
    }
    const list = trip === template ? library : [trip, ...library.filter((p) => p.id !== trip.id)]
    mark('Saving…')
    let live = true
    set('trips', list)
      .then(() => {
        if (live) mark('Saved locally')
      })
      .catch(() => {
        if (live) mark('Save failed')
      })
    return () => {
      live = false
    }
  }, [trip, library, template])
  useEffect(() => {
    if (!playing) return
    const origin = performance.now(),
      start = t
    let raf = 0
    const step = (now: number) => {
      const next = Math.min(film.duration, start + (now - origin) / 1000)
      time(next)
      const l = film.active(next)
      if (l) select(l.i + 1)
      if (next >= film.duration) run(false)
      else raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing, film])
  function seek(n: number) {
    initialPreview.current = false
    const v = clamp(n, 0, film.duration)
    time(v)
    run(false)
    editing(false)
    panel('Preview')
    select((film.active(v)?.i ?? -1) + 1)
  }
  function play() {
    if (!film.legs.length) return
    editing(false)
    panel('Preview')
    if (t >= film.duration || initialPreview.current) time(0)
    initialPreview.current = false
    run(!playing)
  }
  function next(dir: number) {
    const i = film.active(t)?.i ?? 0
    seek(dir > 0 ? (film.legs[i + 1]?.start ?? film.duration) : (film.legs[i - 1]?.start ?? 0))
  }
  function change(patch: Partial<Trip>, group = '') {
    if (!group || last.current.key !== group || Date.now() - last.current.at > 600)
      past.current = [...past.current.slice(-59), trip]
    last.current = { key: group, at: Date.now() }
    future.current = []
    run(false)
    const updated = { ...trip, ...patch }
    put(updated)
    if (patch.settings) {
      const duration = buildFilm(updated).duration
      time((t / film.duration) * duration)
    }
  }
  function history(back: boolean) {
    const source = back ? past : future,
      dest = back ? future : past
    const item = source.current.pop()
    if (!item) return
    dest.current.push(trip)
    last.current.key = ''
    put(item)
    select(Math.max(0, Math.min(item.stops.length - 1, selected)))
    time(Math.min(t, buildFilm(item).duration))
    run(false)
  }
  function createTrip() {
    // Mount the new input before this tap ends so iOS can show the keyboard.
    flushSync(() => switchTo(newTrip('', [])))
    document.querySelector<HTMLInputElement>('.quick-search input')?.focus()
  }
  function watchDemo() {
    const fresh = demo(example)
    setTemplate(fresh)
    switchTo(fresh)
    run(true)
  }
  function switchTo(item: Trip) {
    initialPreview.current = false
    const others = library.filter((x) => x.id !== trip.id && x.id !== item.id)
    saveAll(trip === template ? others : [trip, ...others])
    put(item)
    select(item.stops.length > 1 ? 1 : 0)
    time(0)
    run(false)
    editing(item.stops.length < 2)
    panel(item.stops.length < 2 ? 'Journey' : 'Preview')
    open('')
    past.current = []
    future.current = []
  }
  function go(i: number) {
    initialPreview.current = false
    select(i)
    time(film.legs[i - 1]?.end ?? 0)
    run(false)
  }
  function updateStops(stops: Stop[], i: number, group = '') {
    change({ stops }, group)
    select(i)
    time(buildFilm({ ...trip, stops }).legs[i - 1]?.end ?? 0)
  }
  function modify(i: number, patch: Partial<Stop>, group = '') {
    const list = trip.stops.slice()
    list[i] = { ...list[i], ...patch }
    if (
      (patch.lat !== undefined && patch.lat !== trip.stops[i].lat) ||
      (patch.lon !== undefined && patch.lon !== trip.stops[i].lon)
    ) {
      list[i].points = undefined
      if (list[i + 1]) list[i + 1] = { ...list[i + 1], points: undefined }
    }
    updateStops(list, i, group)
  }
  function add(p: Place) {
    updateStops([...trip.stops, { ...p, date: '', via: 'flight' }], trip.stops.length)
    open('')
    if (!trip.stops.length) editing(true)
  }
  const cur = trip.stops[selected]
  function close() {
    if (busy) {
      controller.current?.abort()
      return
    }
    open('')
    fail('')
    if (result) URL.revokeObjectURL(result)
    url('')
    setVideo(null)
  }
  const shareAvailable = canShare(video)
  async function shareExport() {
    if (!video) return
    fail('')
    try {
      // Keep the call inside the tap event so Safari has user activation.
      await shareVideo(video)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      fail(
        appleMobile
          ? 'Couldn’t open sharing. Download to Files, open the MP4 there, then tap Share → Save Video.'
          : 'Sharing failed. Download the MP4 instead.',
      )
    }
  }
  async function render() {
    report(0)
    fail('')
    controller.current = new AbortController()
    try {
      setAttempt(null)
      const b = await encode(
        atlas,
        film,
        size,
        fps,
        controller.current.signal,
        report,
        (size, fps, retry) => setAttempt({ size, fps, retry }),
      )
      const file = URL.createObjectURL(b)
      setVideo(new File([b], fileName, { type: 'video/mp4' }))
      url(file)
      if (!appleMobile) download(file, fileName)
    } catch (e) {
      if (!controller.current.signal.aborted) fail((e as Error).message)
    } finally {
      report(-1)
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      // The destination field keeps focus after each add, so undo has to work there while it is empty.
      const idleSearch = !!el.closest('.quick-search') && !(el as HTMLInputElement).value
      const undoKey = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'
      if (modal || (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) && !(idleSearch && undoKey)))
        return
      if (e.code === 'Space' && !['BUTTON', 'SUMMARY'].includes(el.tagName)) {
        e.preventDefault()
        play()
      }
      if (undoKey) {
        e.preventDefault()
        history(!e.shiftKey)
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        seek(t + (e.key === 'ArrowRight' ? 1 : -1))
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })
  const update = (patch: Partial<Settings>) =>
    change({ settings: { ...trip.settings, ...patch } }, 'intro' in patch ? 'intro' : '')
  return (
    <div className={'app mobile-' + mobile}>
      <header>
        <div className="brand">
          <span className="logo">
            <Globe2 />
          </span>
          TripReel
        </div>
        <button className="project" onClick={() => open('projects')}>
          <Folder />
          <span>{trip.name || defaultTitle}</span>
          <ChevronDown />
        </button>
        <div className="row action">
          <button title="Undo" disabled={!past.current.length} onClick={() => history(true)}>
            <Undo2 />
          </button>
          <button title="Redo" disabled={!future.current.length} onClick={() => history(false)}>
            <Redo2 />
          </button>
          <span className="saved">
            <Check />
            {trip === template ? 'Example' : saved}
          </span>
          <button className="primary" disabled={!film.legs.length} onClick={() => open('export')}>
            <Download />
            Export<span className="wide"> video</span>
          </button>
        </div>
      </header>
      <nav className="mobile" aria-label="Workspace">
        {['Journey', 'Preview', 'Settings'].map((n) => (
          <button
            key={n}
            className={mobile === n ? 'on' : ''}
            aria-pressed={mobile === n}
            onClick={() => {
              panel(n)
              if (n !== 'Preview') run(false)
            }}
          >
            {n === 'Journey' ? <Route /> : n === 'Preview' ? <MonitorPlay /> : <SlidersHorizontal />}
            {n}
          </button>
        ))}
      </nav>
      <main className={trip === template ? 'demo-view' : ''}>
        <aside className="left">
          <Journey
            ready={ready}
            add={(p) => {
              add(p)
              if (trip.stops.length) editing(false)
            }}
            drop={() => {
              run(false)
              editing(true)
              panel('Preview')
              requestPin((n) => n + 1)
            }}
            film={film}
            selected={selected}
            go={go}
            change={updateStops}
            modify={modify}
            open={open}
          />
        </aside>
        <div className="workspace">
          <div className="bar">
            <div className="tabs">
              <button
                className={edit ? 'on' : ''}
                onClick={() => {
                  editing(true)
                  run(false)
                }}
              >
                <Map />
                Edit map
              </button>
              <button className={!edit ? 'on' : ''} onClick={() => editing(false)}>
                <MonitorPlay />
                Preview
              </button>
            </div>
            <button
              title="Fullscreen"
              onClick={() =>
                document
                  .querySelector('.workspace')
                  ?.requestFullscreen()
                  .catch(() => {})
              }
            >
              <Maximize />
            </button>
          </div>
          <Studio
            pinRequest={pinRequest}
            film={film}
            time={t}
            edit={edit}
            selected={selected}
            atlas={atlas}
            busy={busy}
            onSelect={go}
            onAdd={add}
            onPoint={(p, i) => {
              const pts = cur?.points?.slice() || []
              if (i < 0) pts.push(p)
              else pts[i] = p
              modify(selected, { points: pts }, i < 0 ? '' : 'drag')
            }}
            onClear={(all) => modify(selected, { points: all ? [] : cur.points?.slice(0, -1) })}
          />
          {trip !== template && (
            <div className="under">
              {edit
                ? 'Map editor'
                : trip.settings.ratio + '  ·  ' + w + ' × ' + h + '  ·  ' + fps + ' fps'}
            </div>
          )}
        </div>
        <aside className="right">
          {fullControls ? (
            <Design film={film} update={update} />
          ) : (
            <VideoSettings key={trip.id} film={film} update={update} />
          )}
        </aside>
        {trip === template && (
          <div className="demo-start">
            <p>Turn your travels into an animated video.</p>
            <button className="primary" onClick={createTrip}>
              <Plus />
              Create my trip
            </button>
            <small>Free · Unlimited destinations · No sign-up</small>
          </div>
        )}
      </main>
      <Timeline film={film} t={t} seek={seek} playing={playing} play={play} next={next} />
      {modal === 'clear' && (
        <Modal title="Clear journey?" close={close}>
          <p>
            Remove {trip.stops.length === 1 ? 'this stop' : 'all ' + trip.stops.length + ' stops'} from
            this journey? Your video settings will stay the same. You can undo this.
          </p>
          <div className="pair">
            <button className="secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                change({ stops: [] })
                select(0)
                time(0)
                editing(true)
                close()
              }}
            >
              Clear journey
            </button>
          </div>
        </Modal>
      )}
      {modal === 'import' && (
        <Importer
          ready={ready}
          submit={(name, list, settings) =>
            switchTo(settings ? { id: id(), name, stops: list, settings } : newTrip(name, list))
          }
          close={close}
        />
      )}
      {modal === 'stop' && cur && (
        <StopDialog
          p={cur}
          i={selected}
          ready={ready}
          close={close}
          save={(s) => {
            modify(selected, s)
            close()
          }}
          del={() => {
            const list = trip.stops.filter((_, j) => j !== selected)
            if (list[selected]) list[selected] = { ...list[selected], points: undefined }
            updateStops(list, Math.max(0, selected - 1))
            close()
          }}
          dupe={() => {
            const list = trip.stops.slice()
            list.splice(selected + 1, 0, { ...cur, points: undefined })
            updateStops(list, selected + 1)
            close()
          }}
          draw={() => {
            editing(true)
            panel('Preview')
          }}
        />
      )}
      {modal === 'projects' && (
        <Modal title="Projects" close={close}>
          <label>
            Project name
            <input value={trip.name} onChange={(e) => change({ name: e.target.value }, 'name')} />
          </label>
          <div className="row wrap">
            <button className="primary" onClick={createTrip}>
              <Plus />
              New project
            </button>
            <button
              className="secondary"
              onClick={() => switchTo({ ...trip, id: id(), name: trip.name + ' copy' })}
            >
              <Copy />
              Duplicate
            </button>
            <button
              className="secondary"
              onClick={() => {
                const href = URL.createObjectURL(
                  new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' }),
                )
                download(href, trip.name + '.json')
                setTimeout(() => URL.revokeObjectURL(href), 2000)
              }}
            >
              <Save />
              Save JSON
            </button>
          </div>
          <h3>On this device</h3>
          <div className="projects">
            {[trip, ...library.filter((x) => x.id !== trip.id)].map((p) => (
              <div key={p.id} className="row between">
                <button onClick={() => switchTo(p)}>
                  <Folder />
                  {p.name}
                  <small>{p.stops.length} stops</small>
                </button>
                {p.id === trip.id ? (
                  <Check />
                ) : (
                  <button
                    title="Delete project"
                    onClick={() => {
                      if (confirm('Delete ' + p.name + ' from this browser?'))
                        saveAll(library.filter((x) => x.id !== p.id))
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="row between">
            <button className="text" onClick={watchDemo}>
              <Play />
              Watch demo
            </button>
            <button className="text" onClick={() => open('import')}>
              <Download />
              Import
            </button>
          </div>
          <small>
            Maps from NASA and Natural Earth · Places from{' '}
            <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
              GeoNames
            </a>{' '}
            (CC BY 4.0) · flag-icons
          </small>
        </Modal>
      )}
      {modal === 'export' && (
        <Modal title="Export video" close={close}>
          <div className="summary">
            <Film />{' '}
            <div>
              {trip.name || defaultTitle}
              <small>
                {clock(film.duration)} · {film.legs.length} legs · {trip.settings.ratio}
              </small>
            </div>
          </div>
          {!result && !busy && (
            <>
              {!fullControls && import.meta.env.VITE_QUALITY_OPTIONS !== 'true' ? (
                <strong>
                  {size === 1080 ? 'Full HD' : 'HD'} · {size}p · {fps} fps
                </strong>
              ) : fullControls ? (
                <div className="pair">
                  <label>
                    Resolution
                    <select value={size} onChange={(e) => res(+e.target.value)}>
                      <option value="720">720p HD</option>
                      <option value="1080">1080p Full HD</option>
                    </select>
                  </label>
                  <label>
                    Frame rate
                    <select value={fps} onChange={(e) => rate(+e.target.value)}>
                      <option value="30">30 fps</option>
                      <option value="60">60 fps</option>
                    </select>
                  </label>
                </div>
              ) : (
                <Quality size={size} fps={fps} res={res} rate={rate} />
              )}
              <p>
                Silent MP4 · {w} × {h} · H.264
                <br />
                Rendered on this device. Quality adjusts automatically if needed. Keep this tab open
                until the video is ready.
              </p>
              <button className="primary" onClick={render}>
                <Download />
                Export MP4
              </button>
            </>
          )}
          {busy && (
            <>
              <small role="status">
                {attempt
                  ? (attempt.retry ? 'Retrying · ' : '') + attempt.size + 'p · ' + attempt.fps + ' fps'
                  : 'Checking video support…'}
              </small>
              <progress value={progress} max={1} />
              <div className="row between">
                <span>Rendering · {Math.floor(progress * 100)}%</span>
                <button className="secondary" onClick={close}>
                  Cancel export
                </button>
              </div>
            </>
          )}
          {result && (
            <>
              {attempt && (
                <strong>
                  Exported · {attempt.size}p · {attempt.fps} fps
                </strong>
              )}
              {shareAvailable && (
                <button className="primary" onClick={shareExport}>
                  <Share />
                  {appleMobile ? 'Save to Photos' : 'Save or share video'}
                </button>
              )}
              {appleMobile && (
                <p>
                  {shareAvailable ? (
                    <>
                      Choose <strong>Save Video</strong> in the share sheet. Scroll down if needed.
                    </>
                  ) : (
                    <>
                      Open the downloaded MP4 in Files, then tap <strong>Share → Save Video</strong> to
                      add it to Photos.
                    </>
                  )}
                </p>
              )}
              <a className={shareAvailable ? 'secondary' : 'primary'} href={result} download={fileName}>
                {appleMobile ? 'Download to Files' : 'Download again'}
              </a>
              <video controls playsInline preload="metadata" src={result} />
            </>
          )}
          {error && <div className="errors">{error}</div>}
        </Modal>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
root.render(
  <div className="loading">
    <Compass />
    Loading your journey…
  </div>,
)
async function boot() {
  const atlas = new Atlas()
  const [example, projects, seen] = await Promise.all([
    fetch('/demo.json').then((r) => r.json()) as Promise<Stop[]>,
    get<Trip[]>('trips').catch(() => undefined),
    get<boolean>('demoSeen').catch(() => false),
    atlas.init(),
    assets(),
  ])
  const initial = projects?.[0] ?? demo(example)
  const autoplay = !projects?.length && !seen && !matchMedia('(prefers-reduced-motion: reduce)').matches
  await preload(buildFilm(initial))
  if (!seen) void set('demoSeen', true).catch(() => {})
  root.render(
    <App
      autoplay={autoplay}
      atlas={atlas}
      initial={initial}
      projects={projects || []}
      example={example}
    />,
  )
}
boot().catch((e) => {
  console.error(e)
  root.render(
    <div className="loading">Unable to start the globe. Enable WebGL 2 and reload. {e.message}</div>,
  )
})
