import { defaults, type Trip, type Settings } from './engine.ts'

// Derive display settings without rewriting stored projects or exported JSON.
export function simpleTrip(trip: Trip): Trip {
  const s = trip.settings
  const legs = Math.max(1, trip.stops.length - 1)
  const budget = s.seconds / legs
  const pace: Settings['pace'] = !s.seconds
    ? legs < 12
      ? 'Original'
      : legs < 40
        ? 'Cinematic'
        : 'Social'
    : budget < 0.62
      ? 'Fast'
      : budget < 0.84
        ? 'Social'
        : budget < 1.13
          ? 'Cinematic'
          : 'Original'
  return {
    ...trip,
    settings: {
      ...s,
      pace,
      theme: 'Satellite',
      labels: true,
      vehicles: true,
      vehicle: defaults.vehicle,
      line: defaults.line,
      zoom: defaults.zoom,
      follow: defaults.follow,
      outro: '',
    },
  }
}
export const formatTime = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
