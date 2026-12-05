import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  CHUNK_SIZE,
  RENDER_RADIUS_XY,
  RENDER_DEPTH,
  FADE_FAR_START,
  FADE_FAR_END,
  FADE_NEAR_START,
  FADE_NEAR_END,
  PLANE_GEOMETRY,
  smoothstep,
  generateChunkPlanes,
  loadTexture,
  textureCache,
} from './utils'
import { createFramedPhotoMaterial } from './framedMaterial'
import './InfiniteCanvas.css'

type Vec3 = [number, number, number]

// Animasi masuk: kamera mulai dari belakang lalu "terbang" masuk ke tengah foto
const INTRO_Z = CHUNK_SIZE * 1.8
const INTRO_DURATION = 3.2 // detik
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

// Batasi resolusi render di perangkat sentuh agar tidak terlalu berat,
// sementara desktop tetap tajam.
const IS_COARSE_POINTER =
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const MAX_DPR = IS_COARSE_POINTER ? 1.5 : 2

/* ---------------- Satu foto ---------------- */
type MediaPlaneProps = { position: Vec3; size: number; src: string }

const MediaPlane = memo(function MediaPlane({ position, size, src }: MediaPlaneProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const materialRef = useRef<THREE.MeshBasicMaterial | null>(null)
  const fadeIn = useRef(0)
  const [loaded, setLoaded] = useState(() => textureCache.get(src) ?? null)

  useEffect(() => {
    if (loaded) return
    let alive = true
    loadTexture(src)
      .then((res) => {
        if (alive) setLoaded(res)
      })
      .catch(() => console.warn('Gagal memuat gambar:', src))
    return () => {
      alive = false
    }
  }, [src, loaded])

  const framed = useMemo(() => {
    if (!loaded) return null
    const photoHeight = size
    const photoWidth = size * loaded.aspect
    // Frame proporsional: tetap terlihat di foto kecil maupun besar.
    const frame = Math.max(0.55, size * 0.042)
    const shadow = frame * 0.9

    return createFramedPhotoMaterial({
      map: loaded.texture,
      photoWidth,
      photoHeight,
      frame,
      shadow,
    })
  }, [loaded, size])

  useEffect(() => {
    materialRef.current = framed?.material ?? null
    if (!framed) return
    return () => framed.material.dispose()
  }, [framed])

  useFrame((state, delta) => {
    const mesh = meshRef.current
    const mat = materialRef.current
    if (!mesh || !mat) return

    fadeIn.current = Math.min(1, fadeIn.current + delta * 2)

    const cam = state.camera.position
    const dist = cam.distanceTo(mesh.position)
    const depth = cam.z - mesh.position.z // positif = di depan kamera

    const far = 1 - smoothstep(FADE_FAR_START, FADE_FAR_END, dist)
    const near = smoothstep(FADE_NEAR_START, FADE_NEAR_END, depth)
    const opacity = fadeIn.current * far * near

    mat.opacity = opacity
    mesh.visible = opacity > 0.002
  })

  if (!framed) return null

  return (
    <mesh
      ref={meshRef}
      position={position}
      scale={[framed.planeWidth, framed.planeHeight, 1]}
      geometry={PLANE_GEOMETRY}
      material={framed.material}
    />
  )
})

/* ---------------- Satu chunk ---------------- */
type ChunkProps = { cx: number; cy: number; cz: number; images: string[] }

const Chunk = memo(function Chunk({ cx, cy, cz, images }: ChunkProps) {
  const planes = useMemo(
    () => generateChunkPlanes(cx, cy, cz, images.length),
    [cx, cy, cz, images.length]
  )
  return (
    <group>
      {planes.map((p) => (
        <MediaPlane key={p.id} position={p.position} size={p.size} src={images[p.mediaIndex]} />
      ))}
    </group>
  )
})

/* ---------------- Kontrol kamera ---------------- */
type RigState = {
  target: THREE.Vector3
  velocity: THREE.Vector2
  dragging: boolean
  lastX: number
  lastY: number
  pointers: Map<number, { x: number; y: number }>
  pinchDist: number
  keys: Set<string>
  chunkKey: string
  phase: 'idle' | 'intro' | 'ready'
  introT: number
}

type CameraRigProps = { started: boolean; onChunkChange: (c: Vec3) => void }

const createRigState = (camera: THREE.Camera): RigState => ({
  target: camera.position.clone(),
  velocity: new THREE.Vector2(),
  dragging: false,
  lastX: 0,
  lastY: 0,
  pointers: new Map(),
  pinchDist: 0,
  keys: new Set(),
  chunkKey: '',
  phase: 'idle',
  introT: 0,
})

function CameraRig({ started, onChunkChange }: CameraRigProps) {
  const { camera, gl } = useThree()
  const perspective = camera as THREE.PerspectiveCamera

  const stateRef = useRef<RigState | null>(null)
  if (stateRef.current == null) {
    stateRef.current = createRigState(camera)
  }

  // Kamera selalu menghadap lurus ke depan (ke arah -z), tegak lurus dengan foto
  useEffect(() => {
    camera.rotation.set(0, 0, 0)
    camera.updateMatrixWorld()
  }, [camera])

  // mulai animasi masuk saat tombol "Buka Kenangan" ditekan
  useEffect(() => {
    const s = stateRef.current
    if (s && started && s.phase === 'idle') {
      s.phase = 'intro'
      s.introT = 0
    }
  }, [started])

  useEffect(() => {
    const s = stateRef.current
    if (!s) return

    const el = gl.domElement
    const tmp = new THREE.Vector2()

    // berapa unit world per 1 pixel (pada kedalaman referensi)
    const worldPerPixel = () =>
      (2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) * 60) / el.clientHeight

    const pinchDistance = () => {
      const [a, b] = [...s.pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const onDown = (e: PointerEvent) => {
      if (s.phase !== 'ready') return
      el.setPointerCapture(e.pointerId)
      s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (s.pointers.size === 1) {
        s.dragging = true
        s.lastX = e.clientX
        s.lastY = e.clientY
        s.velocity.set(0, 0)
        el.classList.add('is-dragging')
      } else if (s.pointers.size === 2) {
        s.dragging = false
        s.pinchDist = pinchDistance()
      }
    }

    const onMove = (e: PointerEvent) => {
      if (!s.pointers.has(e.pointerId)) return
      s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (s.pointers.size === 2) {
        const d = pinchDistance()
        s.target.z -= (d - s.pinchDist) * 0.35
        s.pinchDist = d
        return
      }
      if (!s.dragging) return

      const wpp = worldPerPixel()
      const dx = -(e.clientX - s.lastX) * wpp
      const dy = (e.clientY - s.lastY) * wpp
      s.target.x += dx
      s.target.y += dy
      s.velocity.lerp(tmp.set(dx, dy), 0.5)
      s.lastX = e.clientX
      s.lastY = e.clientY
    }

    const onUp = (e: PointerEvent) => {
      s.pointers.delete(e.pointerId)
      if (s.pointers.size === 0) {
        s.dragging = false
        el.classList.remove('is-dragging')
      } else if (s.pointers.size === 1) {
        const [p] = [...s.pointers.values()]
        s.dragging = true
        s.lastX = p.x
        s.lastY = p.y
        s.velocity.set(0, 0)
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (s.phase !== 'ready') return
      const scale = e.deltaMode === 1 ? 16 : 1
      const dz = THREE.MathUtils.clamp(e.deltaY * scale, -120, 120)
      // scroll ke bawah = masuk ke dalam (maju ke arah -z)
      s.target.z -= dz * 0.12
    }

    const isTyping = () => {
      const t = document.activeElement as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTyping()) s.keys.add(e.key.toLowerCase())
    }
    const onKeyUp = (e: KeyboardEvent) => {
      s.keys.delete(e.key.toLowerCase())
    }
    const onBlur = () => s.keys.clear()

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [gl, perspective])

  const moveCamera = (s: RigState, delta: number) => {
    // keyboard: WASD / panah untuk gerak, Q/E turun/naik
    const speed = 70 * delta
    const k = s.keys
    if (k.has('w') || k.has('arrowup')) s.target.z -= speed
    if (k.has('s') || k.has('arrowdown')) s.target.z += speed
    if (k.has('a') || k.has('arrowleft')) s.target.x -= speed
    if (k.has('d') || k.has('arrowright')) s.target.x += speed
    if (k.has('q')) s.target.y -= speed
    if (k.has('e')) s.target.y += speed

    // inersia setelah drag dilepas
    if (!s.dragging) {
      s.target.x += s.velocity.x
      s.target.y += s.velocity.y
      s.velocity.multiplyScalar(Math.pow(0.92, delta * 60))
    }

    // gerak kamera halus menuju target
    camera.position.lerp(s.target, 1 - Math.exp(-delta * 6))
  }

  const checkChunk = (s: RigState) => {
    // cek apakah kamera pindah chunk -> chunk baru dibuat (infinite)
    const cx = Math.floor(camera.position.x / CHUNK_SIZE)
    const cy = Math.floor(camera.position.y / CHUNK_SIZE)
    const cz = Math.floor(camera.position.z / CHUNK_SIZE)
    const key = `${cx},${cy},${cz}`
    if (key !== s.chunkKey) {
      s.chunkKey = key
      onChunkChange([cx, cy, cz])
    }
  }

  // Animasi kamera three.js memang imperatif (diubah langsung tiap frame),
  // jadi aturan immutability React tidak berlaku untuk blok ini.
  /* eslint-disable react-hooks/immutability */
  useFrame((_, rawDelta) => {
    const s = stateRef.current
    if (!s) return

    const delta = Math.min(rawDelta, 0.05)

    if (s.phase === 'intro') {
      s.introT = Math.min(1, s.introT + delta / INTRO_DURATION)
      camera.position.z = INTRO_Z * (1 - easeInOutCubic(s.introT))
      s.target.copy(camera.position)
      if (s.introT >= 1) s.phase = 'ready'
    } else if (s.phase === 'ready') {
      moveCamera(s, delta)
    }

    checkChunk(s)
  })
  /* eslint-enable react-hooks/immutability */

  return null
}

/* ---------------- Scene ---------------- */
function Scene({ images, started }: { images: string[]; started: boolean }) {
  const [center, setCenter] = useState<Vec3>([0, 0, 0])
  const handleChunkChange = useCallback((c: Vec3) => setCenter(c), [])

  const chunks = useMemo(() => {
    const [cx, cy, cz] = center
    const list: Vec3[] = []
    for (let dz = -RENDER_DEPTH; dz <= 0; dz++)
      for (let dx = -RENDER_RADIUS_XY; dx <= RENDER_RADIUS_XY; dx++)
        for (let dy = -RENDER_RADIUS_XY; dy <= RENDER_RADIUS_XY; dy++)
          list.push([cx + dx, cy + dy, cz + dz])
    return list
  }, [center])

  return (
    <>
      <CameraRig started={started} onChunkChange={handleChunkChange} />
      {chunks.map(([x, y, z]) => (
        <Chunk key={`${x},${y},${z}`} cx={x} cy={y} cz={z} images={images} />
      ))}
    </>
  )
}

/* ---------------- Komponen utama ---------------- */
export type InfiniteCanvasProps = {
  images: string[]
  /** true = jalankan animasi masuk & aktifkan kontrol */
  started?: boolean
  background?: string
}

export default function InfiniteCanvas({
  images,
  started = true,
  background = '#f2f1ee',
}: InfiniteCanvasProps) {
  if (images.length === 0) return null

  return (
    <div className="infinite-canvas" style={{ background }}>
      <Canvas
        dpr={[1, MAX_DPR]}
        camera={{
          position: [CHUNK_SIZE / 2, CHUNK_SIZE / 2, INTRO_Z],
          // rotation wajib diisi: tanpa ini R3F otomatis memutar kamera ke titik (0,0,0)
          rotation: [0, 0, 0],
          fov: 60,
          near: 0.1,
          far: 1000,
        }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[background]} />
        <Scene images={images} started={started} />
      </Canvas>
    </div>
  )
}