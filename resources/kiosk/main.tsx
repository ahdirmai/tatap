import { createRoot } from 'react-dom/client'
import { KioskApp } from './KioskApp'
import { openKioskQueue } from './queue'

const container = document.getElementById('kiosk-root')
if (container === null) {
  throw new Error('Kiosk root element is missing.')
}

openKioskQueue()
  .then((queue) => {
    createRoot(container).render(
      // Device pairing has no pinned request body or browser secret-storage contract yet.
      // Boot honestly as K1 "unpaired" instead of shipping fabricated credentials.
      <KioskApp queue={queue} paired={false} />,
    )
  })
  .catch(() => {
    container.textContent = 'Antrean kiosk tidak dapat dibuka. Hubungi operator TU.'
  })
