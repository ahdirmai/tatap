import { Head, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  WifiOff,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

type TabId = 'status' | 'templates' | 'outbox'
type OutboxStatus = 'PENDING' | 'SENT' | 'FAILED'

interface GatewayStatus {
  primary_provider: string
  plan: 'FREE' | 'PAID'
  weekly_limit: number | null
  weekly_usage: number
  waha: {
    reachable: boolean
    session: string
    status: string
    qr_required: boolean
    me: unknown
    http_status: number | null
  }
  cloud_api_fallback: {
    enabled: boolean
    configured: boolean
    phone_number_id_set: boolean
  }
  outbox: { pending: number; sent: number; failed: number; total: number }
}

interface WaTemplate {
  id: string
  code: string
  name: string
  language: string
  category: 'UTILITY' | 'AUTHENTICATION'
  body: string
  variables: string[]
  provider_template_id: string | null
  is_active: boolean
  created_at: string
}

interface OutboxRow {
  id: string
  channel: string
  provider: string | null
  recipient: string
  template: string
  status: OutboxStatus
  attempts: number
  last_error: string | null
  provider_status: string | null
  scheduled_at: string
  sent_at: string | null
  created_at: string
}

interface TemplateDraft {
  code: string
  name: string
  language: string
  category: 'UTILITY' | 'AUTHENTICATION'
  body: string
  variables: string
  providerTemplateId: string
  isActive: boolean
}

const EMPTY_DRAFT: TemplateDraft = {
  code: '',
  name: '',
  language: 'id',
  category: 'UTILITY',
  body: '',
  variables: '',
  providerTemplateId: '',
  isActive: true,
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'status', label: 'Status gateway' },
  { id: 'templates', label: 'Template' },
  { id: 'outbox', label: 'Outbox' },
]

const parseVariables = (value: string): string[] =>
  value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

const draftFromTemplate = (template: WaTemplate): TemplateDraft => ({
  code: template.code,
  name: template.name,
  language: template.language,
  category: template.category,
  body: template.body,
  variables: template.variables.join(', '),
  providerTemplateId: template.provider_template_id ?? '',
  isActive: template.is_active,
})

export default function NotificationsWorkspace() {
  const { props, url } = usePage<SharedPageProps>()
  const { license } = props
  const readOnly = license?.read_only === true

  const initialTab = ((): TabId => {
    if (typeof window === 'undefined') return 'status'
    const requested = new URL(url, window.location.origin).searchParams.get('tab')
    return requested === 'templates' || requested === 'outbox' ? requested : 'status'
  })()
  const [tab, setTab] = useState<TabId>(initialTab)

  const [status, setStatus] = useState<GatewayStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [qrData, setQrData] = useState<{ qr: string | null; status: string | null } | null>(null)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)

  const [templates, setTemplates] = useState<WaTemplate[]>([])
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templatesError, setTemplatesError] = useState<string | null>(null)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | 'new' | null>(null)
  const [draft, setDraft] = useState<TemplateDraft>(EMPTY_DRAFT)
  const [templateSaving, setTemplateSaving] = useState(false)
  const [templateMessage, setTemplateMessage] = useState<string | null>(null)
  const [templateFormError, setTemplateFormError] = useState<string | null>(null)

  const [outbox, setOutbox] = useState<OutboxRow[]>([])
  const [outboxStats, setOutboxStats] = useState<GatewayStatus['outbox'] | null>(null)
  const [outboxPage, setOutboxPage] = useState(1)
  const [outboxLastPage, setOutboxLastPage] = useState(1)
  const [outboxTotal, setOutboxTotal] = useState(0)
  const [outboxFilter, setOutboxFilter] = useState<OutboxStatus | 'ALL'>('ALL')
  const [outboxLoading, setOutboxLoading] = useState(false)
  const [outboxError, setOutboxError] = useState<string | null>(null)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [outboxMessage, setOutboxMessage] = useState<string | null>(null)

  const [testRecipient, setTestRecipient] = useState('')
  const [testMessage, setTestMessage] = useState('')
  const [testSending, setTestSending] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)
  const [testMessageResult, setTestMessageResult] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    setStatusLoading(true)
    setStatusError(null)
    try {
      const res = await apiRequest<{ data: GatewayStatus }>('/api/v1/whatsapp/status')
      setStatus(res.data)
    } catch (err) {
      setStatusError(
        err instanceof ApiClientError ? err.message : 'Gagal memuat status gateway WhatsApp.'
      )
    } finally {
      setStatusLoading(false)
    }
  }, [])

  const loadQr = useCallback(async () => {
    setQrLoading(true)
    setQrError(null)
    try {
      const res = await apiRequest<{ data: { qr: string | null; status: string | null } }>(
        '/api/v1/whatsapp/qr'
      )
      setQrData(res.data)
    } catch (err) {
      setQrError(err instanceof ApiClientError ? err.message : 'QR gateway belum tersedia.')
    } finally {
      setQrLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status?.waha.qr_required) void loadQr()
  }, [status?.waha.qr_required, loadQr])

  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true)
    setTemplatesError(null)
    try {
      const res = await apiRequest<{ data: WaTemplate[] }>('/api/v1/wa-templates')
      setTemplates(res.data)
      setSelectedTemplateId((current) => {
        if (current === 'new') return current
        if (current && res.data.some((template) => template.id === current)) return current
        return res.data[0]?.id ?? null
      })
    } catch (err) {
      setTemplatesError(
        err instanceof ApiClientError ? err.message : 'Gagal memuat template WhatsApp.'
      )
    } finally {
      setTemplatesLoading(false)
    }
  }, [])

  const loadOutbox = useCallback(async () => {
    setOutboxLoading(true)
    setOutboxError(null)
    try {
      const query = new URLSearchParams({ page: String(outboxPage), per_page: '25' })
      if (outboxFilter !== 'ALL') query.set('status', outboxFilter)
      const res = await apiRequest<{
        data: OutboxRow[]
        meta: { page: number; last_page: number; total: number; stats: GatewayStatus['outbox'] }
      }>(`/api/v1/outbox?${query.toString()}`)
      setOutbox(res.data)
      setOutboxStats(res.meta.stats)
      setOutboxLastPage(res.meta.last_page)
      setOutboxTotal(res.meta.total)
    } catch (err) {
      setOutboxError(
        err instanceof ApiClientError ? err.message : 'Gagal memuat outbox notifikasi.'
      )
    } finally {
      setOutboxLoading(false)
    }
  }, [outboxFilter, outboxPage])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  useEffect(() => {
    if (tab === 'templates' && templates.length === 0 && !templatesLoading) {
      void loadTemplates()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  useEffect(() => {
    if (tab === 'outbox') void loadOutbox()
  }, [tab, loadOutbox])

  useEffect(() => {
    if (selectedTemplateId === 'new') {
      setDraft(EMPTY_DRAFT)
      setTemplateFormError(null)
      return
    }
    const selected = templates.find((template) => template.id === selectedTemplateId)
    if (selected) {
      setDraft(draftFromTemplate(selected))
      setTemplateFormError(null)
    }
  }, [selectedTemplateId, templates])

  const handleSendTest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTestError(null)
    setTestMessageResult(null)
    if (testRecipient.trim().length === 0) {
      setTestError('Nomor WhatsApp tujuan wajib diisi.')
      return
    }
    setTestSending(true)
    try {
      const res = await apiRequest<{ data: OutboxRow }>('/api/v1/notifications/test', {
        method: 'POST',
        body: {
          recipient: testRecipient.trim(),
          message: testMessage.trim() || undefined,
        },
      })
      setTestMessageResult(`Pesan uji masuk outbox untuk ${res.data.recipient}.`)
      setTestRecipient('')
      setTestMessage('')
      await Promise.all([loadStatus(), loadOutbox()])
    } catch (err) {
      setTestError(err instanceof ApiClientError ? err.message : 'Gagal mengirim pesan uji.')
    } finally {
      setTestSending(false)
    }
  }

  const handleRetry = async (row: OutboxRow) => {
    setRetryingId(row.id)
    setOutboxMessage(null)
    setOutboxError(null)
    try {
      await apiRequest(`/api/v1/outbox/${row.id}/retry`, { method: 'POST' })
      setOutboxMessage(`Pesan untuk ${row.recipient} dijadwalkan ulang.`)
      await Promise.all([loadOutbox(), loadStatus()])
    } catch (err) {
      setOutboxError(err instanceof ApiClientError ? err.message : 'Gagal mengulang pengiriman.')
    } finally {
      setRetryingId(null)
    }
  }

  const handleSaveTemplate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTemplateFormError(null)
    setTemplateMessage(null)

    if (selectedTemplateId === null) {
      setTemplateFormError('Pilih template yang akan diubah atau buat template baru.')
      return
    }
    if (draft.name.trim().length === 0) {
      setTemplateFormError('Nama template wajib diisi.')
      return
    }
    if (draft.body.trim().length === 0) {
      setTemplateFormError('Isi template wajib diisi.')
      return
    }
    const isNew = selectedTemplateId === 'new'
    if (isNew && !/^[A-Za-z0-9_]+$/.test(draft.code.trim())) {
      setTemplateFormError('Kode template hanya boleh huruf, angka, dan garis bawah.')
      return
    }

    setTemplateSaving(true)
    try {
      const payload = {
        name: draft.name.trim(),
        language: draft.language.trim() || 'id',
        category: draft.category,
        body: draft.body,
        variables: parseVariables(draft.variables),
        provider_template_id: draft.providerTemplateId.trim() || null,
        is_active: draft.isActive,
      }
      if (isNew) {
        const res = await apiRequest<{ data: WaTemplate }>('/api/v1/wa-templates', {
          method: 'POST',
          body: { ...payload, code: draft.code.trim().toUpperCase() },
        })
        setSelectedTemplateId(res.data.id)
        setTemplateMessage(`Template ${res.data.code} dibuat.`)
      } else {
        const res = await apiRequest<{ data: WaTemplate }>(`/api/v1/wa-templates/${selectedTemplateId}`, {
          method: 'PATCH',
          body: payload,
        })
        setTemplateMessage(`Template ${res.data.code} disimpan.`)
      }
      await loadTemplates()
    } catch (err) {
      setTemplateFormError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan template.')
    } finally {
      setTemplateSaving(false)
    }
  }

  const providerLabel = status?.primary_provider === 'CLOUD_API' ? 'WhatsApp Cloud API' : 'WAHA'

  return (
    <>
      <Head title="Notifikasi WhatsApp" />
      <TatapLayout active="operations">
        <div className="page-head">
          <div>
            <div className="kicker">
              <MessageCircle aria-hidden="true" className="size-4" />
              Operasional · Notifikasi
            </div>
            <h1>Notifikasi WhatsApp</h1>
            <p>
              Status gateway, template pesan, dan antrean pengiriman. Kredensial gateway tidak
              pernah ditampilkan di antarmuka.
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                void loadStatus()
                void loadTemplates()
                void loadOutbox()
              }}
            >
              <RefreshCw aria-hidden="true" />
              Muat ulang
            </button>
          </div>
        </div>

        {readOnly && (
          <div className="alert warn mb-4">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            <div>
              <strong>Mode baca saja lisensi</strong>
              Template tidak dapat dibuat atau diubah sampai lisensi diaktifkan kembali. Pengiriman
              uji dan pengulangan outbox tetap tersedia.
            </div>
          </div>
        )}

        <div className="tabs" role="tablist" aria-label="Bagian notifikasi">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`notif-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`notif-panel-${item.id}`}
              className={`tab ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'status' && (
          <div
            role="tabpanel"
            id="notif-panel-status"
            aria-labelledby="notif-tab-status"
            className="mt-4"
          >
            {statusError && (
              <div className="alert error mb-4" role="alert">
                <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                <div className="grow">
                  <strong>Gagal memuat — coba lagi</strong>
                  {statusError}
                </div>
                <button type="button" className="btn btn-sm" onClick={() => void loadStatus()}>
                  Coba lagi
                </button>
              </div>
            )}

            {statusLoading && !status ? (
              <section className="card">
                <div className="card-title">Memuat…</div>
                <p className="card-sub">Memeriksa status gateway WhatsApp.</p>
              </section>
            ) : status ? (
              <div className="bento">
                <section className="card span-4">
                  <div className="card-head">
                    <div>
                      <div className="card-title">Gateway utama</div>
                      <h2>{providerLabel}</h2>
                    </div>
                    <span className={`pill ${status.waha.status === 'WORKING' ? 'hadir' : 'late'}`}>
                      {status.waha.status}
                    </span>
                  </div>
                  <div className="stack">
                    <div className="flex items-center gap-3 py-2">
                      <div className="grow">
                        <div className="cell-name">Sesi WAHA</div>
                        <div className="cell-sub mono">{status.waha.session}</div>
                      </div>
                      <span className="tiny">
                        {status.waha.reachable ? 'Terjangkau' : 'Tidak terjangkau'}
                      </span>
                    </div>
                    {status.waha.qr_required && (
                      <div className="alert warn flex-col items-start gap-3">
                        <div className="flex gap-2">
                          <WifiOff aria-hidden="true" className="size-5 shrink-0" />
                          <div>
                            <strong>Hubungkan WhatsApp sekolah</strong>
                            <span className="block text-xs">
                              Pindai sekali dengan ponsel sekolah. Sesi mengikuti paket akun sekolah.
                            </span>
                          </div>
                        </div>
                        {qrData?.qr ? (
                          <img
                            src={qrData.qr}
                            alt="QR pairing WhatsApp"
                            width={220}
                            height={220}
                            className="mx-auto rounded-xl border border-white bg-white p-2"
                          />
                        ) : (
                          <p className="text-xs">{qrLoading ? 'Memuat QR…' : qrError ?? 'QR belum tersedia.'}</p>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => void loadQr()} disabled={qrLoading}>
                          Muat ulang QR
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-3 py-2">
                      <div className="grow">
                        <div className="cell-name">Paket WhatsApp</div>
                        <div className="cell-sub">
                          {status.plan === 'FREE'
                            ? 'Gunakan nomor resmi TATAP'
                            : 'Gunakan nomor WhatsApp sekolah sendiri'}
                        </div>
                      </div>
                      <span className={`pill ${status.plan === 'PAID' ? 'hadir' : 'info'}`}>
                        {status.plan}
                      </span>
                    </div>
                    {status.weekly_limit !== null && (
                      <div className="flex items-center gap-3 py-2">
                        <div className="grow">
                          <div className="cell-name">Kuota mingguan</div>
                          <div className="cell-sub">
                            {status.weekly_usage} dari {status.weekly_limit} pesan terpakai
                          </div>
                        </div>
                        <span className="mono tiny">
                          {Math.max(0, status.weekly_limit - status.weekly_usage)} sisa
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-3 py-2">
                      <div className="grow">
                        <div className="cell-name">Kode HTTP</div>
                        <div className="cell-sub">Respons terakhir dari gateway</div>
                      </div>
                      <span className="mono tiny">{status.waha.http_status ?? '—'}</span>
                    </div>
                  </div>
                </section>

                <section className="card span-4">
                  <div className="card-head">
                    <div>
                      <div className="card-title">Fallback Cloud API</div>
                      <h2>{status.cloud_api_fallback.enabled ? 'Diaktifkan' : 'Tidak diaktifkan'}</h2>
                    </div>
                    <span
                      className={`pill ${
                        status.cloud_api_fallback.enabled && status.cloud_api_fallback.configured
                          ? 'hadir'
                          : 'neutral'
                      }`}
                    >
                      {status.cloud_api_fallback.configured ? 'Terkonfigurasi' : 'Belum lengkap'}
                    </span>
                  </div>
                  <div className="stack">
                    <div className="between">
                      <span className="tiny">Phone number ID tersimpan</span>
                      <span className="tiny mono">
                        {status.cloud_api_fallback.phone_number_id_set ? 'Ya' : 'Tidak'}
                      </span>
                    </div>
                    <div className="between">
                      <span className="tiny">Access token tersimpan</span>
                      <span className="tiny mono">
                        {status.cloud_api_fallback.configured ? 'Lengkap' : 'Tidak'}
                      </span>
                    </div>
                    <p className="card-sub">
                      Fallback dipakai otomatis oleh pengirim bila provider utama gagal.
                    </p>
                  </div>
                </section>

                <section className="card span-4">
                  <div className="card-head">
                    <div>
                      <div className="card-title">Antrean</div>
                      <h2>{status.outbox.total} pesan</h2>
                    </div>
                  </div>
                  <div className="stack">
                    <div className="between">
                      <span className="tiny">Menunggu</span>
                      <span className="pill pending">{status.outbox.pending}</span>
                    </div>
                    <div className="between">
                      <span className="tiny">Terkirim</span>
                      <span className="pill hadir">{status.outbox.sent}</span>
                    </div>
                    <div className="between">
                      <span className="tiny">Gagal</span>
                      <span className="pill failed">{status.outbox.failed}</span>
                    </div>
                  </div>
                </section>

                <section className="card span-12">
                  <div className="card-head">
                    <div>
                      <div className="card-title">Pesan uji</div>
                      <h2>Kirim ke nomor WhatsApp</h2>
                      <p className="card-sub">
                        Pesan masuk outbox dan diproses worker; status akhir terlihat di tab Outbox.
                      </p>
                    </div>
                  </div>
                  <form onSubmit={(event) => void handleSendTest(event)} noValidate>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="test-recipient">Nomor tujuan</label>
                        <input
                          id="test-recipient"
                          className="input"
                          value={testRecipient}
                          onChange={(event) => setTestRecipient(event.target.value)}
                          placeholder="08xxxxxxxxxx"
                          inputMode="tel"
                          autoComplete="tel"
                          required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="test-message">Pesan (opsional)</label>
                        <textarea
                          id="test-message"
                          className="textarea"
                          value={testMessage}
                          onChange={(event) => setTestMessage(event.target.value)}
                          placeholder="Kosongkan untuk pesan uji bawaan sekolah."
                        />
                      </div>
                    </div>
                    {testError && (
                      <div className="alert error mt-3" role="alert">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div>{testError}</div>
                      </div>
                    )}
                    <div aria-live="polite" className="sr-only">
                      {testMessageResult ?? ''}
                    </div>
                    {testMessageResult && (
                      <div className="alert info mt-3">
                        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                        <div>{testMessageResult}</div>
                      </div>
                    )}
                    <div className="row mt-4">
                      <button type="submit" className="btn btn-primary" disabled={testSending}>
                        <Send aria-hidden="true" />
                        {testSending ? 'Mengirim…' : 'Kirim pesan uji'}
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            ) : null}
          </div>
        )}

        {tab === 'templates' && (
          <div
            role="tabpanel"
            id="notif-panel-templates"
            aria-labelledby="notif-tab-templates"
            className="mt-4"
          >
            {templatesError && (
              <div className="alert error mb-4" role="alert">
                <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                <div className="grow">
                  <strong>Gagal memuat — coba lagi</strong>
                  {templatesError}
                </div>
                <button type="button" className="btn btn-sm" onClick={() => void loadTemplates()}>
                  Coba lagi
                </button>
              </div>
            )}

            <div className="bento">
              <section className="card span-4">
                <div className="card-head">
                  <div>
                    <div className="card-title">Daftar template</div>
                    <h2>{templates.length} terdaftar</h2>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedTemplateId('new')}
                    disabled={readOnly}
                  >
                    <Plus aria-hidden="true" />
                    Baru
                  </button>
                </div>
                {templatesLoading && templates.length === 0 ? (
                  <p className="card-sub">Memuat…</p>
                ) : templates.length === 0 ? (
                  <p className="card-sub">
                    Belum ada template. Buat template pertama untuk notifikasi otomatis.
                  </p>
                ) : (
                  <div className="stack">
                    {templates.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        className={`flex items-center gap-3 py-2 w-full text-left ${
                          selectedTemplateId === template.id ? 'border-[var(--ink)]' : ''
                        }`}
                        style={{ background: 'none' }}
                        aria-pressed={selectedTemplateId === template.id}
                        onClick={() => setSelectedTemplateId(template.id)}
                      >
                        <div className="grow">
                          <div className="cell-name">{template.name}</div>
                          <div className="cell-sub mono">{template.code}</div>
                        </div>
                        <span className={`pill ${template.is_active ? 'hadir' : 'neutral'}`}>
                          {template.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="card span-8">
                <div className="card-head">
                  <div>
                    <div className="card-title">
                      {selectedTemplateId === 'new' ? 'Template baru' : 'Editor template'}
                    </div>
                    <h2>
                      {selectedTemplateId === 'new'
                        ? 'Buat template WhatsApp'
                        : draft.name || 'Pilih template'}
                    </h2>
                  </div>
                </div>

                {selectedTemplateId === null ? (
                  <p className="card-sub">Pilih template di daftar atau buat template baru.</p>
                ) : (
                  <form onSubmit={(event) => void handleSaveTemplate(event)} noValidate>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="tpl-code">Kode</label>
                        <input
                          id="tpl-code"
                          className="input mono"
                          value={draft.code}
                          onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                          disabled={selectedTemplateId !== 'new'}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tpl-name">Nama</label>
                        <input
                          id="tpl-name"
                          className="input"
                          value={draft.name}
                          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tpl-language">Bahasa</label>
                        <input
                          id="tpl-language"
                          className="input mono"
                          value={draft.language}
                          onChange={(event) => setDraft({ ...draft, language: event.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tpl-category">Kategori</label>
                        <select
                          id="tpl-category"
                          className="select"
                          value={draft.category}
                          onChange={(event) =>
                            setDraft({
                              ...draft,
                              category:
                                event.target.value === 'AUTHENTICATION'
                                  ? 'AUTHENTICATION'
                                  : 'UTILITY',
                            })
                          }
                        >
                          <option value="UTILITY">UTILITY</option>
                          <option value="AUTHENTICATION">AUTHENTICATION</option>
                        </select>
                      </div>
                      <div className="field full">
                        <label htmlFor="tpl-body">Isi pesan</label>
                        <textarea
                          id="tpl-body"
                          className="textarea"
                          value={draft.body}
                          onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                          placeholder="Gunakan {{1}}, {{2}} untuk variabel."
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tpl-variables">Variabel (pisahkan koma)</label>
                        <input
                          id="tpl-variables"
                          className="input"
                          value={draft.variables}
                          onChange={(event) => setDraft({ ...draft, variables: event.target.value })}
                          placeholder="nama, kelas, waktu"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tpl-provider">ID template provider</label>
                        <input
                          id="tpl-provider"
                          className="input mono"
                          value={draft.providerTemplateId}
                          onChange={(event) =>
                            setDraft({ ...draft, providerTemplateId: event.target.value })
                          }
                          placeholder="Opsional"
                        />
                      </div>
                      <div className="field full">
                        <label className="flex items-center gap-2 text-sm" htmlFor="tpl-active">
                          <input
                            id="tpl-active"
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(event) =>
                              setDraft({ ...draft, isActive: event.target.checked })
                            }
                          />
                          Template aktif dan boleh dipakai pengirim
                        </label>
                      </div>
                    </div>

                    {templateFormError && (
                      <div className="alert error mt-3" role="alert">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div>{templateFormError}</div>
                      </div>
                    )}
                    <div aria-live="polite" className="sr-only">
                      {templateMessage ?? ''}
                    </div>
                    {templateMessage && (
                      <div className="alert info mt-3">
                        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                        <div>{templateMessage}</div>
                      </div>
                    )}
                    <div className="row mt-4">
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={templateSaving || readOnly}
                      >
                        <Save aria-hidden="true" />
                        {templateSaving
                          ? 'Menyimpan…'
                          : selectedTemplateId === 'new'
                            ? 'Buat template'
                            : 'Simpan perubahan'}
                      </button>
                      {readOnly && (
                        <span className="text-xs text-[var(--muted-strong)]">Lisensi baca saja menonaktifkan penyimpanan.</span>
                      )}
                    </div>
                  </form>
                )}
              </section>
            </div>
          </div>
        )}

        {tab === 'outbox' && (
          <div
            role="tabpanel"
            id="notif-panel-outbox"
            aria-labelledby="notif-tab-outbox"
            className="mt-4"
          >
            <section className="table-wrap">
              <div className="between px-5 pt-4 pb-3">
                <div>
                  <div className="card-title">Outbox notifikasi</div>
                  <h3 className="mt-0.5">{outboxTotal} entri</h3>
                </div>
                <div className="filter-chips" role="group" aria-label="Filter status outbox">
                  {(['ALL', 'PENDING', 'SENT', 'FAILED'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`chip ${outboxFilter === value ? 'active' : ''}`}
                      aria-pressed={outboxFilter === value}
                      onClick={() => {
                        setOutboxFilter(value)
                        setOutboxPage(1)
                      }}
                    >
                      {value === 'ALL' ? 'Semua' : value}
                    </button>
                  ))}
                </div>
              </div>

              {outboxStats && (
                <div className="row px-5 pb-3">
                  <span className="pill pending">{outboxStats.pending} menunggu</span>
                  <span className="pill hadir">{outboxStats.sent} terkirim</span>
                  <span className="pill failed">{outboxStats.failed} gagal</span>
                </div>
              )}

              <div aria-live="polite" className="sr-only">
                {outboxLoading ? 'Memuat outbox' : outboxMessage ?? ''}
              </div>

              {outboxError && (
                <div className="alert error mx-5 mb-4" role="alert">
                  <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                  <div className="grow">{outboxError}</div>
                  <button type="button" className="btn btn-sm" onClick={() => void loadOutbox()}>
                    Coba lagi
                  </button>
                </div>
              )}
              {outboxMessage && (
                <div className="alert info mx-5 mb-4">
                  <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                  <div>{outboxMessage}</div>
                </div>
              )}

              {outboxLoading && outbox.length === 0 ? (
                <p className="card-sub px-5 pb-5">Memuat…</p>
              ) : outbox.length === 0 ? (
                <p className="card-sub px-5 pb-5">
                  {outboxFilter === 'ALL'
                    ? 'Belum ada notifikasi di outbox.'
                    : `Tidak ada notifikasi berstatus ${outboxFilter}.`}
                </p>
              ) : (
                <>
                  <div className="table-scroll">
                    <table className="table responsive-table">
                      <thead>
                        <tr>
                          <th>Penerima</th>
                          <th>Template</th>
                          <th>Status</th>
                          <th className="num">Percobaan</th>
                          <th>Dibuat</th>
                          <th style={{ textAlign: 'right' }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {outbox.map((row) => (
                          <tr key={row.id}>
                            <td data-label="Penerima" className="cell-primary">
                              <span className="cell-name mono">{row.recipient}</span>
                              <span className="cell-sub">{row.provider ?? row.channel}</span>
                            </td>
                            <td data-label="Template" className="mono">
                              {row.template}
                            </td>
                            <td data-label="Status">
                              <span
                                className={`pill ${
                                  row.status === 'SENT'
                                    ? 'hadir'
                                    : row.status === 'FAILED'
                                      ? 'failed'
                                      : 'pending'
                                }`}
                              >
                                {row.status}
                              </span>
                              {row.last_error && (
                                <div className="cell-sub max-w-[260px] truncate" title={row.last_error}>
                                  {row.last_error}
                                </div>
                              )}
                            </td>
                            <td data-label="Percobaan" className="num">
                              {row.attempts}
                            </td>
                            <td data-label="Dibuat">
                              {formatDateId(row.created_at)} · {formatTimeWib(row.created_at)}
                            </td>
                            <td className="actions-cell" data-label="Aksi">
                              {row.status === 'FAILED' ? (
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => void handleRetry(row)}
                                  disabled={retryingId === row.id}
                                >
                                  <RotateCcw aria-hidden="true" />
                                  {retryingId === row.id ? 'Mengulang…' : 'Ulangi'}
                                </button>
                              ) : (
                                <span className="tiny text-[var(--muted-strong)]">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="between px-5 py-4">
                    <span className="tiny text-[var(--muted-strong)]">
                      Halaman {outboxPage} dari {outboxLastPage}
                    </span>
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setOutboxPage((page) => Math.max(1, page - 1))}
                        disabled={outboxPage <= 1 || outboxLoading}
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setOutboxPage((page) => Math.min(outboxLastPage, page + 1))
                        }
                        disabled={outboxPage >= outboxLastPage || outboxLoading}
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </TatapLayout>
    </>
  )
}
