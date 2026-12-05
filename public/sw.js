const CACHE_NAME = 'xiirpl2-v1'
const ASSETS_TO_CACHE = [
  '/',
  '/favicon.svg',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/apple-touch-icon.png',
  '/site.webmanifest',
  '/og-image.jpg',
  '/music/Barasuara - Terbuang Dalam Waktu (Official Video).mp3',
  '/music/Perunggu - Ini Abadi (Video Lirik).mp3',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE)
    })
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key)
          }
        })
      )
    })
  )
})

self.addEventListener('fetch', (event) => {
  // hanya cache GET requests ke halaman HTML dan aset statis
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return
  }

  const url = new URL(event.request.url)

  // cache-first untuk aset statis (gambar, musik, CSS, JS)
  if (url.pathname.startsWith('/photo/') || url.pathname.startsWith('/music/') || url.pathname.endsWith('.webp') || url.pathname.endsWith('.jpg') || url.pathname.endsWith('.mp3')) {
    event.respondWith(
      caches.match(event.request).then((response) => {
        return response || fetch(event.request)
      })
    )
    return
  }

  // network-first untuk halaman HTML
  event.respondWith(
    fetch(event.request).then((networkResponse) => {
      // simpan salinan ke cache untuk penggunaan selanjutnya
      const responseClone = networkResponse.clone()
      caches.open(CACHE_NAME).then((cache) => {
        cache.put(event.request, responseClone).catch(() => {})
      })
      return networkResponse
    }).catch(() => {
      // fallback ke cache jika jaringan gagal
      return caches.match(event.request).then((cachedResponse) => {
        return cachedResponse || caches.match('/')
      })
    })
  )
})