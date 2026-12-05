import { useMemo, useRef, useState } from 'react'
import InfiniteCanvas from './components/InfiniteCanvas/InfiniteCanvas'
import Intro from './components/Intro/Intro'
import MusicPlayer from './components/MusicPlayer/MusicPlayer'
import type { MusicPlayerHandle, Track } from './components/MusicPlayer/MusicPlayer'
import { PHOTO_COUNT_KEY, PHOTO_NAMES, PHOTO_OPTIONS } from './photos'
import './App.css'

const BASE = import.meta.env.BASE_URL

// Di HP pakai versi 720px, di desktop 1024px supaya tetap ringan.
const IS_COARSE_POINTER =
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const PHOTO_DIR = IS_COARSE_POINTER ? 'photo/opt-720' : 'photo/opt-1024'

const allImages = PHOTO_NAMES.map((name) =>
  encodeURI(`${BASE}${PHOTO_DIR}/${name}.webp`)
)

const music = (file: string) => encodeURI(`${BASE}music/${file}`)

const tracks: Track[] = [
  {
    src: music('Barasuara - Terbuang Dalam Waktu (Official Video).mp3'),
    title: 'Terbuang Dalam Waktu',
    artist: 'Barasuara',
    cover: allImages[3],
  },
  {
    src: music('Perunggu - Ini Abadi (Video Lirik).mp3'),
    title: 'Ini Abadi',
    artist: 'Perunggu',
    cover: allImages[17],
  },
]

type PhotoCount = (typeof PHOTO_OPTIONS)[number]

// Pilihan terakhir disimpan supaya kunjungan berikutnya langsung memakai
// jumlah foto yang sama.
const readStoredCount = (): PhotoCount | null => {
  try {
    const value = Number(window.localStorage.getItem(PHOTO_COUNT_KEY))
    return (PHOTO_OPTIONS as readonly number[]).includes(value)
      ? (value as PhotoCount)
      : null
  } catch {
    return null
  }
}

export default function App() {
  const [started, setStarted] = useState(false)
  const [photoCount, setPhotoCount] = useState<PhotoCount | null>(readStoredCount)
  const playerRef = useRef<MusicPlayerHandle>(null)

  const images = useMemo(
    () => (photoCount ? allImages.slice(0, photoCount) : []),
    [photoCount]
  )

  // Saat belum memilih, canvas di belakang intro cukup memakai 50 foto.
  const canvasImages = useMemo(
    () => allImages.slice(0, photoCount ?? PHOTO_OPTIONS[0]),
    [photoCount]
  )

  const handleSelectCount = (value: number) => {
    const count = PHOTO_OPTIONS.find((option) => option === value)
    if (!count) return
    setPhotoCount(count)
    try {
      window.localStorage.setItem(PHOTO_COUNT_KEY, String(count))
    } catch {
      // localStorage bisa diblokir; pilihan tetap berlaku untuk sesi ini.
    }
  }

  const handleEnter = () => {
    // play() dipanggil langsung saat klik supaya browser HP mengizinkan musik
    playerRef.current?.play()
    setStarted(true)
  }

  return (
    <>
      <InfiniteCanvas
        images={canvasImages}
        started={started}
      />

      <Intro
        images={images}
        count={photoCount}
        options={PHOTO_OPTIONS}
        eyebrow='xiirpl2'
        title='Kenangan'
        subtitle='Potongan waktu yang ingin selalu kita simpan.'
        onSelectCount={handleSelectCount}
        onEnter={handleEnter}
      />

      {started && (
        <p className='nav-hint' aria-hidden='true'>
          <span className='hint-touch'>
            Geser untuk menjelajah · Cubit untuk zoom
          </span>
          <span className='hint-mouse'>
            Drag untuk menjelajah · Scroll untuk zoom
          </span>
        </p>
      )}

      <MusicPlayer ref={playerRef} tracks={tracks} visible={started} />
    </>
  )
}