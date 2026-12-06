import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { KITS, LANES } from './constants.js'
import { game } from './store.js'

export default function Runner() {
  const root = useRef(null)
  const body = useRef(null)
  const legL = useRef(null)
  const legR = useRef(null)
  const shinL = useRef(null)
  const shinR = useRef(null)
  const armL = useRef(null)
  const armR = useRef(null)
  const shadow = useRef(null)
  const shield = useRef(null)
  const pony = useRef(null)
  const mats = useRef({})

  useFrame(() => {
    const kit = KITS[game.kit] || KITS[0]
    const paint = (key, color) => {
      const mat = mats.current[key]
      if (mat) mat.color.set(color)
    }
    paint('jersey', kit.jersey)
    paint('accent', kit.accent)
    paint('skin', kit.skin)
    paint('shoe', kit.accent)
    if (root.current) {
      root.current.traverse((obj) => {
        if (obj.userData?.slot === 'jersey' && obj.material) obj.material.color.set(kit.jersey)
        if (obj.userData?.slot === 'accent' && obj.material) obj.material.color.set(kit.accent)
      })
    }

    const air = game.y > 0.1
    const slide = game.slideBlend
    const swing = (air ? 0.45 : 0.9) * (1 - slide * 0.85)
    const s = Math.sin(game.phase)
    if (legL.current) {
      legL.current.rotation.x = s * swing + (air ? -0.9 : 0)
      legR.current.rotation.x = -s * swing * 0.95 + (air ? 0.25 : 0)
      shinL.current.rotation.x = air ? 1.25 : Math.max(0, -s) * 1.2
      shinR.current.rotation.x = air ? 0.55 : Math.max(0, s) * 1.2
      armL.current.rotation.x = -s * swing * 0.85
      armR.current.rotation.x = s * swing * 0.85
      pony.current.rotation.x = -0.4 + s * 0.25 * (1 - slide)
      const lean = (game.x - LANES[game.lane + 1]) * -0.28
      body.current.rotation.z = lean
      body.current.rotation.x = -slide * 1.05 + game.fall * 1.25
      const bob = Math.abs(Math.sin(game.phase * 2)) * 0.05 * (1 - slide) * (air ? 0.2 : 1)
      body.current.position.y = 0.94 + bob - slide * 0.28
      shadow.current.position.y = 0.045 - game.y
      const shadowScale = Math.max(0.45, 1 - game.y * 0.35)
      shadow.current.scale.setScalar(shadowScale)
      shadow.current.material.opacity = 0.38 * (1 - game.fall * 0.5)
      shield.current.visible = game.shield
      shield.current.position.y = 1.05 - slide * 0.35
      shield.current.scale.setScalar(1 + Math.sin(game.time * 6) * 0.03)
    }
    if (root.current) {
      root.current.position.set(game.x, game.y, game.z)
      root.current.visible = game.invulnT > 0 ? Math.sin(game.time * 42) > 0 : true
    }
  })

  const bind = (key) => (mat) => {
    mats.current[key] = mat
  }

  return (
    <group ref={root}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]}>
        <circleGeometry args={[0.34, 20]} />
        <meshBasicMaterial color="#140810" transparent opacity={0.4} />
      </mesh>
      <pointLight position={[0, 2.4, -1.2]} intensity={1.6} distance={8} color="#fff0e4" />
      <mesh ref={shield} position={[0, 1.05, 0]}>
        <sphereGeometry args={[0.92, 24, 18]} />
        <meshStandardMaterial
          color="#8ff6ff"
          emissive="#67e7ff"
          emissiveIntensity={0.7}
          transparent
          opacity={0.16}
          roughness={0.05}
        />
      </mesh>
      <group ref={body} position={[0, 0.92, 0]}>
        <group ref={legL} position={[-0.15, 0, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <boxGeometry args={[0.15, 0.42, 0.15]} />
            <meshStandardMaterial ref={bind('skin')} color="#e7b08a" roughness={0.55} />
          </mesh>
          <group ref={shinL} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.18, 0.02]}>
              <boxGeometry args={[0.13, 0.36, 0.13]} />
              <meshStandardMaterial color="#f2f0ea" roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.38, 0.08]} userData={{ slot: 'accent' }}>
              <boxGeometry args={[0.16, 0.1, 0.3]} />
              <meshStandardMaterial ref={bind('shoe')} color="#ff4d7a" roughness={0.4} />
            </mesh>
          </group>
        </group>
        <group ref={legR} position={[0.15, 0, 0]}>
          <mesh position={[0, -0.22, 0]}>
            <boxGeometry args={[0.15, 0.42, 0.15]} />
            <meshStandardMaterial color="#e7b08a" roughness={0.55} />
          </mesh>
          <group ref={shinR} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.18, 0.02]}>
              <boxGeometry args={[0.13, 0.36, 0.13]} />
              <meshStandardMaterial color="#f4f1ea" roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.38, 0.08]} userData={{ slot: 'accent' }}>
              <boxGeometry args={[0.16, 0.1, 0.3]} />
              <meshStandardMaterial color="#ff4d7a" roughness={0.4} />
            </mesh>
          </group>
        </group>

        <mesh position={[0, 0.28, 0]} userData={{ slot: 'jersey' }}>
          <boxGeometry args={[0.46, 0.52, 0.24]} />
          <meshStandardMaterial ref={bind('jersey')} color="#2fe0c5" roughness={0.42} metalness={0.04} />
        </mesh>
        <mesh position={[0.2, 0.28, 0]} userData={{ slot: 'accent' }}>
          <boxGeometry args={[0.07, 0.52, 0.25]} />
          <meshStandardMaterial ref={bind('accent')} color="#ff4d7a" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[0.4, 0.16, 0.22]} />
          <meshStandardMaterial color="#24182f" roughness={0.7} />
        </mesh>

        <group ref={armL} position={[-0.32, 0.42, 0]}>
          <mesh position={[0, -0.16, 0]} userData={{ slot: 'jersey' }}>
            <boxGeometry args={[0.1, 0.32, 0.1]} />
            <meshStandardMaterial color="#2fe0c5" roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.36, 0.02]}>
            <boxGeometry args={[0.09, 0.26, 0.09]} />
            <meshStandardMaterial color="#e7b08a" roughness={0.55} />
          </mesh>
        </group>
        <group ref={armR} position={[0.32, 0.42, 0]}>
          <mesh position={[0, -0.16, 0]} userData={{ slot: 'jersey' }}>
            <boxGeometry args={[0.1, 0.32, 0.1]} />
            <meshStandardMaterial color="#2fe0c5" roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.36, 0.02]}>
            <boxGeometry args={[0.09, 0.26, 0.09]} />
            <meshStandardMaterial color="#e7b08a" roughness={0.55} />
          </mesh>
        </group>

        <mesh position={[0, 0.68, 0]}>
          <sphereGeometry args={[0.2, 20, 16]} />
          <meshStandardMaterial color="#e7b08a" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.78, -0.02]} scale={[1.05, 0.62, 1.05]} userData={{ slot: 'accent' }}>
          <sphereGeometry args={[0.2, 18, 12]} />
          <meshStandardMaterial color="#ff4d7a" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.74, 0.16]} rotation={[0.2, 0, 0]}>
          <boxGeometry args={[0.28, 0.035, 0.16]} />
          <meshStandardMaterial color="#241018" roughness={0.4} />
        </mesh>
        <group ref={pony} position={[0, 0.66, -0.16]}>
          <mesh position={[0, -0.12, -0.04]}>
            <boxGeometry args={[0.08, 0.28, 0.08]} />
            <meshStandardMaterial color="#3a2418" roughness={0.7} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
