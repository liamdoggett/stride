import {
  ACHIEVEMENTS,
  DAILY_GOAL,
  KITS,
  SAVE_KEY,
  dayKey,
  formatDistance,
  haversine,
  levelFromXp,
  runTitle as titleFor,
  yesterdayKey,
} from './constants.js'

let version = 0
const listeners = new Set()
let watchId = null

function blankProfile() {
  return { name: '', handle: '', bio: '', city: '', photo: '', joined: 0 }
}

function blankRun() {
  return {
    status: 'ready',
    time: 0,
    z: 0,
    x: 0,
    lane: 0,
    y: 0,
    vy: 0,
    sliding: false,
    slideT: 0,
    slideBlend: 0,
    phase: 0,
    fall: 0,
    shield: false,
    invulnT: 0,
    distance: 0,
    elapsed: 0,
    speed: 0,
    liveSpeed: 0,
    accuracy: null,
    gpsState: 'idle',
    gpsError: '',
    points: [],
    splits: [],
    nextSplit: 1000,
    missions: [],
    settled: false,
    gained: 0,
    record: false,
    levelUp: null,
    dailyBonus: false,
    newAchievements: [],
    rewardParts: null,
    mode: 'gps',
    indoorMps: 1000 / 390,
    laps: [],
    elevation: 0,
  }
}

export const game = {
  ...blankRun(),
  xp: 0,
  best: 0,
  bestPace: 0,
  totalDistance: 0,
  streak: 0,
  lastDay: '',
  todayDistance: 0,
  dailyClaimed: false,
  achievements: {},
  runs: [],
  kit: 0,
  questsDay: '',
  questClaims: {},
  profile: blankProfile(),
  mode: 'gps',
  indoorMps: 1000 / 390,
  screen: 'feed',
  selected: null,
}

function emit() {
  version += 1
  listeners.forEach((fn) => fn())
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getSnapshot() {
  return version
}

function save() {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        xp: game.xp,
        best: game.best,
        bestPace: game.bestPace,
        totalDistance: game.totalDistance,
        streak: game.streak,
        lastDay: game.lastDay,
        todayDistance: game.todayDistance,
        dailyClaimed: game.dailyClaimed,
        achievements: game.achievements,
        runs: game.runs,
        kit: game.kit,
        questsDay: game.questsDay,
        questClaims: game.questClaims,
        profile: game.profile,
      }),
    )
  } catch {
    /* private mode or a full disk */
  }
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return
    const data = JSON.parse(raw)
    if (typeof data.xp === 'number') game.xp = data.xp
    if (typeof data.best === 'number') game.best = data.best
    if (typeof data.bestPace === 'number') game.bestPace = data.bestPace
    if (typeof data.totalDistance === 'number') game.totalDistance = data.totalDistance
    if (typeof data.streak === 'number') game.streak = data.streak
    if (typeof data.lastDay === 'string') game.lastDay = data.lastDay
    if (typeof data.todayDistance === 'number') game.todayDistance = data.todayDistance
    if (typeof data.dailyClaimed === 'boolean') game.dailyClaimed = data.dailyClaimed
    if (data.achievements && typeof data.achievements === 'object') game.achievements = data.achievements
    if (Array.isArray(data.runs)) game.runs = data.runs.slice(0, 12)
    if (typeof data.kit === 'number') game.kit = data.kit
    if (typeof data.questsDay === 'string') game.questsDay = data.questsDay
    if (data.questClaims && typeof data.questClaims === 'object') game.questClaims = data.questClaims
    if (data.profile && typeof data.profile === 'object') {
      const saved = data.profile
      game.profile = {
        name: clip(saved.name, 40),
        handle: clipHandle(saved.handle),
        bio: clip(saved.bio, 160),
        city: clip(saved.city, 48),
        photo: typeof saved.photo === 'string' && saved.photo.startsWith('data:image/') ? saved.photo : '',
        joined: typeof saved.joined === 'number' ? saved.joined : 0,
      }
    }
  } catch {
    /* ignore broken saves */
  }
  if (game.lastDay !== dayKey()) {
    game.todayDistance = 0
    game.dailyClaimed = false
  }
  const logged = game.runs.reduce((sum, run) => sum + (run.distance || 0), 0)
  if (game.totalDistance < logged) game.totalDistance = logged
  const todayKey = dayKey()
  const todayLogged = game.runs.reduce((sum, run) => {
    return dayKey(new Date(run.when)) === todayKey ? sum + (run.distance || 0) : sum
  }, 0)
  if (game.lastDay === todayKey && game.todayDistance < todayLogged) game.todayDistance = todayLogged
  if (game.questsDay !== todayKey) {
    game.questsDay = todayKey
    game.questClaims = {}
    for (const quest of dailyQuests()) {
      if (quest.progress >= quest.goal) game.questClaims[quest.id] = true
    }
  }
}

load()

export function weekDistance() {
  const cutoff = Date.now() - 7 * 86400000
  return game.runs.filter((run) => run.when >= cutoff).reduce((sum, run) => sum + run.distance, 0)
}

export function averagePace() {
  if (game.distance < 20 || game.elapsed < 5) return 0
  return game.distance / game.elapsed
}

function todayActivity() {
  const key = dayKey()
  const runs = game.runs.filter((run) => dayKey(new Date(run.when)) === key)
  const logged = runs.reduce((sum, run) => sum + (run.distance || 0), 0)
  let distance = Math.max(game.todayDistance, logged)
  let elapsed = runs.reduce((sum, run) => sum + (run.elapsed || 0), 0)
  const live = game.status === 'tracking' || game.status === 'paused'
  if (live) {
    distance += game.distance
    elapsed += game.elapsed
  }
  return { count: runs.length, distance, elapsed }
}

export function streakMultiplier() {
  return 1 + Math.min(0.5, Math.max(0, game.streak - 1) * 0.1)
}

export function dailyQuests() {
  const rank = levelFromXp(game.xp).level
  const distGoal = rank < 3 ? 1000 : rank < 7 ? 3000 : 5000
  const minutes = rank < 3 ? 10 : rank < 7 ? 20 : 40
  const stats = todayActivity()
  const claims = game.questsDay === dayKey() ? game.questClaims : {}
  return [
    {
      id: 'show',
      label: 'Finish a run',
      xp: 30,
      progress: Math.min(1, stats.count),
      goal: 1,
      kind: 'count',
      claimed: Boolean(claims.show),
    },
    {
      id: 'dist',
      label: `Cover ${formatDistance(distGoal)}`,
      xp: 50,
      progress: Math.min(distGoal, stats.distance),
      goal: distGoal,
      kind: 'distance',
      claimed: Boolean(claims.dist),
    },
    {
      id: 'time',
      label: `Stay out ${minutes} min`,
      xp: 40,
      progress: Math.min(minutes * 60, stats.elapsed),
      goal: minutes * 60,
      kind: 'time',
      claimed: Boolean(claims.time),
    },
  ]
}

function ensureQuestDay() {
  const today = dayKey()
  if (game.questsDay === today) return
  game.questsDay = today
  game.questClaims = {}
}

function recentSpeed(now) {
  const window = game.points.filter((point) => now - point.t < 15000)
  if (window.length < 2) return 0
  let dist = 0
  for (let i = 1; i < window.length; i++) dist += haversine(window[i - 1], window[i])
  const dt = (window[window.length - 1].t - window[0].t) / 1000
  if (dt < 2) return 0
  return dist / dt
}

export function ingestFix(pos) {
  if (game.status !== 'tracking' && game.status !== 'paused') return
  const coords = pos.coords || pos
  const point = {
    lat: coords.latitude,
    lng: coords.longitude,
    accuracy: coords.accuracy ?? 99,
    t: pos.timestamp || Date.now(),
    alt: Number.isFinite(coords.altitude) ? coords.altitude : null,
  }
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return
  game.accuracy = point.accuracy
  if (point.accuracy > 45) {
    game.gpsState = 'weak'
    emit()
    return
  }
  game.gpsState = 'live'
  game.gpsError = ''
  const last = game.points[game.points.length - 1]
  if (!last) {
    game.points.push(point)
    emit()
    return
  }
  const dt = (point.t - last.t) / 1000
  if (dt < 0.8) return
  const step = haversine(last, point)
  const implied = step / dt
  if (step < 0.8 || implied > 8.5) {
    emit()
    return
  }
  const prev = game.points[game.points.length - 1]
  game.points.push(point)
  if (game.points.length > 800) game.points.splice(0, game.points.length - 800)
  if (game.status === 'tracking') {
    addDistance(step)
    if (prev && Number.isFinite(prev.alt) && Number.isFinite(point.alt) && point.alt - prev.alt > 0.5) {
      game.elevation += point.alt - prev.alt
    }
    game.liveSpeed = recentSpeed(point.t)
  }
  emit()
}

function addDistance(step) {
  game.distance += step
  while (game.distance >= game.nextSplit) {
    const previous = game.splits.length ? game.splits[game.splits.length - 1].time : 0
    game.splits.push({
      km: game.nextSplit / 1000,
      time: game.elapsed,
      split: game.elapsed - previous,
    })
    game.nextSplit += 1000
  }
}

function onGpsError(error) {
  if (game.points.length > 0) {
    game.gpsState = 'weak'
    emit()
    return
  }
  if (error?.code === 1) {
    game.gpsState = 'denied'
    game.gpsError = 'Location is blocked. Allow it for this site, then start again.'
  } else {
    game.gpsState = 'unavailable'
    game.gpsError = 'No GPS fix yet. Step outside or turn location on.'
  }
  emit()
}

function stopWatch() {
  if (watchId != null && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchId)
    watchId = null
  }
}

export function chooseMode(mode) {
  if (game.status !== 'ready') return
  game.mode = mode === 'indoor' ? 'indoor' : 'gps'
  emit()
}

export function setIndoorPace(mps) {
  if (!(mps > 0.8 && mps < 6)) return
  game.indoorMps = mps
  emit()
}

export function switchToIndoor() {
  if (game.status !== 'tracking' && game.status !== 'paused') return
  stopWatch()
  game.mode = 'indoor'
  game.gpsState = 'indoor'
  game.gpsError = ''
  if (!(game.indoorMps > 0)) game.indoorMps = 1000 / 390
  emit()
}

export function startTracking() {
  const mode = game.mode === 'indoor' ? 'indoor' : 'gps'
  const indoorMps = game.indoorMps || 1000 / 390
  const profile = profileFields()
  Object.assign(game, blankRun(), profile)
  game.mode = mode
  game.indoorMps = indoorMps
  game.screen = 'record'
  game.status = 'tracking'
  game.gpsState = mode === 'indoor' ? 'indoor' : 'searching'
  stopWatch()
  if (mode === 'indoor') {
    emit()
    return
  }
  if (!navigator.geolocation) {
    game.gpsState = 'unavailable'
    game.gpsError = 'This browser cannot read your location.'
    emit()
    return
  }
  watchId = navigator.geolocation.watchPosition(ingestFix, onGpsError, {
    enableHighAccuracy: true,
    maximumAge: 2000,
    timeout: 20000,
  })
  emit()
}

export function togglePause() {
  if (game.status === 'tracking') {
    game.status = 'paused'
    game.liveSpeed = 0
    emit()
    return
  }
  if (game.status === 'paused') {
    game.status = 'tracking'
    emit()
  }
}

export function finishRun() {
  if (game.settled || (game.status !== 'tracking' && game.status !== 'paused')) return
  stopWatch()
  game.settled = true
  game.status = 'summary'
  game.liveSpeed = 0
  const before = levelFromXp(game.xp)
  const meters = Math.round(game.distance)
  const counted = meters >= 100
  const pace = averagePace()
  const parts = { distance: 0, streak: 0, multiplier: 1, quests: [], daily: 0 }
  game.dailyBonus = false
  if (counted) {
    stampStreak()
    game.todayDistance += meters
    game.totalDistance += meters
    if (meters > game.best) {
      game.record = true
      game.best = meters
    }
    if (game.distance >= 1000 && pace > 0.8 && (game.bestPace === 0 || pace > game.bestPace)) {
      game.bestPace = pace
    }
    const base = Math.round(meters * 0.12)
    parts.distance = base
    parts.multiplier = streakMultiplier()
    parts.streak = Math.round(base * (parts.multiplier - 1))
  }
  if (counted) {
    const when = Date.now()
    game.runs.unshift({
      id: when,
      title: titleFor(when),
      distance: meters,
      elapsed: Math.round(game.elapsed),
      pace,
      when,
      elevation: Math.round(game.elevation),
      kudos: false,
      mode: game.mode,
      splits: game.splits.slice(0, 40),
      laps: game.laps.slice(0, 40),
      route: compactRoute(game.points),
    })
    game.runs = game.runs.slice(0, 12)
    ensureQuestDay()
    for (const quest of dailyQuests()) {
      if (!quest.claimed && quest.progress >= quest.goal) {
        game.questClaims[quest.id] = true
        parts.quests.push({ id: quest.id, label: quest.label, xp: quest.xp })
      }
    }
    if (!game.dailyClaimed && game.todayDistance >= DAILY_GOAL) {
      game.dailyClaimed = true
      game.dailyBonus = true
      parts.daily = 80
    }
  }
  const gained =
    parts.distance +
    parts.streak +
    parts.daily +
    parts.quests.reduce((sum, quest) => sum + quest.xp, 0)
  game.rewardParts = parts
  game.gained = gained
  game.xp += gained
  const after = levelFromXp(game.xp)
  game.levelUp = after.level > before.level ? after : null
  const snapshot = { distance: game.distance, elapsed: game.elapsed }
  game.newAchievements = []
  for (const achievement of ACHIEVEMENTS) {
    if (game.achievements[achievement.id]) continue
    if (achievement.test(snapshot, game)) {
      game.achievements[achievement.id] = true
      game.newAchievements.push(achievement)
    }
  }
  save()
  emit()
}

export function discardRun() {
  stopWatch()
  const profile = profileFields()
  Object.assign(game, blankRun(), profile)
  game.status = 'ready'
  game.screen = 'record'
  emit()
}

export function goReady() {
  stopWatch()
  game.status = 'ready'
  game.gpsError = ''
  game.screen = 'feed'
  emit()
}

export function setScreen(screen) {
  if (screen !== 'feed' && screen !== 'record' && screen !== 'you' && screen !== 'activity') return
  if ((game.status === 'tracking' || game.status === 'paused') && screen === 'activity') return
  if (game.status === 'summary') game.status = 'ready'
  game.screen = screen
  emit()
}

export function openActivity(id) {
  game.selected = id
  game.screen = 'activity'
  emit()
}

export function toggleKudo(id) {
  const run = game.runs.find((item) => item.id === id || item.when === id)
  if (!run) return
  run.kudos = !run.kudos
  save()
  emit()
}

export function addLap() {
  if (game.status !== 'tracking') return
  const previous = game.laps[game.laps.length - 1]
  const prevDist = previous ? previous.distance : 0
  const prevTime = previous ? previous.time : 0
  if (game.distance - prevDist < 30 && game.elapsed - prevTime < 15) return
  game.laps.push({
    n: game.laps.length + 1,
    distance: game.distance,
    time: game.elapsed,
    splitDist: game.distance - prevDist,
    splitTime: game.elapsed - prevTime,
  })
  emit()
}

function clip(value, max) {
  return String(value || '').trim().slice(0, max)
}

function clipHandle(value) {
  return String(value || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .slice(0, 20)
}

export function updateProfile(next) {
  const name = clip(next.name, 40)
  if (!name) return false
  const handle = clipHandle(next.handle) || clipHandle(name)
  game.profile = {
    name,
    handle,
    bio: clip(next.bio, 160),
    city: clip(next.city, 48),
    photo: typeof next.photo === 'string' && next.photo.startsWith('data:image/') ? next.photo : '',
    joined: game.profile.joined || Date.now(),
  }
  save()
  emit()
  return true
}

export function setKit(index) {
  const kit = KITS[index]
  if (!kit) return
  if (levelFromXp(game.xp).level < kit.level) return
  game.kit = index
  save()
  emit()
}

function profileFields() {
  return {
    xp: game.xp,
    best: game.best,
    bestPace: game.bestPace,
    totalDistance: game.totalDistance,
    streak: game.streak,
    lastDay: game.lastDay,
    todayDistance: game.todayDistance,
    dailyClaimed: game.dailyClaimed,
    achievements: game.achievements,
    runs: game.runs,
    kit: game.kit,
    questsDay: game.questsDay,
    questClaims: game.questClaims,
    profile: game.profile,
  }
}

function stampStreak() {
  const today = dayKey()
  if (game.lastDay === today) return
  game.streak = game.lastDay === yesterdayKey() ? game.streak + 1 : 1
  game.lastDay = today
  game.todayDistance = 0
  game.dailyClaimed = false
}

function compactRoute(points) {
  const step = Math.max(1, Math.ceil(points.length / 180))
  const route = []
  for (let i = 0; i < points.length; i += step) {
    route.push([Number(points[i].lat.toFixed(5)), Number(points[i].lng.toFixed(5))])
  }
  const tail = points[points.length - 1]
  if (tail) route.push([Number(tail.lat.toFixed(5)), Number(tail.lng.toFixed(5))])
  return route
}

export function tick(dt) {
  const step = Math.min(0.05, Math.max(0, dt))
  game.time += step
  if (game.status === 'tracking') {
    game.elapsed += step
    if (game.mode === 'indoor') {
      game.liveSpeed = game.indoorMps
      addDistance(game.indoorMps * step)
    }
  }
  if (game.status !== 'tracking') game.liveSpeed = 0
  const follow = game.status === 'tracking' ? game.liveSpeed : 0
  game.speed += (follow - game.speed) * (1 - Math.exp(-2.2 * step))
  if (game.status === 'ready') {
    game.phase += step * 7.5
    game.z += (0 - game.z) * Math.min(1, step * 2)
    return
  }
  const cadence = game.speed > 0.55 ? 6.5 + game.speed * 0.9 : 3.1
  game.phase += step * cadence
  game.z += (game.distance - game.z) * Math.min(1, step * 1.6)
}

let hudClock = 0
export function tickAndPublish(dt) {
  const before = Math.floor(game.elapsed)
  tick(dt)
  hudClock += dt
  if (Math.floor(game.elapsed) !== before || hudClock >= 0.25) {
    hudClock = 0
    emit()
  }
}

function startLoop() {
  let last = performance.now()
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    tickAndPublish(dt)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

startLoop()

export function weekBuckets() {
  const buckets = []
  for (let i = 6; i >= 0; i--) {
    const date = new Date()
    date.setHours(12, 0, 0, 0)
    date.setDate(date.getDate() - i)
    const key = dayKey(date)
    const dist = game.runs
      .filter((run) => dayKey(new Date(run.when)) === key)
      .reduce((sum, run) => sum + run.distance, 0)
    buckets.push({ key, label: 'SMTWTFS'[date.getDay()], dist })
  }
  return buckets
}

export function fastestSplitSeconds() {
  let best = 0
  for (const run of game.runs) {
    const splits = run.splits || []
    for (let i = 0; i < splits.length; i++) {
      const dur = splits[i].split ?? (i === 0 ? splits[i].time : splits[i].time - splits[i - 1].time)
      if (dur > 50 && (best === 0 || dur < best)) best = dur
    }
  }
  return best
}
