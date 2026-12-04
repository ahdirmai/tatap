import { createRef } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { initialKioskState, type KioskState } from './state'
import { StateView } from './StateView'

const base = () => initialKioskState({ paired: true })

function renderView(state: KioskState) {
  const noop = vi.fn()
  return render(
    <StateView
      state={state}
      videoRef={createRef<HTMLVideoElement>()}
      clock="06.47"
      dateLabel="Kamis, 3 Desember 2026"
      cameraReady
      syncBusy={false}
      diagnosticsOpen={false}
      onCapture={noop}
      onEnableCamera={noop}
      onOpenQr={noop}
      onDirectionRequest={noop}
      onDirectionConfirm={noop}
      onDirectionCancel={noop}
      onSync={noop}
      onClearExpired={noop}
      onToggleDiagnostics={noop}
      onReset={noop}
    />
  )
}

describe('K3/K4 online confirmation', () => {
  it('shows name and class for a confirmed match but never NISN', () => {
    renderView({
      ...base(),
      phase: 'MATCH',
      result: {
        phase: 'MATCH',
        identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
        direction: 'IN',
        attendanceStatus: 'ON_TIME',
        recordedAt: '2026-12-03T06:47:12+07:00',
      },
    })

    expect(screen.getByText('Budi Santoso')).toBeInTheDocument()
    expect(screen.getByText('XI IPA 2')).toBeInTheDocument()
    expect(screen.queryByText(/NISN|0078123456/)).not.toBeInTheDocument()
  })

  it('marks a late arrival in amber without an identity number', () => {
    renderView({
      ...base(),
      phase: 'LATE',
      result: {
        phase: 'LATE',
        identity: { name: 'Fajar Nugroho', classroom: 'XI IPS 1' },
        direction: 'IN',
        attendanceStatus: 'LATE',
        recordedAt: null,
      },
    })

    expect(screen.getByText('Terlambat')).toBeInTheDocument()
    expect(screen.queryByText(/NISN/)).not.toBeInTheDocument()
  })
})

describe('UX-02/K8 no identity on offline, ambiguous, spoof, no-match, or error', () => {
  it('shows a provisional queue number and no identity when offline', () => {
    renderView({
      ...base(),
      offline: true,
      phase: 'OFFLINE_QUEUED',
      queueCount: 7,
      result: { phase: 'OFFLINE_QUEUED', direction: 'IN', queueNumber: 7 },
    })

    expect(screen.getByText('Tersimpan sementara, menunggu verifikasi')).toBeInTheDocument()
    expect(screen.getByText('Antrean #7')).toBeInTheDocument()
    expect(screen.queryByText(/Budi|Santoso|XI IPA/)).not.toBeInTheDocument()
  })

  it.each(['AMBIGUOUS', 'NO_MATCH', 'SPOOF_SUSPECT'] as const)(
    'renders %s without any identity',
    (phase) => {
      renderView({ ...base(), phase, result: { phase, direction: 'IN' } })
      expect(screen.queryByText(/Budi|Santoso|XI IPA/)).not.toBeInTheDocument()
    },
  )

  it('shows the error code and request id without identity', () => {
    renderView({
      ...base(),
      phase: 'ERROR',
      result: {
        phase: 'ERROR',
        code: 'MODEL_UNAVAILABLE',
        message: 'Budi Santoso tidak dikenali oleh layanan biometrik.',
        requestId: '01JABCDEF',
      },
    })

    expect(screen.getByText(/MODEL_UNAVAILABLE/)).toBeInTheDocument()
    expect(screen.getByText(/01JABCDEF/)).toBeInTheDocument()
    expect(screen.getByText('Layanan biometrik tidak tersedia. Gunakan QR.')).toBeInTheDocument()
    expect(screen.queryByText(/Budi|Santoso|XI IPA/)).not.toBeInTheDocument()
  })
})

describe('K1 unpaired, offline, and queue-full controls', () => {
  it('boots unpaired with capture and QR disabled', () => {
    renderView(initialKioskState({ paired: false }))
    expect(screen.getByText('Perangkat belum dipasangkan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pindai sekarang' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mode QR' })).toBeDisabled()
  })

  it('disables QR while offline and explains why', () => {
    renderView({ ...base(), offline: true })
    const qr = screen.getByRole('button', { name: 'Mode QR' })
    expect(qr).toBeDisabled()
    expect(qr).toHaveAttribute('title', 'QR tidak tersedia saat offline')
    expect(screen.getByText('Mode offline')).toBeInTheDocument()
  })

  it('blocks further scanning when the queue is full', () => {
    renderView({
      ...base(),
      phase: 'QUEUE_FULL',
      queueCount: 500,
      result: { phase: 'QUEUE_FULL', queueCount: 500 },
    })
    expect(screen.getByText('Antrean penuh')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pindai sekarang' })).toBeDisabled()
  })
})
