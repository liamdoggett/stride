let ctx
let musicTimer = 0
let musicOn = false
let step = 0

const SCALE = [196, 233, 262, 311, 349, 392]

function ac() {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone({ freq = 440, dur = 0.12, type = 'sine', gain = 0.06, slide = 0, delay = 0 }) {
  if (muted()) return
  const context = ac()
  const t = context.currentTime + delay
  const osc = context.createOscillator()
  const amp = context.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur)
  amp.gain.setValueAtTime(0.0001, t)
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.02)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(amp)
  amp.connect(context.destination)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

function noise(dur = 0.2, gain = 0.05) {
  if (muted()) return
  const context = ac()
  const length = Math.floor(context.sampleRate * dur)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
  const src = context.createBufferSource()
  src.buffer = buffer
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 420
  const amp = context.createGain()
  amp.gain.value = gain
  src.connect(filter)
  filter.connect(amp)
  amp.connect(context.destination)
  src.start()
}

function muted() {
  return typeof window !== 'undefined' && window.__STRIDE_MUTED
}

export const audio = {
  unlock() {
    ac()
  },
  startMusic() {
    musicOn = true
    step = 0
    musicTimer = 0
  },
  stopMusic() {
    musicOn = false
  },
  tick(dt, speed) {
    if (!musicOn || muted() || !ctx) return
    const interval = Math.max(0.18, 0.42 - speed * 0.008)
    musicTimer += dt
    if (musicTimer < interval) return
    musicTimer = 0
    const freq = SCALE[step % SCALE.length]
    const bass = step % 4 === 0
    tone({
      freq: bass ? freq / 2 : freq,
      dur: bass ? 0.22 : 0.12,
      type: bass ? 'triangle' : 'sine',
      gain: bass ? 0.035 : 0.02,
    })
    step++
  },
  coin(combo = 1) {
    tone({ freq: 680 + Math.min(combo, 12) * 28, dur: 0.09, gain: 0.05, type: 'triangle' })
    tone({ freq: 980, dur: 0.08, gain: 0.03, delay: 0.05 })
  },
  jump() {
    tone({ freq: 220, dur: 0.16, type: 'sine', gain: 0.04, slide: 280 })
  },
  slide() {
    tone({ freq: 180, dur: 0.14, type: 'triangle', gain: 0.035, slide: -80 })
  },
  swish() {
    tone({ freq: 520, dur: 0.06, type: 'sine', gain: 0.025, slide: 120 })
  },
  pickup() {
    tone({ freq: 440, dur: 0.1, type: 'square', gain: 0.03 })
    tone({ freq: 660, dur: 0.14, type: 'square', gain: 0.03, delay: 0.08 })
  },
  shield() {
    tone({ freq: 300, dur: 0.2, type: 'sawtooth', gain: 0.025, slide: 200 })
  },
  mission() {
    tone({ freq: 523, dur: 0.1, type: 'triangle', gain: 0.04 })
    tone({ freq: 659, dur: 0.1, type: 'triangle', gain: 0.04, delay: 0.09 })
    tone({ freq: 784, dur: 0.16, type: 'triangle', gain: 0.045, delay: 0.18 })
  },
  go() {
    tone({ freq: 660, dur: 0.12, type: 'square', gain: 0.04 })
  },
  crash() {
    noise(0.28, 0.07)
    tone({ freq: 90, dur: 0.3, type: 'sine', gain: 0.07, slide: -40 })
  },
  level() {
    ;[523, 659, 784, 1046].forEach((freq, i) => {
      tone({ freq, dur: 0.14, type: 'triangle', gain: 0.045, delay: i * 0.09 })
    })
  },
}
