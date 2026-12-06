import { useEffect, useMemo, useRef } from 'react'
import Runner from './Runner.jsx'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { game } from './store.js'
function wrapAhead(seed, loop, lead) {
  const rel = (((seed - game.z + lead) % loop) + loop) % loop
  return game.z - lead + rel
}

function makeWindowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#100c14'
  ctx.fillRect(0, 0, 64, 128)
  for (let y = 6; y < 124; y += 12) {
    for (let x = 6; x < 60; x += 12) {
      const lit = ((x * 13 + y * 7) % 17) > 6
      ctx.fillStyle = lit ? '#ffd7a4' : '#1c1722'
      ctx.fillRect(x, y, 6, 7)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

function makeLabelTexture(text, bg, fg) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = bg
  roundRect(ctx, 8, 8, 496, 144, 28)
  ctx.fill()
  ctx.fillStyle = fg
  ctx.font = '800 58px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 256, 84)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const labelCache = new Map()
function labelTexture(text, bg, fg) {
  const key = `${text}|${bg}|${fg}`
  if (!labelCache.has(key)) labelCache.set(key, makeLabelTexture(text, bg, fg))
  return labelCache.get(key)
}

function Sky() {
  const ref = useRef(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vPos;
          void main() {
            vec3 dir = normalize(vPos);
            float h = dir.y;
            vec3 top = vec3(0.18, 0.08, 0.32);
            vec3 mid = vec3(0.62, 0.22, 0.42);
            vec3 hor = vec3(0.98, 0.50, 0.28);
            vec3 col = mix(hor, mid, smoothstep(-0.08, 0.42, h));
            col = mix(col, top, smoothstep(0.28, 1.0, h));
            float sun = pow(max(dot(dir, normalize(vec3(-0.45, 0.22, 0.86))), 0.0), 36.0);
            col += vec3(1.0, 0.78, 0.45) * sun * 1.35;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  )
  useFrame(() => {
    if (ref.current) ref.current.position.set(0, 10, game.z)
  })
  return (
    <mesh ref={ref} material={material} renderOrder={-10}>
      <sphereGeometry args={[150, 28, 16]} />
    </mesh>
  )
}

function Lights() {
  const dir = useRef(null)
  const { scene } = useThree()
  useEffect(() => {
    const light = dir.current
    if (!light) return undefined
    scene.add(light.target)
    return () => scene.remove(light.target)
  }, [scene])
  useFrame(() => {
    const light = dir.current
    if (!light) return
    light.position.set(-16, 18, game.z + 20)
    light.target.position.set(0, 1, game.z + 12)
    light.target.updateMatrixWorld()
  })
  return (
    <>
      <hemisphereLight args={['#ffc7a4', '#1a1024', 0.95]} />
      <ambientLight intensity={0.22} />
      <directionalLight ref={dir} intensity={1.85} color="#ffd2ae" />
    </>
  )
}

function Track() {
  const ground = useRef(null)
  useFrame(() => {
    if (ground.current) ground.current.position.z = game.z + 16
  })
  return (
    <mesh ref={ground} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 16]}>
      <planeGeometry args={[90, 160]} />
      <meshStandardMaterial color="#120e16" roughness={1} />
    </mesh>
  )
}

function City() {
  const windows = useMemo(() => makeWindowTexture(), [])
  const near = useMemo(() => {
    return Array.from({ length: 16 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1
      const slot = Math.floor(i / 2)
      const h = 5 + ((i * 37) % 16)
      const w = 2.4 + (i % 4) * 0.55
      const d = 2.6 + (i % 3) * 0.7
      const tex = windows.clone()
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping
      tex.repeat.set(1, Math.max(1.2, h / 4))
      tex.colorSpace = THREE.SRGBColorSpace
      return { side, slot, h, w, d, tex }
    })
  }, [windows])
  const refs = useRef([])
  useFrame(() => {
    near.forEach((b, i) => {
      const mesh = refs.current[i]
      if (!mesh) return
      const z = wrapAhead(b.slot * 18, 18 * 8, 24)
      mesh.position.set(b.side * (6.4 + b.w * 0.5), b.h / 2, z)
    })
  })
  return (
    <group>
      {near.map((b, i) => (
        <mesh key={i} ref={(node) => (refs.current[i] = node)} position={[b.side * 8, b.h / 2, 0]} castShadow>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial
            map={b.tex}
            emissive="#ffb15e"
            emissiveMap={b.tex}
            emissiveIntensity={0.42}
            roughness={0.9}
          />
        </mesh>
      ))}
    </group>
  )
}

function Lamps() {
  const refs = useRef([])
  useFrame(() => {
    for (let i = 0; i < 10; i++) {
      const mesh = refs.current[i]
      if (!mesh) continue
      const side = i % 2 === 0 ? -1 : 1
      const slot = Math.floor(i / 2)
      mesh.position.set(side * 4.25, 0, wrapAhead(slot * 22, 22 * 5, 18))
    }
  })
  return (
    <group>
      {Array.from({ length: 10 }, (_, i) => (
        <group key={i} ref={(node) => (refs.current[i] = node)}>
          <mesh position={[0, 1.6, 0]}>
            <boxGeometry args={[0.08, 3.2, 0.08]} />
            <meshStandardMaterial color="#2a2433" />
          </mesh>
          <mesh position={[0, 3.25, 0]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshBasicMaterial color="#ffe1b5" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Clouds() {
  const refs = useRef([])
  const seeds = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        slot: i,
        x: (i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 4),
        y: 9 + (i % 3) * 2.2,
        s: 3.4 + (i % 3),
      })),
    [],
  )
  useFrame(() => {
    seeds.forEach((cloud, i) => {
      const mesh = refs.current[i]
      if (!mesh) return
      mesh.position.set(cloud.x, cloud.y, wrapAhead(cloud.slot * 28, 168, 30))
    })
  })
  return (
    <group>
      {seeds.map((cloud, i) => (
        <mesh key={i} ref={(node) => (refs.current[i] = node)} scale={[cloud.s, cloud.s * 0.45, cloud.s]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#ffc2a4" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function StartLine() {
  return (
    <group position={[0, 0.07, 7]}>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[-3.15 + i * 0.9, 0, 0]}>
          <boxGeometry args={[0.42, 0.03, 0.7]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#f7f2ea' : '#241820'} />
        </mesh>
      ))}
    </group>
  )
}

function Signs() {
  const markerRefs = useRef([])
  const markerMaps = useMemo(() => [], [])
  useFrame(() => {
    const base = Math.max(100, Math.floor(game.z / 100) * 100)
    for (let i = 0; i < 3; i++) {
      const mesh = markerRefs.current[i]
      if (!mesh) continue
      const meters = base + i * 100
      const show = meters > 40
      mesh.visible = show
      if (!show) continue
      mesh.position.set(4.35, 1.35, meters)
      const label = meters >= 1000 ? `${(meters / 1000).toFixed(1)}km` : `${meters}m`
      if (markerMaps[i] !== label) {
        markerMaps[i] = label
        mesh.children[1].material.map = labelTexture(label, '#141018', '#fff6ee')
        mesh.children[1].material.needsUpdate = true
      }
    }
  })
  return (
    <group>
      {Array.from({ length: 3 }, (_, i) => (
        <group key={`m${i}`} ref={(node) => (markerRefs.current[i] = node)}>
          <mesh position={[0, -0.55, 0]}>
            <boxGeometry args={[0.08, 1.1, 0.08]} />
            <meshStandardMaterial color="#2a2433" />
          </mesh>
          <mesh position={[0, 0.15, 0]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.7, 0.62]} />
            <meshBasicMaterial transparent />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function GhostGate() {
  const ref = useRef(null)
  const map = useMemo(() => labelTexture('BEST', '#ff4d86', '#2a0a16'), [])
  useFrame(() => {
    const gate = ref.current
    if (!gate) return
    const show = game.ghostZ > 40 && game.status !== 'menu' && game.z < game.ghostZ - 3
    gate.visible = show
    if (show) gate.position.z = game.ghostZ
  })
  return (
    <group ref={ref} visible={false}>
      <mesh position={[-3.3, 1.6, 0]}>
        <boxGeometry args={[0.12, 3.2, 0.12]} />
        <meshStandardMaterial color="#ff4d86" emissive="#ff4d86" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[3.3, 1.6, 0]}>
        <boxGeometry args={[0.12, 3.2, 0.12]} />
        <meshStandardMaterial color="#ff4d86" emissive="#ff4d86" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 3.15, 0]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[5.4, 0.85]} />
        <meshBasicMaterial map={map} />
      </mesh>
    </group>
  )
}

function BlockMesh() {
  return (
    <group name="block">
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[1.38, 1.64, 1.05]} />
        <meshStandardMaterial color="#ff3d78" roughness={0.38} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.45, 0.53]}>
        <boxGeometry args={[1.4, 0.12, 0.06]} />
        <meshStandardMaterial color="#2a101c" />
      </mesh>
      <mesh position={[0, 1.15, 0.53]}>
        <boxGeometry args={[1.4, 0.12, 0.06]} />
        <meshStandardMaterial color="#2a101c" />
      </mesh>
    </group>
  )
}

function HurdleMesh() {
  return (
    <group name="hurdle">
      <mesh position={[-0.5, 0.4, 0]}>
        <boxGeometry args={[0.08, 0.8, 0.08]} />
        <meshStandardMaterial color="#ffc857" emissive="#ffb703" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0.5, 0.4, 0]}>
        <boxGeometry args={[0.08, 0.8, 0.08]} />
        <meshStandardMaterial color="#ffc857" emissive="#ffb703" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <boxGeometry args={[1.22, 0.1, 0.1]} />
        <meshStandardMaterial color="#ffc857" emissive="#ffb703" emissiveIntensity={0.45} />
      </mesh>
    </group>
  )
}

function BarMesh() {
  return (
    <group name="bar">
      <mesh position={[-0.62, 0.9, 0]}>
        <boxGeometry args={[0.08, 1.8, 0.08]} />
        <meshStandardMaterial color="#173f3a" />
      </mesh>
      <mesh position={[0.62, 0.9, 0]}>
        <boxGeometry args={[0.08, 1.8, 0.08]} />
        <meshStandardMaterial color="#173f3a" />
      </mesh>
      <mesh position={[0, 1.28, 0]}>
        <boxGeometry args={[1.42, 0.16, 0.18]} />
        <meshStandardMaterial color="#3ee0c5" emissive="#1ad4b8" emissiveIntensity={0.7} />
      </mesh>
    </group>
  )
}

function Props() {
  const obstacles = useRef([])
  const coins = useRef([])
  const powers = useRef([])
  useFrame(() => {
    const foundObs = []
    const foundCoins = []
    const foundPowers = []
    const minZ = game.z - 16
    const maxZ = game.z + 95
    for (const segment of game.segments.values()) {
      for (const obstacle of segment.obstacles) {
        if (obstacle.z > minZ && obstacle.z < maxZ) foundObs.push(obstacle)
      }
      for (const coin of segment.coins) {
        if (!coin.got && coin.z > minZ && coin.z < maxZ) foundCoins.push(coin)
      }
      for (const power of segment.powerups) {
        if (!power.got && power.z > minZ && power.z < maxZ) foundPowers.push(power)
      }
    }
    for (let i = 0; i < obstacles.current.length; i++) {
      const group = obstacles.current[i]
      const obstacle = foundObs[i]
      if (!group) continue
      if (!obstacle) {
        group.visible = false
        continue
      }
      group.visible = true
      group.position.set(LANES[obstacle.lane + 1], 0, obstacle.z)
      group.children[0].visible = obstacle.type === 'block'
      group.children[1].visible = obstacle.type === 'hurdle'
      group.children[2].visible = obstacle.type === 'bar'
    }
    for (let i = 0; i < coins.current.length; i++) {
      const group = coins.current[i]
      const coin = foundCoins[i]
      if (!group) continue
      if (!coin) {
        group.visible = false
        continue
      }
      group.visible = true
      const bob = Math.sin(game.time * 4 + i) * 0.08
      group.position.set(LANES[coin.lane + 1], coin.y + bob, coin.z)
      group.rotation.y = game.time * 2.2 + i
    }
    for (let i = 0; i < powers.current.length; i++) {
      const group = powers.current[i]
      const power = foundPowers[i]
      if (!group) continue
      if (!power) {
        group.visible = false
        continue
      }
      group.visible = true
      group.position.set(LANES[power.lane + 1], 1.15 + Math.sin(game.time * 3 + i) * 0.12, power.z)
      group.rotation.y = game.time * 1.6
      const color = power.kind === 'shield' ? '#7af0ff' : power.kind === 'magnet' ? '#e0b0ff' : '#ffc857'
      group.children.forEach((child, index) => {
        child.visible = (power.kind === 'shield' && index === 0) || (power.kind === 'magnet' && index === 1) || (power.kind === 'boost' && index === 2)
        if (child.visible && child.material) {
          child.material.color.set(color)
          child.material.emissive.set(color)
        }
      })
    }
  })

  return (
    <group>
      {Array.from({ length: 36 }, (_, i) => (
        <group key={`o${i}`} ref={(node) => (obstacles.current[i] = node)} visible={false}>
          <BlockMesh />
          <HurdleMesh />
          <BarMesh />
        </group>
      ))}
      {Array.from({ length: 70 }, (_, i) => (
        <group key={`c${i}`} ref={(node) => (coins.current[i] = node)} visible={false}>
          <mesh>
            <torusGeometry args={[0.24, 0.07, 8, 16]} />
            <meshStandardMaterial color="#ffd36a" emissive="#ffb703" emissiveIntensity={0.65} metalness={0.45} roughness={0.25} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <group key={`p${i}`} ref={(node) => (powers.current[i] = node)} visible={false}>
          <mesh>
            <octahedronGeometry args={[0.32, 0]} />
            <meshStandardMaterial color="#7af0ff" emissive="#7af0ff" emissiveIntensity={0.8} roughness={0.2} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.28, 0.07, 8, 18]} />
            <meshStandardMaterial color="#e0b0ff" emissive="#e0b0ff" emissiveIntensity={0.7} />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[0.3, 0]} />
            <meshStandardMaterial color="#ffc857" emissive="#ffb703" emissiveIntensity={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Particles() {
  const refs = useRef([])
  useFrame(() => {
    for (let i = 0; i < refs.current.length; i++) {
      const mesh = refs.current[i]
      const part = game.fx[i]
      if (!mesh) continue
      if (!part) {
        mesh.visible = false
        continue
      }
      mesh.visible = true
      mesh.position.set(part.x, Math.max(0.12, part.y), part.z)
      const scale = Math.max(0.04, part.life * 0.28)
      mesh.scale.setScalar(scale)
      mesh.material.color.set(part.color)
      mesh.material.opacity = Math.min(1, part.life / (part.max || 0.8))
    }
  })
  return (
    <group>
      {Array.from({ length: 48 }, (_, i) => (
        <mesh key={i} ref={(node) => (refs.current[i] = node)} visible={false}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
          <meshBasicMaterial transparent opacity={1} />
        </mesh>
      ))}
    </group>
  )
}

function SpeedLines() {
  const refs = useRef([])
  const seeds = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        x: (i % 2 === 0 ? -1 : 1) * (2.7 + (i % 4) * 0.28),
        y: 0.35 + (i % 5) * 0.38,
        slot: i,
      })),
    [],
  )
  useFrame(() => {
    const show = game.status === 'playing' && (game.speed > 15 || game.boostT > 0)
    seeds.forEach((seed, i) => {
      const mesh = refs.current[i]
      if (!mesh) return
      mesh.visible = show
      if (!show) return
      mesh.position.set(game.x + seed.x, seed.y, wrapAhead(seed.slot * 7, 84, -2))
      mesh.scale.z = game.boostT > 0 ? 2.4 : 1
    })
  })
  return (
    <group>
      {seeds.map((_, i) => (
        <mesh key={i} ref={(node) => (refs.current[i] = node)} visible={false}>
          <boxGeometry args={[0.025, 0.025, 1.5]} />
          <meshBasicMaterial color="#ffe6cf" transparent opacity={0.45} />
        </mesh>
      ))}
    </group>
  )
}

export default function Scene() {
  const { camera } = useThree()
  useFrame((_, dt) => {
    const browsing = game.status === 'ready' || game.status === 'summary'
    const drift = game.status === 'ready' ? Math.sin(game.time * 0.32) * 0.4 : 0
    const desiredY = (browsing ? 2.05 : 2.2) + game.y * 0.15
    const k = 1 - Math.exp(-7 * dt)
    camera.position.x += (drift - camera.position.x) * k
    camera.position.y += (desiredY - camera.position.y) * k
    camera.position.z = game.z - (browsing ? 4.6 : 6.15)
    camera.lookAt(0, browsing ? -0.35 : 1.05, game.z + (browsing ? 2.2 : 4.4))
    const fov = 52 + Math.min(4, game.speed * 0.35)
    if (Math.abs(camera.fov - fov) > 0.2) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  }, -20)

  return (
    <>
      <Sky />
      <Lights />
      <Track />
      <City />
      <Lamps />
      <Clouds />
      <Runner />
    </>
  )
}
