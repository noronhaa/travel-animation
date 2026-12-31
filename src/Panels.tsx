import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bike,
  BusFront,
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Ellipsis,
  Footprints,
  GripVertical,
  Helicopter,
  MapPin,
  Motorbike,
  Plane,
  Plus,
  Route,
  Search,
  Ship,
  TrainFront,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { fullControls } from './VideoSettings'
import { flagURL } from './atlas'
import {
  type Stop,
  type Settings,
  type Trip,
  type Mode,
  type Place,
  type Film,
  modes,
  presets,
  ratios,
  clock,
} from './engine'
import { find, parseTrip, countryOptions } from './places'
export const icons = {
  flight: Plane,
  bike: Motorbike,
  car: CarFront,
  train: TrainFront,
  bus: BusFront,
  ferry: Ship,
  bicycle: Bike,
  walk: Footprints,
  helicopter: Helicopter,
}
import { importProject } from './project'
function TransportOptions() {
  const list = Object.entries(modes).map(([value, title]) => (
    <option value={value} key={value}>
      {title}
    </option>
  ))
  return fullControls ? (
    <>{list}</>
  ) : (
    <>
      {list.slice(0, 6)}
      <optgroup label="More">{list.slice(6)}</optgroup>
    </>
  )
}
export function Flag({ code }: { code: string }) {
  return code ? <img alt={code} src={flagURL(code)} className="flag" /> : <MapPin />
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="modal">
        <div className="row between">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SearchBox({
  ready,
  onPick,
  inline = false,
}: {
  ready: boolean
  onPick: (p: Place) => void
  inline?: boolean
}) {
  const [q, set] = useState('')
  const input = useRef<HTMLInputElement>(null)
  function pick(place: Place) {
    if (inline) {
      set('')
      input.current?.focus()
    }
    onPick(place)
  }
  const results = find(q)
  return (
    <>
      <div className="search">
        <Search />
        <input
          ref={input}
          autoFocus={!inline}
          aria-label={inline ? 'Add destination' : 'Find location'}
          autoComplete="off"
          enterKeyHint="go"
          placeholder={inline ? 'Add a destination…' : 'City, island, landmark or lat, lon'}
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && inline) set('')
            if (e.key === 'Enter' && results[0]) {
              e.preventDefault()
              pick(results[0])
            }
          }}
        />
        {inline && (
          <button
            className="add"
            aria-label="Add first match"
            disabled={!results.length}
            onClick={() => pick(results[0])}
          >
            <Plus />
          </button>
        )}
      </div>
      {q && (
        <div className="results">
          {results.map((p, i) => (
            <button key={i} onClick={() => pick(p)}>
              <Flag code={p.code} />
              {p.name}
              <small>{p.country}</small>
            </button>
          ))}
          {!results.length && (
            <p>{ready ? 'No match. Use Edit map to drop a custom pin.' : 'Loading places…'}</p>
          )}
        </div>
      )}
    </>
  )
}
export function Journey({
  ready,
  add,
  drop,
  film,
  selected,
  go,
  change,
  modify,
  open,
}: {
  ready: boolean
  add: (p: Place) => void
  drop: () => void
  film: Film
  selected: number
  go: (i: number) => void
  change: (stops: Stop[], i: number) => void
  modify: (i: number, patch: Partial<Stop>) => void
  open: (type: string) => void
}) {
  const stops = film.trip.stops
  const ref = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(-1)
  useEffect(() => {
    const el = ref.current?.children[selected] as HTMLElement
    if (!el || !ref.current) return
    const r = el.getBoundingClientRect(),
      a = ref.current.getBoundingClientRect()
    if (r.bottom > a.bottom || r.top < a.top) ref.current.scrollTop += r.top - a.top - 60
  }, [selected, film.trip.id])
  function move(a: number, b: number) {
    if (!Number.isInteger(a) || a < 0 || b < 0 || a >= stops.length || b >= stops.length || a === b)
      return
    const list = [...stops],
      item = list.splice(a, 1)[0]
    list.splice(b, 0, item)
    change(
      list.map((p, i) =>
        stops[stops.indexOf(p) - 1] === list[i - 1] ? p : { ...p, points: undefined },
      ),
      b,
    )
  }
  return (
    <>
      <div className="panelhead">
        <div className="row between">
          <h2>
            Journey <small className="count">{stops.length}</small>
          </h2>
          <button className="text clear-all" disabled={!stops.length} onClick={() => open('clear')}>
            <Trash2 />
            Clear all
          </button>
        </div>
        <div className="quick-search">
          <SearchBox key={film.trip.id} ready={ready} onPick={add} inline />
        </div>
        <div className="row between journey-actions">
          <button className="text" onClick={drop}>
            <MapPin />
            Drop pin
          </button>
          <button className="text" onClick={() => open('import')}>
            <Upload />
            Import
          </button>
        </div>
      </div>
      <div className="stops" ref={ref}>
        {stops.map((p, i) => {
          const Icon = icons[p.via]
          return (
            <div
              key={i}
              className={'stop ' + (i === selected ? 'selected ' : '') + (over === i ? 'drop' : '')}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-trip-stop', String(i))
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(i)
              }}
              onDragEnd={() => setOver(-1)}
              onDrop={(e) => {
                e.preventDefault()
                setOver(-1)
                move(parseInt(e.dataTransfer.getData('application/x-trip-stop')), i)
              }}
            >
              {!!i && (
                <div className="travelmode">
                  <span className="modepicker">
                    <Icon />
                    {modes[p.via]}
                    <ChevronDown />
                    <select
                      aria-label={'Travel to ' + p.name}
                      value={p.via}
                      onChange={(e) => {
                        modify(i, { via: e.target.value as Mode, points: undefined })
                        go(i)
                      }}
                    >
                      <TransportOptions />
                    </select>
                  </span>
                  <small>{film.legs[i - 1].km.toLocaleString('en-US')} km</small>
                </div>
              )}
              <div className="place">
                <GripVertical className="grip" />
                <button className="placeMain" onClick={() => go(i)}>
                  <Flag code={p.code} />
                  <span>{p.name}</span>
                </button>
                <div className="shift">
                  <button disabled={!i} aria-label="Move up" onClick={() => move(i, i - 1)}>
                    <ArrowUp />
                  </button>
                  <button
                    disabled={i === stops.length - 1}
                    aria-label="Move down"
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </button>
                </div>
                <button
                  aria-label={'Edit ' + p.name}
                  onClick={() => {
                    go(i)
                    open('stop')
                  }}
                >
                  <Ellipsis />
                </button>
              </div>
            </div>
          )
        })}
        {!stops.length && (
          <div className="empty">
            <Route />
            <h3>Where does it start?</h3>
            <p>Add your first destination or import a trip.</p>
          </div>
        )}
      </div>
      <div className="foot">
        {film.places} places <b>·</b> {film.visits.length}{' '}
        {film.visits.length === 1 ? 'country' : 'countries'} <b>·</b>{' '}
        {film.total.toLocaleString('en-US')} km
      </div>
    </>
  )
}
export function StopDialog({
  p,
  i,
  ready,
  save,
  del,
  dupe,
  draw,
  close,
}: {
  p: Stop
  i: number
  ready: boolean
  save: (s: Stop) => void
  del: () => void
  dupe: () => void
  draw: () => void
  close: () => void
}) {
  const [s, set] = useState(p),
    [search, show] = useState(false),
    [removing, confirm] = useState(false)
  const update = (patch: Partial<Stop>) => set({ ...s, ...patch })
  return (
    <Modal title="Edit destination" close={close}>
      <button className="secondary" onClick={() => show(!search)}>
        <Flag code={s.code} />
        {s.country || 'Map pin'} · Change location
        <Search />
      </button>
      {search && (
        <SearchBox
          ready={ready}
          onPick={(loc) => {
            update({ ...loc, points: undefined })
            show(false)
          }}
        />
      )}
      <label>
        Display name
        <input value={s.name} onChange={(e) => update({ name: e.target.value })} />
      </label>
      <details>
        <summary>Coordinates &amp; country</summary>
        <div className="pair">
          {(['lat', 'lon'] as const).map((k) => (
            <label key={k}>
              {k === 'lat' ? 'Latitude' : 'Longitude'}
              <input
                type="number"
                step="any"
                value={s[k]}
                onChange={(e) => {
                  const max = k === 'lat' ? 90 : 180
                  update({ [k]: Math.min(max, Math.max(-max, +e.target.value)) })
                }}
              />
            </label>
          ))}
        </div>
        <label>
          Country
          <select
            value={s.code}
            onChange={(e) =>
              update({
                code: e.target.value,
                country: countryOptions.find((o) => o.code === e.target.value)?.name || '',
              })
            }
          >
            <option value="">No flag</option>
            {countryOptions.map((o) => (
              <option key={o.code} value={o.code}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </details>
      <div className="pair">
        {i > 0 && (
          <label>
            Arrive by
            <select
              value={s.via}
              onChange={(e) => update({ via: e.target.value as Mode, points: undefined })}
            >
              <TransportOptions />
            </select>
          </label>
        )}
        <label>
          Month
          <input
            type="month"
            value={s.date.slice(0, 7)}
            onChange={(e) => update({ date: e.target.value })}
          />
        </label>
      </div>
      {i > 0 && (
        <>
          <details open={fullControls || undefined}>
            <summary>Route options</summary>{' '}
            <div className="pair">
              <label>
                Path
                <select
                  value={s.style || 'auto'}
                  onChange={(e) => update({ style: e.target.value as Stop['style'], points: undefined })}
                >
                  <option value="auto">Automatic</option>
                  <option value="arc">Curved</option>
                  <option value="direct">Direct</option>
                  <option value="winding">Winding</option>
                </select>
              </label>
              <label>
                Line colour
                <div className="row">
                  <input
                    type="color"
                    value={s.color || '#65c3ff'}
                    onChange={(e) => update({ color: e.target.value })}
                  />
                  <button onClick={() => update({ color: undefined })}>Reset</button>
                </div>
              </label>
            </div>
          </details>{' '}
          <button
            className="text"
            disabled={!s.name.trim()}
            onClick={() => {
              save(s)
              draw()
            }}
          >
            <Route />
            Edit waypoints on map
            <ChevronRight />
          </button>
        </>
      )}
      <div className="row between">
        <button className="secondary" onClick={dupe}>
          <Copy />
          Duplicate
        </button>
        <button className="danger" onClick={() => (removing ? del() : confirm(true))}>
          <Trash2 />
          {removing ? 'Confirm removal' : 'Remove'}
        </button>
        <button className="primary" disabled={!s.name.trim()} onClick={() => save(s)}>
          Save changes
        </button>
      </div>
    </Modal>
  )
}
export function Importer({
  ready,
  submit,
  close,
}: {
  ready: boolean
  submit: (name: string, s: Stop[], settings?: Settings) => void
  close: () => void
}) {
  const [text, set] = useState(''),
    [failure, error] = useState('')
  const parsed = parseTrip(text)
  async function file(f: File) {
    try {
      const raw = await f.text()
      if (!f.name.endsWith('.json')) {
        set(raw)
        return
      }
      const data = importProject(JSON.parse(raw))
      submit(data.name, data.stops, data.settings)
    } catch {
      error('Unable to read this project. Choose a TripReel JSON file.')
    }
  }
  return (
    <Modal title="Import itinerary" close={close}>
      <p>
        Paste one place per line or use the format below. Each mode describes how you arrived. This
        creates a new project.
      </p>
      <textarea
        rows={8}
        value={text}
        onChange={(e) => set(e.target.value)}
        placeholder={
          'TRIP | Winter trip\nSTART | London, United Kingdom\nflight | Rome, Italy | 2026-01-10\ntrain | Florence, Italy | 2026-01\nEND'
        }
      />
      <div className="errors">{failure || parsed.errors.slice(0, 5).map((x) => <p key={x}>{x}</p>)}</div>
      <div className="row between">
        <label className="secondary">
          <Upload />
          Open TXT / JSON
          <input
            type="file"
            accept=".txt,.json"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) file(e.target.files[0])
            }}
          />
        </label>
        <button
          className="primary"
          disabled={!ready || !parsed.stops.length || !!parsed.errors.length}
          onClick={() => submit(parsed.title, parsed.stops)}
        >
          Import {parsed.stops.length} stops
        </button>
      </div>
    </Modal>
  )
}
function Range({
  title,
  v,
  min,
  max,
  update,
}: {
  title: string
  v: number
  min: number
  max: number
  update: (n: number) => void
}) {
  const val = Math.round(v * 100)
  return (
    <label className="range">
      <span className="row between">
        {title}
        <small>{val}%</small>
      </span>
      <input
        type="range"
        value={val}
        min={min}
        max={max}
        style={{
          background:
            'linear-gradient(to right,#5497ff ' + ((val - min) * 100) / (max - min) + '%,#303a49 0)',
        }}
        onChange={(e) => update(+e.target.value / 100)}
      />
    </label>
  )
}
export function Design({ film, update }: { film: Film; update: (v: Partial<Settings>) => void }) {
  const [tab, set] = useState('Style'),
    s = film.trip.settings
  const toggles = {
    vehicles: 'Transport icons',
    labels: 'Place labels',
    distance: 'Distance counters',
    highlight: 'Country highlight',
    flags: 'Flag collection',
    month: 'Month & year',
    stats: 'Closing statistics',
  }
  return (
    <>
      <div className="panelhead">
        <h2>Design</h2>
        <div className="tabs">
          {['Style', 'Camera', 'Overlays'].map((x) => (
            <button key={x} onClick={() => set(x)} className={tab === x ? 'on' : ''}>
              {x}
            </button>
          ))}
        </div>
      </div>
      <div className="design">
        {tab === 'Style' ? (
          <>
            <section>
              <h3>Map style</h3>
              <div className="styles">
                {['Satellite', 'Atlas', 'Midnight'].map((name, i) => (
                  <button
                    key={name}
                    className={s.theme === name ? 'active' : ''}
                    onClick={() => update({ theme: name })}
                  >
                    <span className={'swatch map' + i}>{s.theme === name && <Check />}</span>
                    {name}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3>Route appearance</h3>
              <div className="row between">
                Colour{' '}
                <select value={s.palette} onChange={(e) => update({ palette: e.target.value })}>
                  <option>Spectrum</option>
                  <option>Single</option>
                </select>
              </div>
              {s.palette === 'Single' ? (
                <input
                  type="color"
                  value={s.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
              ) : (
                <div className="spectrum" />
              )}
              <Range
                title="Line width"
                min={30}
                max={220}
                v={s.line}
                update={(line) => update({ line })}
              />
              <Range
                title="Icon size"
                min={40}
                max={190}
                v={s.vehicle}
                update={(vehicle) => update({ vehicle })}
              />
            </section>
            <section>
              <h3>Video format</h3>
              <div className="ratios">
                {Object.keys(ratios).map((x) => (
                  <button
                    key={x}
                    className={s.ratio === x ? 'active' : ''}
                    onClick={() => update({ ratio: x as Settings['ratio'] })}
                  >
                    <i style={{ aspectRatio: x.replace(':', '/') }} />
                    {x}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : tab === 'Camera' ? (
          <>
            <section>
              <h3>Movement</h3>
              <Range title="Zoom" min={50} max={180} v={s.zoom} update={(zoom) => update({ zoom })} />
              <Range
                title="Follow vehicle"
                min={0}
                max={100}
                v={s.follow}
                update={(follow) => update({ follow })}
              />
            </section>
            <section>
              <h3>Framing</h3>
              {(['start', 'end'] as const).map((k) => (
                <label key={k} className="row between">
                  {k === 'start' ? 'Opening' : 'Closing'}
                  <select value={s[k]} onChange={(e) => update({ [k]: e.target.value })}>
                    <option>Globe</option>
                    <option>Location</option>
                  </select>
                </label>
              ))}
            </section>
          </>
        ) : (
          <>
            <section>
              <h3>Map details</h3>
              {(Object.keys(toggles) as Array<keyof typeof toggles>).map((k) => (
                <button
                  role="switch"
                  aria-checked={s[k]}
                  key={k}
                  className="toggle"
                  onClick={() => update({ [k]: !s[k] })}
                >
                  {toggles[k]}
                  <i />
                </button>
              ))}
            </section>
            <section>
              <h3>Titles</h3>
              <label>
                Opening
                <input value={s.intro} onChange={(e) => update({ intro: e.target.value })} />
              </label>
              <label>
                Closing
                <input
                  value={s.outro}
                  placeholder="Use opening title"
                  onChange={(e) => update({ outro: e.target.value })}
                />
              </label>
            </section>
          </>
        )}
        <section>
          <h3>Timing</h3>
          <label className="row between">
            Pacing
            <select
              value={s.pace}
              onChange={(e) => update({ pace: e.target.value as Settings['pace'], seconds: 0 })}
            >
              {presets.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <div className="row between">
            Duration{' '}
            <button
              className="text"
              onClick={() => update({ seconds: s.seconds ? 0 : Math.round(film.duration) })}
            >
              {s.seconds ? 'Use auto' : 'Custom'}
            </button>
          </div>
          {s.seconds ? (
            <input
              key={film.trip.id}
              type="number"
              aria-label="Seconds"
              min={1}
              max={3600}
              defaultValue={s.seconds}
              onBlur={(e) => {
                const seconds = Math.min(3600, Math.max(1, +e.target.value))
                e.target.value = String(seconds)
                update({ seconds })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          ) : (
            <small>Automatic · {clock(film.duration)}</small>
          )}
        </section>
      </div>
    </>
  )
}
