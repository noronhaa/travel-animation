import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  Flag as FlagIcon,
  CalendarDays,
  ChartNoAxesColumn,
  TriangleAlert,
  Check,
} from 'lucide-react'
import type { Film, Settings } from './engine'
import { formatTime } from './simple'

export const fullControls = import.meta.env.VITE_FULL_CONTROLS === 'true'

function Toggle({
  name,
  value,
  set,
  icon,
}: {
  name: string
  value: boolean
  set: (v: boolean) => void
  icon?: ReactNode
}) {
  return (
    <button
      type="button"
      className="toggle"
      role="switch"
      aria-checked={value}
      onClick={() => set(!value)}
    >
      <span className="row">
        {icon}
        {name}
      </span>
      <i />
    </button>
  )
}
const formats = [
  ['9:16', 'Portrait'],
  ['16:9', 'Landscape'],
  ['1:1', 'Square'],
] as const
const durations = [0, 30, 45, 60, 90]
export function VideoSettings({ film, update }: { film: Film; update: (v: Partial<Settings>) => void }) {
  const s = film.trip.settings
  const [custom, showCustom] = useState(false)
  const customActive = (custom && s.seconds > 0) || !durations.includes(s.seconds)
  const short = film.duration < film.legs.length * 0.46 + 2 && !!film.legs.length
  return (
    <div className="design simple-settings">
      <h2>Video settings</h2>
      <section>
        <h3>Format</h3>
        <div className="format-grid">
          {formats.map(([ratio, title]) => (
            <button key={ratio} aria-pressed={s.ratio === ratio} onClick={() => update({ ratio })}>
              <span>
                <i style={{ aspectRatio: ratio.replace(':', '/') }} />
              </span>
              {title}
              <small>{ratio}</small>
            </button>
          ))}
        </div>
        {s.ratio === '4:5' && <small>Using 4:5 · Feed</small>}
      </section>
      <section>
        <div className="row between">
          <h3>Video length</h3>
          <small>{formatTime(film.duration)}</small>
        </div>
        <div className="duration-grid">
          {durations.map((d) => (
            <button
              key={d}
              aria-pressed={!customActive && s.seconds === d}
              onClick={() => {
                showCustom(false)
                update({ seconds: d })
              }}
            >
              {d ? d + 's' : 'Auto'}
            </button>
          ))}
          <button
            aria-pressed={customActive}
            onClick={() => {
              if (!customActive) {
                showCustom(true)
                update({ seconds: s.seconds || Math.max(1, Math.round(film.duration)) })
              }
            }}
          >
            Custom
          </button>
        </div>
        {customActive && (
          <label className="row between">
            Seconds
            <input
              key={s.seconds + '-' + film.trip.id}
              type="number"
              inputMode="numeric"
              min="1"
              max="3600"
              defaultValue={s.seconds}
              onBlur={(e) => {
                const seconds = Math.max(
                  1,
                  Math.min(3600, Math.round(Number(e.target.value) || s.seconds)),
                )
                e.target.value = String(seconds)
                if (seconds !== s.seconds) update({ seconds })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        )}
        {short && (
          <p className="pace-warning" role="status">
            <TriangleAlert />
            Some stops may pass too quickly to read. Try a longer video.
          </p>
        )}
      </section>
      <section>
        <label className="video-title">
          Title
          <input
            value={s.intro}
            placeholder="Optional trip title"
            onChange={(e) => update({ intro: e.target.value })}
          />
        </label>
        <div className="switches">
          <Toggle
            name="Collect flags"
            value={s.flags}
            set={(flags) => update({ flags })}
            icon={<FlagIcon />}
          />
          {film.trip.stops.some((p) => p.date) && (
            <Toggle
              name="Show dates"
              value={s.month}
              set={(month) => update({ month })}
              icon={<CalendarDays />}
            />
          )}
          <Toggle
            name="Trip summary"
            value={s.stats}
            set={(stats) => update({ stats })}
            icon={<ChartNoAxesColumn />}
          />
        </div>
      </section>
      <details className="advanced">
        <summary>
          Advanced settings
          <ChevronDown />
        </summary>
        <label className="row between">
          Route colour
          <select value={s.palette} onChange={(e) => update({ palette: e.target.value })}>
            <option>Spectrum</option>
            <option>Single</option>
          </select>
        </label>
        {s.palette === 'Single' && (
          <input
            aria-label="Route colour picker"
            type="color"
            value={s.color}
            onChange={(e) => update({ color: e.target.value })}
          />
        )}
        <label className="row between">
          Aspect ratio
          <select
            value={s.ratio}
            onChange={(e) => update({ ratio: e.target.value as Settings['ratio'] })}
          >
            {[...formats, ['4:5', 'Feed']].map(([ratio, title]) => (
              <option key={ratio} value={ratio}>
                {title} · {ratio}
              </option>
            ))}
          </select>
        </label>
        <Toggle name="Show distances" value={s.distance} set={(distance) => update({ distance })} />
        <Toggle
          name="Highlight countries"
          value={s.highlight}
          set={(highlight) => update({ highlight })}
        />
        <Toggle
          name="Globe intro"
          value={s.start === 'Globe'}
          set={(v) => update({ start: v ? 'Globe' : 'Location' })}
        />
        <Toggle
          name="Globe outro"
          value={s.end === 'Globe'}
          set={(v) => update({ end: v ? 'Globe' : 'Location' })}
        />
      </details>
    </div>
  )
}
export function Quality({
  size,
  fps,
  res,
  rate,
}: {
  size: number
  fps: number
  res: (n: number) => void
  rate: (n: number) => void
}) {
  return (
    <>
      <h3>Quality</h3>
      <div className="quality pair">
        {[30, 60].map((n) => (
          <button
            key={n}
            aria-label={n === 30 ? 'Standard' : 'High'}
            aria-pressed={fps === n}
            onClick={() => rate(n)}
          >
            <span>
              {n === 30 ? 'Standard' : 'High'}
              <small>
                {size}p · {n} fps
              </small>
            </span>
            {fps === n && <Check />}
          </button>
        ))}
      </div>
      <details className="advanced">
        <summary>
          Advanced settings
          <ChevronDown />
        </summary>
        <label className="row between">
          Resolution
          <select value={size} onChange={(e) => res(+e.target.value)}>
            <option value="1080">1080p Full HD</option>
            <option value="720">720p HD</option>
          </select>
        </label>
      </details>
    </>
  )
}
