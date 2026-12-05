import * as THREE from 'three'

// ===== Pengaturan dunia =====
export const CHUNK_SIZE = 110 // ukuran satu chunk (x, y, z)
export const RENDER_RADIUS_XY = 2 // jumlah chunk ke kiri/kanan/atas/bawah kamera
export const RENDER_DEPTH = 2 // jumlah chunk ke depan kamera
export const PLANES_PER_CHUNK: [number, number] = [3, 5] // min & max foto per chunk
export const PLANE_HEIGHT: [number, number] = [14, 28] // min & max tinggi foto (unit world)

// Fade berdasarkan jarak agar tidak ada foto yang "muncul tiba-tiba"
export const FADE_FAR_START = CHUNK_SIZE * 1.1
export const FADE_FAR_END = CHUNK_SIZE * 1.9
export const FADE_NEAR_START = 1
export const FADE_NEAR_END = 14

// Geometry dipakai bersama oleh semua foto (hemat memori)
export const PLANE_GEOMETRY = new THREE.PlaneGeometry(1, 1)

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Hash deterministik untuk koordinat chunk -> layout selalu sama
export const hash3 = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

export const mulberry32 = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export type PlaneData = {
  id: string
  position: [number, number, number]
  size: number
  mediaIndex: number
}

// Membuat posisi foto di dalam satu chunk
export const generateChunkPlanes = (
  cx: number,
  cy: number,
  cz: number,
  mediaCount: number
): PlaneData[] => {
  const rand = mulberry32(hash3(cx, cy, cz))
  const [min, max] = PLANES_PER_CHUNK
  const count = min + Math.floor(rand() * (max - min + 1))
  const planes: PlaneData[] = []

  for (let i = 0; i < count; i++) {
    const size = PLANE_HEIGHT[0] + rand() * (PLANE_HEIGHT[1] - PLANE_HEIGHT[0])
    let x: number, y: number, z: number
    let attempt = 0
    // coba beberapa kali supaya foto tidak saling tumpuk
    do {
      x = (cx + 0.1 + rand() * 0.8) * CHUNK_SIZE
      y = (cy + 0.1 + rand() * 0.8) * CHUNK_SIZE
      z = (cz + rand()) * CHUNK_SIZE
      attempt++
    } while (
      attempt < 12 &&
      planes.some(
        (p) =>
          Math.abs(p.position[0] - x) < (p.size + size) * 0.9 &&
          Math.abs(p.position[1] - y) < (p.size + size) * 0.9 &&
          Math.abs(p.position[2] - z) < CHUNK_SIZE * 0.35
      )
    )

    planes.push({
      id: `${cx}:${cy}:${cz}:${i}`,
      position: [x, y, z],
      size,
      // hash per-foto agar semua foto muncul merata di seluruh canvas
      mediaIndex: hash3(cx * 7 + i, cy * 13 - i, cz * 3 + i * 31) % mediaCount,
    })
  }
  return planes
}

// ===== Loader texture dengan cache =====
type LoadedTexture = { texture: THREE.Texture; aspect: number }

// Foto diperkecil agar ringan. Di perangkat sentuh (HP) batasnya lebih kecil
// supaya pemakaian memori GPU tidak berlebihan.
const MAX_TEXTURE_SIZE =
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
    ? 768
    : 1024

const promiseCache = new Map<string, Promise<LoadedTexture>>()
export const textureCache = new Map<string, LoadedTexture>()

export const loadTexture = (src: string): Promise<LoadedTexture> => {
  const cached = promiseCache.get(src)
  if (cached) return cached
  const promise = new Promise<LoadedTexture>((resolve, reject) => {
    // kalau gagal, hapus dari cache supaya bisa dicoba ulang
    const fail = (err: Error) => {
      promiseCache.delete(src)
      reject(err)
    }

    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      // Foto dari HP sering punya info rotasi (EXIF). WebGL mengabaikannya,
      // sehingga foto tampil menyamping. Dengan menggambar ke canvas dulu,
      // browser sudah memutar foto sesuai EXIF.
      const w = img.naturalWidth
      const h = img.naturalHeight
      const scale = Math.min(1, MAX_TEXTURE_SIZE / Math.max(w, h))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) return fail(new Error('Canvas 2D tidak tersedia'))
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      const result = { texture, aspect: canvas.width / canvas.height || 1 }
      textureCache.set(src, result)
      resolve(result)
    }
    img.onerror = () => fail(new Error(`Gagal memuat gambar: ${src}`))
    img.src = src
  })
  promiseCache.set(src, promise)
  return promise
}