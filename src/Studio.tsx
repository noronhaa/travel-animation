import { useState, useRef, useEffect, type PointerEvent as PE } from 'react'
import { ZoomIn, ZoomOut, LocateFixed, MapPinPlus, Undo2, Route, Trash2 } from 'lucide-react'
import { type Film, type Geo, clamp, vec, geo, dot, ratios } from './engine'
import { draw, projection, preload, type View } from './draw'
import type { Atlas } from './atlas'
import { dimensions } from './export'
import { nearest } from './places'
type Props = {
  pinRequest: number
  film: Film
  time: number
  edit: boolean
  selected: number
  atlas: Atlas
  busy: boolean
  onSelect: (i: number) => void
  onPoint: (p: Geo, index: number) => void
  onAdd: (p: ReturnType<typeof nearest>) => void
  onClear: (all: boolean) => void
}
export function Studio({
  pinRequest,
  film,
  time,
  edit,
  selected,
  atlas,
  busy,
  onSelect,
  onPoint,
  onAdd,
  onClear,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<View>({ p: film.overview, r: 0.45, selected, drawing: false })
  const [pin, setPin] = useState(false)
  const [rev, redraw] = useState(0)
  const { stops, settings: s } = film.trip
  const current = stops[selected],
    leg = film.legs[selected - 1]
  const [w, h] = dimensions(s.ratio, Math.min(810, Math.round(1350 / Math.max(1, 1 / ratios[s.ratio]))))
  const cw = edit ? 1440 : w,
    ch = edit ? 1080 : h
  const focus = () => {
    const start = leg?.path[80] || (current ? vec(current) : film.overview)
    setView({ p: start, r: leg ? Math.min(110, 0.73 * leg.radius) : 0.46, selected, drawing: false })
    setPin(false)
  }
  useEffect(() => {
    if (edit) focus()
  }, [edit, selected, film.trip.id, current?.lat, current?.lon])
  useEffect(() => {
    if (pinRequest) {
      setPin(true)
      setView((v) => ({ ...v, drawing: false }))
    }
  }, [pinRequest])
  useEffect(() => {
    let alive = true
    preload(film).then(() => {
      if (alive) redraw((n) => n + 1)
    })
    return () => {
      alive = false
    }
  }, [film])
  useEffect(() => {
    atlas.dirty = () => redraw((n) => n + 1)
    return () => {
      atlas.dirty = () => {}
    }
  }, [atlas])
  useEffect(() => {
    if (!busy && ref.current)
      void draw(atlas, ref.current, film, time, edit ? { ...view, selected } : undefined)
  }, [film, time, busy, view, rev, edit, selected, atlas])
  const zoom = (f: number) => setView((prev) => ({ ...prev, r: clamp(prev.r * f, 0.32, 2000) }))
  useEffect(() => {
    const c = ref.current!
    const wheel = (e: WheelEvent) => {
      if (edit) {
        e.preventDefault()
        zoom(Math.exp(-0.0016 * e.deltaY))
      }
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [edit])
  const drag = useRef<{ x: number; y: number; start: Geo; point: number; moved: boolean } | null>(null)
  const coords = (e: PE<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - box.left) * cw) / box.width, ((e.clientY - box.top) * ch) / box.height]
  }
  const fingers = useRef(new Map<number, [number, number]>())
  function pointer(e: PE<HTMLCanvasElement>) {
    const touches = fingers.current
    if (e.type === 'pointerup' || e.type === 'pointercancel') touches.delete(e.pointerId)
    if (e.type === 'pointercancel') {
      drag.current = null
      return
    }
    if (!edit) return
    if (e.pointerType === 'touch' && (e.type === 'pointerdown' || touches.has(e.pointerId))) {
      if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
      const span = () => {
        const [a, b] = Array.from(touches.values())
        return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0
      }
      const before = span()
      touches.set(e.pointerId, [e.clientX, e.clientY])
      if (touches.size >= 2) {
        drag.current = null
        const after = span()
        if (before && after) zoom(after / before)
        return
      }
    }
    const [x, y] = coords(e)
    const { xy, inverse, R } = projection(view.p, view.r, cw, ch, true)
    const close = (p: Geo) => {
      const [a, b] = xy(vec(p))
      return dot(vec(p), view.p) > 0 && Math.hypot(x - a, y - b) < 28
    }
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = {
        x,
        y,
        start: geo(view.p),
        point: current?.points?.findIndex(close) ?? -1,
        moved: false,
      }
      return
    }
    const d = drag.current
    if (!d) return
    const location = inverse(x, y)
    if (e.type === 'pointermove') {
      const dx = x - d.x,
        dy = y - d.y
      if (Math.hypot(dx, dy) < 5 && !d.moved) return
      d.moved = true
      if (d.point >= 0) {
        if (location) onPoint(location, d.point)
        return
      }
      const lat = clamp(d.start.lat + (dy / R) * 57.3, -89.5, 89.5),
        lon = d.start.lon - ((dx / R) * 57.3) / Math.max(0.1, Math.cos((lat * Math.PI) / 180))
      setView({ ...view, p: vec({ lat, lon }) })
      return
    }
    drag.current = null
    if (d.moved || !location) return
    if (pin) {
      onAdd(nearest(location))
      setPin(false)
    } else if (view.drawing && leg) onPoint(location, -1)
    else {
      const i = stops.findIndex(close)
      if (i >= 0) onSelect(i)
    }
  }
  return (
    <div className={'stage ' + (edit ? 'editing' : '')}>
      <canvas
        aria-label={edit ? 'Interactive globe' : 'Video preview'}
        ref={ref}
        width={cw}
        height={ch}
        style={{
          aspectRatio: cw / ch,
          cursor: edit ? (pin || view.drawing ? 'crosshair' : 'grab') : 'default',
        }}
        onPointerDown={pointer}
        onPointerMove={pointer}
        onPointerUp={pointer}
        onPointerCancel={pointer}
      />
      {edit && (
        <>
          <div className="zoom tools">
            <button title="Zoom in" onClick={() => zoom(1.5)}>
              <ZoomIn />
            </button>
            <button title="Zoom out" onClick={() => zoom(1 / 1.5)}>
              <ZoomOut />
            </button>
            <button title="Focus selected leg" onClick={focus}>
              <LocateFixed />
            </button>
          </div>
          <div className="maptools tools">
            <button
              className={pin ? 'on' : ''}
              onClick={() => {
                setPin(!pin)
                setView({ ...view, drawing: false })
              }}
            >
              <MapPinPlus /> Drop pin
            </button>
            {leg && (
              <button
                className={view.drawing ? 'on' : ''}
                onClick={() => {
                  setPin(false)
                  setView({ ...view, drawing: !view.drawing })
                }}
              >
                <Route /> Waypoints
              </button>
            )}
            {!!current?.points?.length && (
              <>
                <button title="Remove last waypoint" onClick={() => onClear(false)}>
                  <Undo2 />
                </button>
                <button title="Clear waypoints" onClick={() => onClear(true)}>
                  <Trash2 />
                </button>
              </>
            )}
          </div>
          <div className="maphint">
            {pin
              ? 'Tap to place a destination'
              : view.drawing
                ? 'Tap to add waypoints · Drag to adjust'
                : 'Drag to rotate · Pinch or scroll to zoom · Select a pin'}
          </div>
        </>
      )}
    </div>
  )
}
