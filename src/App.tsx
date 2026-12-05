import { useRef, useState } from 'react'
import InfiniteCanvas from './components/InfiniteCanvas/InfiniteCanvas'
import Intro from './components/Intro/Intro'
import MusicPlayer from './components/MusicPlayer/MusicPlayer'
import type { MusicPlayerHandle, Track } from './components/MusicPlayer/MusicPlayer'
import './App.css'

const BASE = import.meta.env.BASE_URL

// 50 foto terpilih, diurutkan dari file asli yang paling kecil.
// Versi WebP yang dipakai ada di public/photo/opt-1024 dan opt-720.
const PHOTO_NAMES = [
  'IMG-20260729-WA0001',
  'IMG-20260811-WA0158',
  'IMG-20260812-WA0061',
  'IMG-20260812-WA0072',
  'IMG-20260812-WA0076',
  'IMG-20260814-WA0065',
  'IMG-20260814-WA0074',
  'IMG-20260911-WA0002',
  'IMG-20260917-WA0060',
  'IMG-20260922-WA0010',
  'IMG-20261003-WA0021',
  'IMG-20261003-WA0025',
  'IMG-20261003-WA0029',
  'IMG-20261003-WA0030',
  'IMG-20261003-WA0033',
  'IMG-20261016-WA0043',
  'IMG-20261104-WA0052',
  'IMG-20261104-WA0057',
  'IMG-20261104-WA0059',
  'IMG-20261104-WA0064',
  'IMG-20261104-WA0066',
  'IMG-20261104-WA0067',
  'IMG-20261104-WA0068',
  'IMG-20261104-WA0069',
  'IMG-20261104-WA0074',
  'IMG-20261104-WA0079',
  'IMG-20261104-WA0080',
  'IMG-20261104-WA0082',
  'IMG-20261105-WA0090',
  'IMG-20261105-WA0094',
  'IMG-20261115-WA0063',
  'IMG-20261119-WA0015',
  'IMG-20261202-WA0024',
  'IMG-20261202-WA0075',
  'IMG-20261202-WA0077',
  'IMG-20261202-WA0079',
  'IMG-20261202-WA0129',
  'IMG-20261202-WA0130',
  'IMG-20261202-WA0131',
  'IMG-20261202-WA0132',
  'IMG-20261203-WA0255',
  'IMG-20261203-WA0256',
  'pm_1754188764516_cmp',
  'pm_1754188945858_cmp',
  'pm_1754189029354_cmp',
  'pm_1754189075739_cmp',
  'pm_1754189076392_cmp',
  'pm_1754189076392_cmp_1',
  'pm_1754189123161_cmp',
  'pm_1771946874885_cmp',
]

// Di HP pakai versi 720px, di desktop 1024px supaya tetap ringan.
const IS_COARSE_POINTER =
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const PHOTO_DIR = IS_COARSE_POINTER ? 'photo/opt-720' : 'photo/opt-1024'

const images = PHOTO_NAMES.map((name) =>
  encodeURI(`${BASE}${PHOTO_DIR}/${name}.webp`)
)

const music = (file: string) => encodeURI(`${BASE}music/${file}`)

const tracks: Track[] = [
  {
    src: music('Barasuara - Terbuang Dalam Waktu (Official Video).mp3'),
    title: 'Terbuang Dalam Waktu',
    artist: 'Barasuara',
    cover: images[3],
  },
  {
    src: music('Perunggu - Ini Abadi (Video Lirik).mp3'),
    title: 'Ini Abadi',
    artist: 'Perunggu',
    cover: images[17],
  },
]

export default function App() {
  const [started, setStarted] = useState(false)
  const playerRef = useRef<MusicPlayerHandle>(null)

  const handleEnter = () => {
    // play() dipanggil langsung saat klik supaya browser HP mengizinkan musik
    playerRef.current?.play()
    setStarted(true)
  }

  return (
    <>
      <InfiniteCanvas images={images} started={started} />

      <Intro
        images={images}
        eyebrow="xiirpl2"
        title="Kenangan"
        subtitle="Potongan waktu yang ingin selalu kita simpan."
        onEnter={handleEnter}
      />

      {started && (
        <p className="nav-hint" aria-hidden="true">
          <span className="hint-touch">Geser untuk menjelajah · Cubit untuk zoom</span>
          <span className="hint-mouse">Drag untuk menjelajah · Scroll untuk zoom</span>
        </p>
      )}

      <MusicPlayer ref={playerRef} tracks={tracks} visible={started} />
    </>
  )
}