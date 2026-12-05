import { useEffect, useMemo, useState } from 'react'
import './Intro.css'
import { loadTexture } from '../InfiniteCanvas/utils'

type IntroProps = {
  /** foto yang sedang dipilih (kosong sebelum pengguna memilih jumlah) */
  images: string[]
  /** semua foto, dipakai untuk tumpukan polaroid di layar pembuka */
  count: number | null
  options: readonly number[]
  eyebrow?: string
  title?: string
  subtitle?: string
  onSelectCount: (count: number) => void
  onEnter: () => void
}

const MIN_LOADING_MS = 1800 // supaya animasi polaroid sempat terlihat
// Cukup satu batch kecil untuk pratinjau; foto lain diunduh saat dibutuhkan
// oleh canvas supaya kunjungan pertama tidak menyedot banyak data.
const PRELOAD_COUNT = 6

// posisi 3 polaroid: [geser saat siap, rotasi awal, rotasi saat siap, delay]
const STACK = [
  { x: '-34%', r0: '-4deg', r1: '-11deg', d: '0.15s' },
  { x: '34%', r0: '5deg', r1: '10deg', d: '0.35s' },
  { x: '0%', r0: '-1deg', r1: '-2deg', d: '0.55s' },
]

export default function Intro({
  images,
  count,
  options,
  eyebrow = 'xiirpl2',
  title = 'Kenangan',
  subtitle = 'Potongan waktu yang ingin selalu kita simpan.',
  onSelectCount,
  onEnter,
}: IntroProps) {
  // status muat disimpan bersama kunci jumlah foto, jadi saat pilihan berubah
  // nilai lama otomatis dianggap belum siap tanpa reset sinkron di effect.
  const loadKey = count === null ? 'none' : String(count)
  const [loadState, setLoadState] = useState({ key: 'none', loaded: 0, ready: false })
  const { loaded, ready } =
    loadState.key === loadKey ? loadState : { loaded: 0, ready: false }
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  const preloadImages = useMemo(() => images.slice(0, PRELOAD_COUNT), [images])
  const preloadTotal = preloadImages.length
  const stackPhotos = useMemo(
    () =>
      STACK.map(
        (_, i) => images[Math.floor((i + 1) * (images.length / 4)) % images.length]
      ),
    [images]
  )

  // hanya memuat beberapa foto awal (hasilnya dipakai ulang oleh canvas)
  useEffect(() => {
    if (count === null || preloadImages.length === 0) return

    let alive = true
    let loadedCount = 0
    const tasks = preloadImages.map((src) =>
      loadTexture(src)
        .catch(() => null)
        .finally(() => {
          if (!alive) return
          loadedCount++
          setLoadState({ key: loadKey, loaded: loadedCount, ready: false })
        })
    )
    const minDelay = new Promise((r) => setTimeout(r, MIN_LOADING_MS))
    Promise.all([Promise.all(tasks), minDelay]).then(() => {
      if (alive) {
        setLoadState({ key: loadKey, loaded: preloadImages.length, ready: true })
      }
    })
    return () => {
      alive = false
    }
  }, [preloadImages, count, loadKey])

  const handleEnter = () => {
    if (!ready || leaving || count === null) return
    setLeaving(true)
    onEnter()
    window.setTimeout(() => setGone(true), 1700)
  }

  if (gone) return null

  const progress = preloadTotal ? loaded / preloadTotal : 1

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
              style={{
                '--x': p.x,
                '--r0': p.r0,
                '--r1': p.r1,
                '--d': p.d,
              } as React.CSSProperties}
            >
              <div className="intro-photo-inner">
                <img src={stackPhotos[i]} alt="" draggable={false} />
              </div>
            </div>
          ))}
        </div>

        <p className="intro-eyebrow reveal" style={{ '--d': '0.7s' } as React.CSSProperties}>
          {eyebrow}
        </p>
        <h1 className="intro-title reveal" style={{ '--d': '0.85s' } as React.CSSProperties}>
          {title}
        </h1>
        <p className="intro-subtitle reveal" style={{ '--d': '1s' } as React.CSSProperties}>
          {subtitle}
        </p>

        <div className="intro-picker reveal" style={{ '--d': '1.15s' } as React.CSSProperties}>
          <p className="intro-picker-label">Pilih jumlah foto</p>
          <div className="intro-options" role="group" aria-label="Jumlah foto">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                className={`intro-option ${count === option ? 'is-active' : ''}`}
                aria-pressed={count === option}
                onClick={() => onSelectCount(option)}
              >
                <span className="intro-option-num">{option}</span>
                <span className="intro-option-unit">foto</span>
              </button>
            ))}
          </div>
        </div>

        <div className="intro-status reveal" style={{ '--d': '1.3s' } as React.CSSProperties}>
          {count !== null && (
            <div className={`intro-loader ${ready ? 'is-hidden' : ''}`}>
              <div className="intro-bar">
                <span style={{ '--p': `${progress * 100}%` } as React.CSSProperties} />
              </div>
              <span className="intro-count">Menyiapkan kenangan…</span>
            </div>
          )}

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