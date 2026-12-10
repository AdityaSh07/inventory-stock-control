// How numbers and dates are shown. Times are always shown in India Standard Time, the same time
// zone the server uses for "today" and "this week" (app_timezone in backend/app/config.py).

export const APP_TIME_ZONE = 'Asia/Kolkata'

const numberFormat = new Intl.NumberFormat('en-IN')
export function formatNumber(value) {
  return numberFormat.format(value)
}

// "1,250 pcs"
export function formatQuantity(value, unit) {
  return unit ? `${formatNumber(value)} ${unit}` : formatNumber(value)
}

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: APP_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
// "10 Dec 2026, 3:45 pm"
export function formatDateTime(iso) {
  return dateTimeFormat.format(new Date(iso))
}

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: APP_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
// "10 Dec 2026"
export function formatDate(iso) {
  return dateFormat.format(new Date(iso))
}

// The dashboard's week_start is a calendar date such as "2026-12-07" (already in IST), so it is
// read as a plain date, without converting time zones. Gives "7 Dec".
const weekFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' })
export function formatWeek(dateString) {
  return weekFormat.format(new Date(`${dateString}T00:00:00Z`))
}

const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const STEPS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]
// "3 hours ago", "yesterday", "just now"
export function formatRelative(iso) {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) {
      return relativeFormat.format(Math.round(seconds / size), unit)
    }
  }
  return 'just now'
}

// "Ravi Kumar" -> "RK", for avatars
export function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
