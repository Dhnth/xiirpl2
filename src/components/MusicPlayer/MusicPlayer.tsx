import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { CSSProperties, Ref } from 'react'
import './MusicPlayer.css'

export type Track = {
  src: string
  title: string
  artist: string
  /** foto untuk label piringan hitam */
  cover?: string
}

export type MusicPlayerHandle = {
  play: () => void
}

type MusicPlayerProps = {
  tracks: Track[]
  /** muncul setelah intro selesai */
  visible: boolean
  ref?: Ref<MusicPlayerHandle>
}

/* ---------- Ikon ---------- */
const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
  </svg>
)
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
  </svg>
)
const NextIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 6.2v11.6a.8.8 0 0 0 1.25.66L14.5 12.7a.8.8 0 0 0 0-1.32L6.25 5.54A.8.8 0 0 0 5 6.2z" fill="currentColor" />
    <rect x="16.5" y="5.5" width="2.5" height="13" rx="1" fill="currentColor" />
  </svg>
)

/* ---------- Piringan hitam ---------- */
function Disc({ cover }: { cover?: string }) {
  return (
    <span className="mp-disc-wrap" aria-hidden="true">
      <span className="mp-disc">
        <span
          className="mp-disc-label"
          style={cover ? { backgroundImage: `url("${cover}")` } : undefined}
        />
      </span>
    </span>
  )
}

const Equalizer = () => (
  <span className="mp-eq" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
)

/* ---------- Player ---------- */
export default function MusicPlayer({ tracks, visible, ref }: MusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const wantPlay = useRef(false)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [open, setOpen] = useState(false)

  const track = tracks[index]
  const progress = duration ? (time / duration) * 100 : 0

  const play = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    wantPlay.current = true
    a.play().catch(() => {
      // browser menolak autoplay -> tunggu user menekan tombol play
      wantPlay.current = false
    })
  }, [])

  const pause = useCallback(() => {
    wantPlay.current = false
    audioRef.current?.pause()
  }, [])

  const toggle = () => (playing ? pause() : play())

  const next = useCallback(() => setIndex((i) => (i + 1) % tracks.length), [tracks.length])

  const prev = useCallback(() => {
    const a = audioRef.current
    if (a && a.currentTime > 3) {
      a.currentTime = 0
      return
    }
    setIndex((i) => (i - 1 + tracks.length) % tracks.length)
  }, [tracks.length])

  // dipanggil dari tombol "Buka Kenangan" (harus dari klik user agar boleh bunyi)
  useImperativeHandle(ref, () => ({ play }), [play])

  // ganti lagu -> lanjut putar kalau sebelumnya sedang diputar
  useEffect(() => {
    if (wantPlay.current) audioRef.current?.play().catch(() => {})
  }, [index])

  // kontrol di lock screen / notifikasi HP
  useEffect(() => {
    if (!('mediaSession' in navigator) || !track) return
    if (typeof MediaMetadata === 'undefined') return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: 'Kenangan',
      artwork: track.cover ? [{ src: track.cover, sizes: '512x512', type: 'image/jpeg' }] : [],
    })
    navigator.mediaSession.setActionHandler('play', play)
    navigator.mediaSession.setActionHandler('pause', pause)
    navigator.mediaSession.setActionHandler('nexttrack', next)
    navigator.mediaSession.setActionHandler('previoustrack', prev)
  }, [track, play, pause, next, prev])

  // Escape mengecilkan player
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!track) return null

  return (
    <>
      <audio
        ref={audioRef}
        src={track.src}
        preload="metadata"
        onLoadStart={() => {
          setTime(0)
          setDuration(0)
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={next}
      />

      {/*
        Satu wadah yang berubah ukuran:
        - kecil  : hanya piringan di kanan bawah
        - sedang : melebar ke kiri, isi muncul bertahap
        Piringan selalu diam di kanan sebagai tombol buka/tutup.
      */}
      <div
        className={`mp ${visible ? 'is-visible' : ''} ${open ? 'is-open' : ''} ${playing ? 'is-playing' : ''}`}
        style={{ '--p': `${progress}%` } as CSSProperties}
        aria-hidden={!visible}
        inert={!visible}
      >
        <div className="mp-body" aria-hidden={!open} inert={!open}>
          <button className="mp-info" onClick={() => setOpen(false)} aria-label="Kecilkan pemutar musik">
            <span className="mp-title">{track.title}</span>
            <span className="mp-artist">
              {playing && <Equalizer />}
              {track.artist}
            </span>
          </button>

          <button className="mp-btn mp-btn-play" onClick={toggle} aria-label={playing ? 'Jeda' : 'Putar'}>
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>

          <button className="mp-btn mp-btn-next" onClick={next} aria-label="Lagu berikutnya">
            <NextIcon />
          </button>

          <span className="mp-progress" aria-hidden="true" />
        </div>

        <button
          className="mp-toggle"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? 'Kecilkan pemutar musik' : 'Buka pemutar musik'}
          aria-expanded={open}
        >
          <Disc cover={track.cover} />
        </button>
      </div>
    </>
  )
}