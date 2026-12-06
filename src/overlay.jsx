import { useState, useSyncExternalStore } from 'react'
import {
  ACHIEVEMENTS,
  DAILY_GOAL,
  INDOOR_PACES,
  KITS,
  WEEKLY_GOAL,
  estimateCalories,
  formatDistance,
  formatPace,
  formatTime,
  levelFromXp,
  relativeWhen,
  runTitle,
} from './game/constants.js'
import {
  addLap,
  averagePace,
  chooseMode,
  discardRun,
  dailyQuests,
  fastestSplitSeconds,
  finishRun,
  game,
  getSnapshot,
  goReady,
  openActivity,
  setIndoorPace,
  setKit,
  setScreen,
  startTracking,
  subscribe,
  switchToIndoor,
  toggleKudo,
  streakMultiplier,
  togglePause,
  updateProfile,
  weekBuckets,
  weekDistance,
} from './game/store.js'

function useStride() {
  useSyncExternalStore(subscribe, getSnapshot)
  return game
}

export default function Overlay() {
  const state = useStride()
  const live = state.status === 'tracking' || state.status === 'paused'
  const recording = state.screen === 'record' && state.status !== 'summary'

  return (
    <div className="shell">
      {state.screen === 'feed' && <Feed />}
      {state.screen === 'you' && <You />}
      {state.screen === 'activity' && <Activity />}
      {state.screen === 'record' && state.status === 'summary' && <Summary />}
      {recording && (live ? <Live /> : <RecordReady />)}
      {live && state.screen !== 'record' && (
        <button type="button" className="live-banner" onClick={() => setScreen('record')}>
          {state.status === 'paused' ? 'Paused' : 'Recording'} · {formatDistance(state.distance)} · {formatTime(state.elapsed)}
        </button>
      )}
      {!live && state.screen !== 'activity' && state.status !== 'summary' && <TabBar />}
    </div>
  )
}

function TabBar() {
  return (
    <nav className="tabs">
      <button type="button" data-on={game.screen === 'feed'} onClick={() => setScreen('feed')}>
        <HomeIcon />
        Home
      </button>
      <button type="button" className="record-tab" onClick={() => setScreen('record')}>
        <span>Record</span>
      </button>
      <button type="button" data-on={game.screen === 'you'} onClick={() => setScreen('you')}>
        <YouIcon />
        You
      </button>
    </nav>
  )
}

function Feed() {
  const week = weekDistance()
  const buckets = weekBuckets()
  const peak = Math.max(1, ...buckets.map((bucket) => bucket.dist))
  return (
    <main className="page">
      <header className="page-head">
        <p className="brand">STRIDE</p>
        <h1>Home</h1>
      </header>
      <PlayerCard />
      <QuestList />
      <section className="week-card">
        <div className="week-head">
          <span>This week</span>
          <strong>
            {formatDistance(week)}
            <small> / {formatDistance(WEEKLY_GOAL)}</small>
          </strong>
        </div>
        <div className="week-track">
          <i style={{ width: `${Math.min(100, (week / WEEKLY_GOAL) * 100)}%` }} />
        </div>
        <div className="bars">
          {buckets.map((bucket) => (
            <div key={bucket.key}>
              <b style={{ height: `${Math.max(4, (bucket.dist / peak) * 100)}%` }} />
              <span>{bucket.label}</span>
            </div>
          ))}
        </div>
      </section>
      {game.runs.length === 0 ? (
        <div className="empty">
          <h2>No activities yet</h2>
          <p>Record a GPS run or a treadmill session. Distance, pace, and splits show up here.</p>
          <button type="button" className="orange" onClick={() => setScreen('record')}>
            Record
          </button>
        </div>
      ) : (
        <div className="feed">
          {game.runs.map((run) => (
            <article key={run.id || run.when} className="activity" onClick={() => openActivity(run.id || run.when)}>
              <div className="who">
                <Avatar name={game.profile.name} photo={game.profile.photo} />
                <div>
                  <strong>{game.profile.name || 'You'}</strong>
                  <em>{relativeWhen(run.when)}</em>
                </div>
              </div>
              <h2>{run.title || runTitle(run.when)}</h2>
              <RouteMap route={run.route} />
              <div className="metrics">
                <Metric label="Distance" value={formatDistance(run.distance)} />
                <Metric label="Pace" value={formatPace(run.pace)} unit="/km" />
                <Metric label="Time" value={formatTime(run.elapsed)} />
              </div>
              <button
                type="button"
                className={run.kudos ? 'kudos on' : 'kudos'}
                onClick={(event) => {
                  event.stopPropagation()
                  toggleKudo(run.id || run.when)
                }}
              >
                <Heart filled={run.kudos} />
                {run.kudos ? 'Kudos' : 'Give kudos'}
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}

function RecordReady() {
  return (
    <main className="page">
      <header className="page-head">
        <p className="brand">STRIDE</p>
        <h1>Record</h1>
      </header>
      <section className="record-card">
        <div className="sport">Run</div>
        <div className="modes" role="tablist" aria-label="How to track">
          <button type="button" className={game.mode === 'gps' ? 'seg on' : 'seg'} onClick={() => chooseMode('gps')}>
            Outdoor
          </button>
          <button type="button" className={game.mode === 'indoor' ? 'seg on' : 'seg'} onClick={() => chooseMode('indoor')}>
            Treadmill
          </button>
        </div>
        {game.mode === 'indoor' && <PacePicker />}
        <button type="button" className="start" onClick={startTracking}>
          Start
        </button>
        <p className="fine">
          {game.mode === 'gps'
            ? 'Outdoor uses your location. Nothing is uploaded.'
            : 'Treadmill logs the pace you pick, without GPS.'}
        </p>
      </section>
      <QuestList />
    </main>
  )
}

function Live() {
  const rank = levelFromXp(game.xp + Math.round(game.distance * 0.12))
  return (
    <>
      <div className="live-stats">
        <div className="live-main">
          <span>Time</span>
          <strong>{formatTime(game.elapsed)}</strong>
        </div>
        <div className="live-row">
          <Metric label="Distance" value={formatDistance(game.distance)} />
          <Metric label="Pace" value={formatPace(game.liveSpeed || game.speed)} unit="/km" />
          <Metric label="Avg pace" value={formatPace(averagePace())} unit="/km" />
        </div>
        <p className="fine">{gpsLabel()} · {estimateCalories(game.distance)} kcal · Lv {rank.level}</p>
        <QuestList compact />
        {game.gpsError && <p className="gps-error">{game.gpsError}</p>}
        {game.gpsState === 'denied' && (
          <button type="button" className="text-btn" onClick={switchToIndoor}>
            Use treadmill instead
          </button>
        )}
      </div>
      {game.mode === 'indoor' && (
        <div className="record-sheet compact">
          <PacePicker />
        </div>
      )}
      {game.mode === 'gps' && game.points.length > 1 && (
        <RouteMap route={game.points.map((point) => [point.lat, point.lng])} mini />
      )}
      <div className="live-actions">
        <button type="button" className="round" onClick={() => setScreen('feed')}>
          Home
        </button>
        <button type="button" className="round pause" onClick={togglePause}>
          {game.status === 'paused' ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="round" onClick={addLap}>
          Lap
        </button>
        <button type="button" className="round finish" onClick={finishRun}>
          Finish
        </button>
      </div>
    </>
  )
}

function Summary() {
  const saved = game.distance >= 100
  const latest = game.runs[0]
  return (
    <main className="page">
      <header className="page-head">
        <p className="brand">Saved</p>
        <h1>{game.record ? 'New longest run' : saved ? latest?.title || 'Run' : 'Too short to save'}</h1>
        <p className="sub">
          {saved ? relativeWhen(latest.when) : 'Runs under 100 m stay off your feed.'}
          {game.gained > 0 ? ` · +${game.gained} XP` : ''}
        </p>
      </header>
      {game.levelUp && <p className="banner">Level {game.levelUp.level} · {game.levelUp.title}</p>}
      {game.dailyBonus && <p className="banner gold">Today’s {formatDistance(DAILY_GOAL)} is done</p>}
      <RewardList />
      {game.newAchievements.length > 0 && (
        <ul className="rewards">
          {game.newAchievements.map((badge) => (
            <li key={badge.id}>
              <span>Badge · {badge.name}</span>
              <b>{badge.desc}</b>
            </li>
          ))}
        </ul>
      )}
      <RouteMap route={saved ? latest?.route : []} />
      <div className="metrics flat">
        <Metric label="Distance" value={formatDistance(game.distance)} />
        <Metric label="Pace" value={formatPace(averagePace())} unit="/km" />
        <Metric label="Time" value={formatTime(game.elapsed)} />
      </div>
      <SplitTable splits={game.splits} />
      <button type="button" className="orange block" onClick={goReady}>
        Done
      </button>
    </main>
  )
}

function Activity() {
  const run = game.runs.find((item) => item.id === game.selected || item.when === game.selected)
  if (!run) {
    return (
      <main className="page">
        <button type="button" className="back" onClick={() => setScreen('feed')}>
          Back
        </button>
        <p>That activity is gone.</p>
      </main>
    )
  }
  return (
    <main className="page">
      <button type="button" className="back" onClick={() => setScreen('feed')}>
        Back
      </button>
      <div className="who">
        <Avatar name={game.profile.name} photo={game.profile.photo} />
        <div>
          <strong>{game.profile.name || 'You'}</strong>
          <em>{relativeWhen(run.when)} · {run.mode === 'indoor' ? 'Treadmill' : 'Outdoor'}</em>
        </div>
      </div>
      <h1 className="activity-title">{run.title || runTitle(run.when)}</h1>
      <RouteMap route={run.route} tall />
      <div className="metrics flat">
        <Metric label="Distance" value={formatDistance(run.distance)} />
        <Metric label="Pace" value={formatPace(run.pace)} unit="/km" />
        <Metric label="Time" value={formatTime(run.elapsed)} />
        <Metric label="Elevation" value={run.elevation ? `${run.elevation} m` : '—'} />
      </div>
      <h3>Splits</h3>
      <SplitTable splits={run.splits || []} />
      {(run.laps || []).length > 0 && (
        <>
          <h3>Laps</h3>
          <ol className="splits">
            {run.laps.map((lap) => (
              <li key={lap.n}>
                <span>{lap.n}</span>
                <em>{formatDistance(lap.splitDist)}</em>
                <b>{formatPace(lap.splitTime > 0 ? lap.splitDist / lap.splitTime : 0)}</b>
              </li>
            ))}
          </ol>
        </>
      )}
      <button type="button" className={run.kudos ? 'kudos on big' : 'kudos big'} onClick={() => toggleKudo(run.id || run.when)}>
        <Heart filled={run.kudos} />
        {run.kudos ? 'Kudos given' : 'Give kudos'}
      </button>
    </main>
  )
}

function You() {
  const rank = levelFromXp(game.xp)
  const week = weekDistance()
  const runsThisWeek = game.runs.filter((run) => run.when >= Date.now() - 7 * 86400000).length
  const fastest = fastestSplitSeconds()
  const unlocked = Object.keys(game.achievements).length
  const today = game.todayDistance
  const profile = game.profile
  const [editing, setEditing] = useState(!profile.name)
  const joined = profile.joined
    ? new Date(profile.joined).toLocaleDateString([], { month: 'short', year: 'numeric' })
    : ''
  return (
    <main className="page">
      <header className="page-head">
        <p className="brand">Athlete</p>
        <h1>{profile.name || 'You'}</h1>
      </header>
      {editing ? (
        <ProfileForm
          profile={profile}
          onCancel={profile.name ? () => setEditing(false) : null}
          onSave={() => setEditing(false)}
        />
      ) : (
        <section className="profile-card">
          <div className="profile-top">
            <Avatar name={profile.name} photo={profile.photo} size={72} />
            <div>
              <p className="profile-name">{profile.name}</p>
              <p className="profile-meta">
                @{profile.handle}
                {profile.city ? ` · ${profile.city}` : ''}
              </p>
              <p className="profile-meta">
                Level {rank.level} · {rank.title}
                {joined ? ` · Joined ${joined}` : ''}
              </p>
            </div>
          </div>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <button type="button" className="ghost" onClick={() => setEditing(true)}>
            Edit profile
          </button>
        </section>
      )}
      <div className="metrics flat">
        <Metric label="All time" value={formatDistance(game.totalDistance)} />
        <Metric label="This week" value={formatDistance(week)} />
        <Metric label="Today" value={formatDistance(today)} />
      </div>
      <h3>Personal records</h3>
      <ul className="prs">
        <li>
          <span>Longest run</span>
          <b>{game.best ? formatDistance(game.best) : '—'}</b>
        </li>
        <li>
          <span>Best pace</span>
          <b>{game.bestPace ? `${formatPace(game.bestPace)} /km` : '—'}</b>
        </li>
        <li>
          <span>Fastest kilometer</span>
          <b>{fastest ? formatTime(fastest) : '—'}</b>
        </li>
      </ul>
      <h3>Challenges</h3>
      <Challenge label="Weekly distance" value={formatDistance(week)} goal={formatDistance(WEEKLY_GOAL)} ratio={week / WEEKLY_GOAL} />
      <Challenge label="Run 3 times this week" value={`${Math.min(3, runsThisWeek)} / 3`} ratio={runsThisWeek / 3} />
      <Challenge label="Today" value={formatDistance(today)} goal={formatDistance(DAILY_GOAL)} ratio={today / DAILY_GOAL} />
      <div className="xp-line">
        <span>
          {rank.into} / {rank.next} XP
        </span>
        <i style={{ width: `${Math.min(100, (rank.into / rank.next) * 100)}%` }} />
      </div>
      <h3>Kit</h3>
      <div className="kits">
        {KITS.map((kit, index) => {
          const locked = rank.level < kit.level
          return (
            <button
              key={kit.name}
              type="button"
              className={game.kit === index ? 'kit on' : 'kit'}
              disabled={locked}
              onClick={() => setKit(index)}
            >
              <i style={{ background: kit.jersey }} />
              <span>{kit.name}</span>
              {locked && <em>Lv {kit.level}</em>}
            </button>
          )
        })}
      </div>
      <h3>
        Badges {unlocked}/{ACHIEVEMENTS.length}
      </h3>
      <ul className="badges">
        {ACHIEVEMENTS.map((badge) => (
          <li key={badge.id} data-on={Boolean(game.achievements[badge.id])}>
            <strong>{badge.name}</strong>
            <span>{badge.desc}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

function questProgress(quest) {
  if (quest.claimed) return 'Cleared'
  if (quest.progress >= quest.goal) return 'Ready'
  if (quest.kind === 'distance') return `${formatDistance(quest.progress)} / ${formatDistance(quest.goal)}`
  if (quest.kind === 'time') return `${formatTime(quest.progress)} / ${formatTime(quest.goal)}`
  return `${quest.progress} / ${quest.goal}`
}

function QuestList({ compact = false }) {
  const quests = dailyQuests()
  const cleared = quests.filter((quest) => quest.claimed).length
  return (
    <section className={compact ? 'quest-card compact' : 'quest-card'}>
      <div className="week-head">
        <span>Today’s quests</span>
        <strong>
          {cleared}/{quests.length}
        </strong>
      </div>
      <ul className="quests">
        {quests.map((quest) => {
          const ratio = quest.goal > 0 ? Math.min(1, quest.progress / quest.goal) : 0
          return (
            <li key={quest.id} data-done={quest.claimed}>
              <div>
                <strong>{quest.label}</strong>
                <span>
                  {questProgress(quest)} · {quest.xp} XP
                </span>
              </div>
              <i className="quest-bar">
                <b style={{ width: `${ratio * 100}%` }} />
              </i>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ProfileForm({ profile, onCancel, onSave }) {
  const [name, setName] = useState(profile.name)
  const [handle, setHandle] = useState(profile.handle)
  const [city, setCity] = useState(profile.city)
  const [bio, setBio] = useState(profile.bio)
  const [photo, setPhoto] = useState(profile.photo)
  const [error, setError] = useState('')

  async function onPhoto(event) {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const next = await shrinkPhoto(file)
    if (next) setPhoto(next)
  }

  function save(event) {
    event.preventDefault()
    const ok = updateProfile({ name, handle, city, bio, photo })
    if (!ok) {
      setError('Add your name to save the profile.')
      return
    }
    onSave()
  }

  return (
    <form className="profile-card profile-form" onSubmit={save}>
      <div className="profile-top">
        <Avatar name={name} photo={photo} size={72} />
        <div className="photo-actions">
          <label className="ghost file">
            {photo ? 'Change photo' : 'Add photo'}
            <input type="file" accept="image/*" onChange={onPhoto} />
          </label>
          {photo && (
            <button type="button" className="text-btn" onClick={() => setPhoto('')}>
              Remove
            </button>
          )}
        </div>
      </div>
      <label>
        Name
        <input value={name} maxLength={40} autoComplete="name" onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Handle
        <input
          value={handle}
          maxLength={20}
          autoComplete="username"
          placeholder="yourname"
          onChange={(event) => setHandle(event.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
        />
      </label>
      <label>
        City
        <input value={city} maxLength={48} autoComplete="address-level2" onChange={(event) => setCity(event.target.value)} />
      </label>
      <label>
        Bio
        <textarea value={bio} maxLength={160} rows={3} onChange={(event) => setBio(event.target.value)} />
      </label>
      {error && <p className="profile-error">{error}</p>}
      <div className="form-row">
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="orange">
          Save profile
        </button>
      </div>
    </form>
  )
}

function shrinkPhoto(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const size = 160
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      const scale = Math.max(size / img.width, size / img.height)
      const w = img.width * scale
      const h = img.height * scale
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve('')
    }
    img.src = url
  })
}

function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function Avatar({ name, photo, size = 36 }) {
  const kit = KITS[game.kit] || KITS[0]
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size > 48 ? 22 : 13,
        background: photo ? `#ddd center / cover no-repeat url("${photo}")` : kit.jersey,
      }}
      aria-hidden="true"
    >
      {photo || !name ? '' : initials(name)}
    </span>
  )
}

function PlayerCard() {
  const rank = levelFromXp(game.xp)
  const mult = streakMultiplier()
  const nextKit = KITS.find((item) => item.level > rank.level)
  const profile = game.profile
  return (
    <section className="player">
      <div className="who">
        <Avatar name={profile.name} photo={profile.photo} />
        <div>
          <strong>
            {profile.name ? `${profile.name} · ` : ''}Level {rank.level} · {rank.title}
          </strong>
          <em>
            {game.streak} day streak{mult > 1 ? ` · x${mult.toFixed(1)} XP` : ''}
          </em>
        </div>
      </div>
      <div className="xp-line">
        <span>
          {rank.into} / {rank.next} XP
        </span>
        <div className="xp-track">
          <i style={{ width: `${Math.min(100, (rank.into / rank.next) * 100)}%` }} />
        </div>
      </div>
      {nextKit && <p className="fine">{nextKit.name} kit unlocks at level {nextKit.level}</p>}
    </section>
  )
}

function RewardList() {
  const parts = game.rewardParts
  if (!parts || game.gained <= 0) return null
  const rows = []
  if (parts.distance > 0) rows.push(['Distance', parts.distance])
  if (parts.streak > 0) rows.push([`Streak x${parts.multiplier.toFixed(1)}`, parts.streak])
  for (const quest of parts.quests) rows.push([quest.label, quest.xp])
  if (parts.daily > 0) rows.push(['Daily goal', parts.daily])
  const rank = levelFromXp(game.xp)
  return (
    <section className="quest-card">
      <div className="week-head">
        <span>XP gained</span>
        <strong>+{game.gained}</strong>
      </div>
      <ul className="rewards">
        {rows.map(([label, xp]) => (
          <li key={label}>
            <span>{label}</span>
            <b>+{xp}</b>
          </li>
        ))}
      </ul>
      <div className="xp-line">
        <span>
          Level {rank.level} · {rank.into} / {rank.next}
        </span>
        <div className="xp-track">
          <i style={{ width: `${Math.min(100, (rank.into / rank.next) * 100)}%` }} />
        </div>
      </div>
    </section>
  )
}

function PacePicker() {
  return (
    <div className="paces" aria-label="Treadmill pace">
      {INDOOR_PACES.map((pace) => (
        <button
          key={pace.label}
          type="button"
          className={Math.abs(game.indoorMps - pace.mps) < 0.02 ? 'seg on' : 'seg'}
          onClick={() => setIndoorPace(pace.mps)}
        >
          {pace.label}
        </button>
      ))}
    </div>
  )
}

function SplitTable({ splits }) {
  if (!splits || splits.length === 0) return <p className="fine">Splits appear after each kilometer.</p>
  const durations = splits.map((split, index) => split.split ?? (index === 0 ? split.time : split.time - splits[index - 1].time))
  const best = Math.min(...durations.filter((dur) => dur > 0))
  return (
    <ol className="splits">
      {splits.map((split, index) => {
        const dur = durations[index]
        const pace = dur > 0 ? 1000 / dur : 0
        return (
          <li key={split.km}>
            <span>{split.km}</span>
            <span className="split-bar">
              <i style={{ width: `${dur > 0 ? Math.max(12, (best / dur) * 100) : 0}%` }} />
            </span>
            <b>{formatPace(pace)}</b>
            <em>{formatTime(dur)}</em>
          </li>
        )
      })}
    </ol>
  )
}

function Challenge({ label, value, goal, ratio }) {
  return (
    <div className="challenge">
      <div>
        <span>{label}</span>
        <b>
          {value}
          {goal ? ` / ${goal}` : ''}
        </b>
      </div>
      <i style={{ width: `${Math.min(100, Math.max(0, ratio) * 100)}%` }} />
    </div>
  )
}

function Metric({ label, value, unit, light }) {
  return (
    <div className={light ? 'metric light' : 'metric'}>
      <span>{label}</span>
      <strong>
        {value}
        {unit && <small>{unit}</small>}
      </strong>
    </div>
  )
}

function RouteMap({ route, mini, tall }) {
  if (!route || route.length < 2) return null
  const lats = route.map((point) => point[0])
  const lngs = route.map((point) => point[1])
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const latSpan = Math.max(0.00015, maxLat - minLat)
  const lngSpan = Math.max(0.00015, maxLng - minLng)
  const d = route
    .map((point, index) => {
      const x = 10 + ((point[1] - minLng) / lngSpan) * 80
      const y = 90 - ((point[0] - minLat) / latSpan) * 80
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  const cls = `route${mini ? ' mini' : ''}${tall ? ' tall' : ''}`
  return (
    <svg className={cls} viewBox="0 0 100 100" role="img" aria-label="Route">
      <path d={d} />
    </svg>
  )
}

function gpsLabel() {
  if (game.mode === 'indoor') return 'Treadmill'
  if (game.gpsState === 'live') return `GPS ±${Math.max(1, Math.round(game.accuracy || 0))} m`
  if (game.gpsState === 'weak') return 'GPS weak'
  if (game.gpsState === 'denied') return 'Location off'
  if (game.gpsState === 'unavailable') return 'No GPS'
  return 'Finding GPS'
}

function Heart({ filled }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 20s-7-4.4-7-9.1C5 8 6.8 6.2 9.1 6.2c1.3 0 2.4.6 2.9 1.6.5-1 1.6-1.6 2.9-1.6C17.2 6.2 19 8 19 10.9 19 15.6 12 20 12 20z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  )
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-8.5z" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

function YouIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.5 19.5c1.2-3 3.4-4.5 6.5-4.5s5.3 1.5 6.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
