import { createRoot } from 'react-dom/client'
import { KioskApp } from './KioskApp'
import { openKioskQueue } from './queue'
import {
  KioskHttpError,
  type KioskTransport,
} from './types'
import {
  clearCredentials,
  createKioskTransport,
  fetchKioskConfig,
  loadCredentials,
} from './apiClient'

const container = document.getElementById('kiosk-root')
if (container === null) {
  throw new Error('Kiosk root element is missing.')
}

/**
 * Boot from the persisted pairing credential. The config call is both the
 * credential check and the source of the gate schedule; a 401 means the device
 * was revoked or rotated, so the local credential is discarded.
 */
async function boot(): Promise<{ paired: boolean; transport?: KioskTransport }> {
  const credentials = loadCredentials()
  if (credentials === null) return { paired: false }

  const transport = createKioskTransport(credentials)
  try {
    await fetchKioskConfig(credentials)
    return { paired: true, transport }
  } catch (error) {
    if (error instanceof KioskHttpError && (error.status === 401 || error.status === 403)) {
      clearCredentials()
      return { paired: false }
    }
    // Network failure: keep the credential and let the kiosk run in offline mode.
    return { paired: true, transport }
  }
}

openKioskQueue()
  .then(async (queue) => {
    const { paired, transport } = await boot()
    createRoot(container).render(<KioskApp queue={queue} paired={paired} transport={transport} />)
  })
  .catch(() => {
    container.textContent = 'Antrean kiosk tidak dapat dibuka. Hubungi operator TU.'
  })
