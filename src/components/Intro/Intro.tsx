import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { loadTexture } from '../InfiniteCanvas/utils'
import './Intro.css'

type IntroProps = {
  images: string[]
  eyebrow?: string
  title?: string
  subtitle?: string
  onEnter: () => void
}

const MIN_LOADING_MS = 1800 // supaya animasi polaroid sempat terlihat

// posisi 3 polaroid: [geser saat siap, rotasi awal, rotasi saat siap, delay]
const STACK = [
  { x: '-34%', r0: '-4deg', r1: '-11deg', d: '0.15s' },
  { x: '34%', r0: '5deg', r1: '10deg', d: '0.35s' },
  { x: '0%', r0: '-1deg', r1: '-2deg', d: '0.55s' },
]

export default function Intro({
  images,
  eyebrow = 'xiirpl2',
  title = 'Kenangan',
  subtitle = 'Potongan waktu yang ingin selalu kita simpan.',
  onEnter,
}: IntroProps) {
  const [loaded, setLoaded] = useState(0)
  const [ready, setReady] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  const total = images.length
  const stackPhotos = useMemo(
    () => STACK.map((_, i) => images[Math.floor((i + 1) * (total / 4)) % total]),
    [images, total]
  )

  // memuat semua foto (hasilnya dipakai ulang oleh canvas, jadi tidak dimuat dua kali)
  useEffect(() => {
    let alive = true
    let count = 0
    const tasks = images.map((src) =>
      loadTexture(src)
        .catch(() => null)
        .finally(() => {
          if (!alive) return
          count++
          setLoaded(count)
        })
    )
    const minDelay = new Promise((r) => setTimeout(r, MIN_LOADING_MS))
    Promise.all([Promise.all(tasks), minDelay]).then(() => {
      if (alive) setReady(true)
    })
    return () => {
      alive = false
    }
  }, [images])

  const handleEnter = () => {
    if (!ready || leaving) return
    setLeaving(true)
    onEnter()
    window.setTimeout(() => setGone(true), 1700)
  }

  if (gone) return null

  const progress = total ? loaded / total : 1

  return (
    <div
      className={`intro ${ready ? 'is-ready' : ''} ${leaving ? 'is-leaving' : ''}`}
      aria-hidden={leaving}
    >
      <div className="intro-inner">
        <div className="intro-stack" aria-hidden="true">
          {STACK.map((p, i) => (
            <div
              key={i}
              className="intro-photo"
              style={{ '--x': p.x, '--r0': p.r0, '--r1': p.r1, '--d': p.d } as CSSProperties}
            >
              <div className="intro-photo-inner">
                <img src={stackPhotos[i]} alt="" draggable={false} />
              </div>
            </div>
          ))}
        </div>

        <p className="intro-eyebrow reveal" style={{ '--d': '0.7s' } as CSSProperties}>
          {eyebrow}
        </p>
        <h1 className="intro-title reveal" style={{ '--d': '0.85s' } as CSSProperties}>
          {title}
        </h1>
        <p className="intro-subtitle reveal" style={{ '--d': '1s' } as CSSProperties}>
          {subtitle}
        </p>

        <div className="intro-status reveal" style={{ '--d': '1.15s' } as CSSProperties}>
          <div className={`intro-loader ${ready ? 'is-hidden' : ''}`}>
            <div className="intro-bar">
              <span style={{ '--p': `${progress * 100}%` } as CSSProperties} />
            </div>
            <span className="intro-count">
              Memuat kenangan · {String(loaded).padStart(2, '0')}/{String(total).padStart(2, '0')}
            </span>
          </div>

          <div className={`intro-action ${ready ? 'is-shown' : ''}`}>
            <button className="intro-enter" onClick={handleEnter} tabIndex={ready ? 0 : -1}>
              <span>Buka Kenangan</span>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="intro-hint">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Nyalakan suara untuk pengalaman terbaik
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}