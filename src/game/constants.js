export const LANES = [-2.15, 0, 2.15]
export const DAILY_GOAL = 3000
export const WEEKLY_GOAL = 15000
export const SAVE_KEY = 'stride-track-v1'

export const TITLES = [
  'Warmup',
  'Jogger',
  'Strider',
  'Pacer',
  'Sprinter',
  'Dasher',
  'Racer',
  'Olympian',
  'Phantom',
  'Legend',
]

export const KITS = [
  { name: 'Tide', jersey: '#2fe0c5', accent: '#ff4d7a', skin: '#e7b08a', level: 1 },
  { name: 'Ember', jersey: '#ff6a3d', accent: '#ffc857', skin: '#e7b08a', level: 3 },
  { name: 'Volt', jersey: '#d6ff4a', accent: '#1bd1b4', skin: '#e7b08a', level: 5 },
  { name: 'Royal', jersey: '#7aa2ff', accent: '#ff4d8d', skin: '#e7b08a', level: 8 },
  { name: 'Phantom', jersey: '#f4f1ea', accent: '#c084fc', skin: '#e7b08a', level: 12 },
]

export function levelFromXp(xp) {
  let level = 1
  let spent = 0
  let next = 100
  const safe = Math.max(0, xp | 0)
  while (safe >= spent + next && level < 99) {
    spent += next
    level += 1
    next = 100 + (level - 1) * 60
  }
  const title = TITLES[Math.min(level, TITLES.length) - 1]
  return { level, title, into: safe - spent, next }
}

export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function yesterdayKey() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return dayKey(d)
}

export function formatDistance(meters) {
  const m = Math.max(0, meters)
  if (m < 1000) return `${Math.floor(m)} m`
  return `${(m / 1000).toFixed(2)} km`
}

export function estimateCalories(meters) {
  return Math.round((Math.max(0, meters) / 1000) * 72)
}

export const INDOOR_PACES = [
  { label: '8:00', mps: 1000 / 480 },
  { label: '6:30', mps: 1000 / 390 },
  { label: '5:30', mps: 1000 / 330 },
  { label: '4:30', mps: 1000 / 270 },
]

export function formatPace(mps) {
  if (!(mps > 0.45)) return "–'––"
  const secPerKm = 1000 / mps
  if (secPerKm > 30 * 60) return "–'––"
  const min = Math.floor(secPerKm / 60)
  const sec = Math.floor(secPerKm % 60)
  return `${min}:${String(sec).padStart(2, '0')}`
}

export function runTitle(when) {
  const hour = new Date(when).getHours()
  const part = hour < 5 ? 'Night' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
  return `${part} Run`
}

export function relativeWhen(when) {
  const date = new Date(when)
  const key = dayKey(date)
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (key === dayKey()) return `Today at ${time}`
  if (key === yesterdayKey()) return `Yesterday at ${time}`
  const day = date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  return `${day} at ${time}`
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export function haversine(a, b) {
  const R = 6371000
  const p1 = (a.lat * Math.PI) / 180
  const p2 = (b.lat * Math.PI) / 180
  const dp = ((b.lat - a.lat) * Math.PI) / 180
  const dl = ((b.lng - a.lng) * Math.PI) / 180
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const ACHIEVEMENTS = [
  { id: 'first', name: 'First Stride', desc: 'Finish a tracked run', test: (_r, p) => p.runs.length >= 1 },
  { id: 'k1', name: 'Kilometer', desc: 'Track a 1 km run', test: (r) => r.distance >= 1000 },
  { id: 'k5', name: 'Five K', desc: 'Track a 5 km run', test: (r) => r.distance >= 5000 },
  { id: 'long', name: 'Long Outing', desc: 'Stay out for 30 minutes', test: (r) => r.elapsed >= 1800 },
  { id: 'streak3', name: 'Habit', desc: 'Hold a 3 day streak', test: (_r, p) => p.streak >= 3 },
  { id: 'level5', name: 'Pacer', desc: 'Reach level 5', test: (_r, p) => levelFromXp(p.xp).level >= 5 },
  { id: 'daily', name: 'Showed Up', desc: 'Finish the daily distance', test: (_r, p) => p.dailyClaimed },
]
