import { Head, Link, usePage } from '@inertiajs/react'
import {
  BookOpen,
  CalendarDays,
  CalendarRange,
  DoorOpen,
  Download,
  FileText,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  Users,
  UsersRound,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'
import { StatusBadge } from '../components/ui/StatusBadge'
import {
  Drawer,
  EmptyState,
  ErrorState,
  FieldError,
  LoadingState,
  Modal,
  PageHead,
  downloadFile,
  errorText,
} from '../components/datapages/ui'

type EntityKey =
  | 'students'
  | 'teachers'
  | 'classrooms'
  | 'subjects'
  | 'schedules'
  | 'guardians'
  | 'academic_years'
  | 'violation_types'
  | 'documents_templates'

type Row = Record<string, unknown>

interface ListPayload {
  data: Row[]
  meta: { entity: string; page: number; per_page: number; total: number; last_page: number }
  document_requests_summary?: Row | null
}

interface HealthPayload {
  data: Row
}

interface Option {
  value: string
  label: string
}

interface FieldDef {
  name: string
  label: string
  type: 'text' | 'number' | 'date' | 'time' | 'select' | 'textarea' | 'password' | 'checkbox'
  required?: boolean
  full?: boolean
  options?: Option[]
  createOnly?: boolean
  editOnly?: boolean
}

const RAIL: { key: EntityKey; label: string; icon: typeof Users }[] = [
  { key: 'students', label: 'Siswa', icon: Users },
  { key: 'teachers', label: 'Guru & staf', icon: GraduationCap },
  { key: 'classrooms', label: 'Rombel', icon: DoorOpen },
  { key: 'subjects', label: 'Mata pelajaran', icon: BookOpen },
  { key: 'schedules', label: 'Jadwal', icon: CalendarDays },
  { key: 'guardians', label: 'Wali murid', icon: UsersRound },
  { key: 'academic_years', label: 'Tahun ajaran', icon: CalendarRange },
  { key: 'violation_types', label: 'Tata tertib', icon: ShieldAlert },
  { key: 'documents_templates', label: 'Template dokumen', icon: FileText },
]

const ALIASES: Record<string, EntityKey> = {
  students: 'students',
  siswa: 'students',
  teachers: 'teachers',
  guru: 'teachers',
  classrooms: 'classrooms',
  rombel: 'classrooms',
  subjects: 'subjects',
  mapel: 'subjects',
  schedules: 'schedules',
  jadwal: 'schedules',
  guardians: 'guardians',
  orang_tua: 'guardians',
  'orang-tua': 'guardians',
  wali: 'guardians',
  academic_years: 'academic_years',
  'academic-years': 'academic_years',
  tahun_ajaran: 'academic_years',
  'tahun-ajaran': 'academic_years',
  violation_types: 'violation_types',
  'violation-types': 'violation_types',
  tata_tertib: 'violation_types',
  'tata-tertib': 'violation_types',
  documents_templates: 'documents_templates',
  'documents-templates': 'documents_templates',
  dokumen_template: 'documents_templates',
  'dokumen-template': 'documents_templates',
}

const IMPORT_ENTITY: Partial<Record<EntityKey, string>> = {
  students: 'SISWA',
  teachers: 'GURU',
  classrooms: 'ROMBEL',
  subjects: 'MAPEL',
  schedules: 'JADWAL',
}

const STAFF_ROLE_OPTIONS: Option[] = [
  { value: 'wali_kelas', label: 'Wali Kelas' },
  { value: 'guru_mapel', label: 'Guru Mapel' },
  { value: 'guru_piket', label: 'Guru Piket' },
  { value: 'guru_bk', label: 'Guru BK' },
  { value: 'kepala_sekolah', label: 'Kepala Sekolah' },
  { value: 'operator_tu', label: 'Operator TU' },
  { value: 'satpam', label: 'Satpam' },
]

const DAY_LABELS: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
}

function text(row: Row, key: string): string {
  const value = row[key]
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  return JSON.stringify(value)
}

function raw(row: Row, key: string): unknown {
  return row[key]
}

function count(row: Row, key: string): number {
  const value = row[key]
  return typeof value === 'number' ? value : Array.isArray(value) ? value.length : 0
}

interface Lookups {
  classrooms: { id: number; name: string }[]
  teachers: { id: string; full_name: string }[]
  subjects: { id: number; code: string; name: string }[]
  years: { id: number; name: string; semesters: { id: number; name: string }[] }[]
}

const EMPTY_LOOKUPS: Lookups = { classrooms: [], teachers: [], subjects: [], years: [] }

export default function DataMaster({ entity }: { entity: string }) {
  const { auth } = usePage<SharedPageProps>().props
  const permissions = auth.user?.permissions ?? []
  const canManage = permissions.includes('master.manage')
  const canImport = permissions.includes('master.import')
  const activeEntity: EntityKey = ALIASES[entity] ?? 'students'

  const [rows, setRows] = useState<Row[]>([])
  const [meta, setMeta] = useState<ListPayload['meta'] | null>(null)
  const [health, setHealth] = useState<Row | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [notice, setNotice] = useState<string | null>(null)

  const [detail, setDetail] = useState<{ open: boolean; row: Row | null; loading: boolean; error: string | null }>({
    open: false,
    row: null,
    loading: false,
    error: null,
  })
  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; row: Row | null } | null>(null)
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [bulkReason, setBulkReason] = useState('')
  const [bulkClassroom, setBulkClassroom] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [lookups, setLookups] = useState<Lookups>(EMPTY_LOOKUPS)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 350)
    return () => window.clearTimeout(t)
  }, [query])

  useEffect(() => {
    setSelected(new Set())
    setPage(1)
    setQuery('')
    setDebouncedQuery('')
  }, [activeEntity])

  const loadHealth = useCallback(async () => {
    setHealthError(null)
    try {
      const res = await apiRequest<HealthPayload>('/api/v1/master/health')
      setHealth(res.data)
    } catch (err) {
      setHealthError(errorText(err, 'Data health tidak tersedia.'))
    }
  }, [])

  const loadRows = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ page: String(page), per_page: '25' })
    if (debouncedQuery) params.set('q', debouncedQuery)
    try {
      const res = await apiRequest<ListPayload>(`/api/v1/master/${activeEntity}?${params.toString()}`)
      setRows(res.data)
      setMeta(res.meta)
    } catch (err) {
      setError(errorText(err, 'Daftar data master gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }, [activeEntity, page, debouncedQuery])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  useEffect(() => {
    void loadHealth()
  }, [loadHealth])

  useEffect(() => {
    if (!canManage) return
    let cancelled = false
    void (async () => {
      const results = await Promise.allSettled([
        apiRequest<ListPayload>('/api/v1/master/classrooms?per_page=100'),
        apiRequest<ListPayload>('/api/v1/master/teachers?per_page=100'),
        apiRequest<ListPayload>('/api/v1/master/subjects?per_page=100'),
        apiRequest<ListPayload>('/api/v1/master/academic_years?per_page=100'),
      ])
      if (cancelled) return
      const [classrooms, teachers, subjects, years] = results
      setLookups({
        classrooms:
          classrooms.status === 'fulfilled'
            ? classrooms.value.data.map((r) => ({ id: Number(raw(r, 'id')), name: text(r, 'name') }))
            : [],
        teachers:
          teachers.status === 'fulfilled'
            ? teachers.value.data.map((r) => ({ id: String(raw(r, 'id')), full_name: text(r, 'full_name') }))
            : [],
        subjects:
          subjects.status === 'fulfilled'
            ? subjects.value.data.map((r) => ({
                id: Number(raw(r, 'id')),
                code: text(r, 'code'),
                name: text(r, 'name'),
              }))
            : [],
        years:
          years.status === 'fulfilled'
            ? years.value.data.map((r) => ({
                id: Number(raw(r, 'id')),
                name: text(r, 'name'),
                semesters: Array.isArray(raw(r, 'semesters'))
                  ? (raw(r, 'semesters') as Row[]).map((s) => ({ id: Number(raw(s, 'id')), name: text(s, 'name') }))
                  : [],
              }))
            : [],
      })
    })()
    return () => {
      cancelled = true
    }
  }, [canManage])

  const semesterOptions = useMemo<Option[]>(
    () =>
      lookups.years.flatMap((y) =>
        y.semesters.map((s) => ({ value: String(s.id), label: `${y.name} · ${s.name}` }))
      ),
    [lookups.years]
  )

  const fields = useMemo<FieldDef[]>(() => {
    const classroomOptions = lookups.classrooms.map((c) => ({ value: String(c.id), label: c.name }))
    const teacherOptions = lookups.teachers.map((t) => ({ value: t.id, label: t.full_name }))
    const yearOptions = lookups.years.map((y) => ({ value: String(y.id), label: y.name }))
    const subjectOptions = lookups.subjects.map((s) => ({ value: String(s.id), label: `${s.code} · ${s.name}` }))

    switch (activeEntity) {
      case 'students':
        return [
          { name: 'identity_number', label: 'NISN', type: 'text', required: true, createOnly: true },
          { name: 'full_name', label: 'Nama lengkap', type: 'text', required: true },
          { name: 'phone_wa', label: 'No. WhatsApp', type: 'text' },
          { name: 'classroom_id', label: 'Rombel', type: 'select', options: classroomOptions },
          { name: 'password', label: 'Kata sandi (opsional)', type: 'password', full: true },
          { name: 'is_active', label: 'Akun aktif', type: 'checkbox' },
        ]
      case 'teachers':
        return [
          { name: 'identity_number', label: 'NIP / NUPTK', type: 'text', required: true, createOnly: true },
          { name: 'full_name', label: 'Nama lengkap', type: 'text', required: true },
          { name: 'phone_wa', label: 'No. WhatsApp', type: 'text' },
          { name: 'role', label: 'Peran staf', type: 'select', options: STAFF_ROLE_OPTIONS },
          { name: 'password', label: 'Kata sandi (opsional)', type: 'password', full: true },
          { name: 'is_active', label: 'Akun aktif', type: 'checkbox' },
        ]
      case 'classrooms':
        return [
          { name: 'academic_year_id', label: 'Tahun ajaran', type: 'select', options: yearOptions, required: true },
          { name: 'grade_level', label: 'Tingkat', type: 'text', required: true },
          { name: 'name', label: 'Nama rombel', type: 'text', required: true },
          { name: 'homeroom_teacher_id', label: 'Wali kelas', type: 'select', options: teacherOptions },
        ]
      case 'subjects':
        return [
          { name: 'code', label: 'Kode mapel', type: 'text', required: true },
          { name: 'name', label: 'Nama mapel', type: 'text', required: true, full: true },
        ]
      case 'schedules':
        return [
          { name: 'semester_id', label: 'Semester', type: 'select', options: semesterOptions, required: true },
          { name: 'classroom_id', label: 'Rombel', type: 'select', options: classroomOptions, required: true },
          { name: 'subject_id', label: 'Mata pelajaran', type: 'select', options: subjectOptions, required: true },
          { name: 'teacher_id', label: 'Guru pengampu', type: 'select', options: teacherOptions, required: true },
          {
            name: 'day_of_week',
            label: 'Hari',
            type: 'select',
            required: true,
            options: Object.entries(DAY_LABELS).map(([value, label]) => ({ value, label })),
          },
          { name: 'jp_start', label: 'JP mulai', type: 'number', required: true },
          { name: 'jp_end', label: 'JP selesai', type: 'number', required: true },
          { name: 'start_time', label: 'Jam mulai', type: 'time', required: true },
          { name: 'end_time', label: 'Jam selesai', type: 'time', required: true },
          { name: 'room', label: 'Ruang', type: 'text' },
          { name: 'is_active', label: 'Jadwal aktif', type: 'checkbox' },
        ]
      case 'guardians':
        return [
          { name: 'full_name', label: 'Nama wali', type: 'text', required: true },
          { name: 'phone_wa', label: 'No. WhatsApp', type: 'text', required: true },
          { name: 'relation', label: 'Hubungan', type: 'text', createOnly: true },
          { name: 'is_primary', label: 'Wali utama', type: 'checkbox', createOnly: true },
          { name: 'is_active', label: 'Akun aktif', type: 'checkbox', editOnly: true },
        ]
      case 'academic_years':
        return [
          { name: 'name', label: 'Nama tahun ajaran', type: 'text', required: true, full: true },
          { name: 'starts_on', label: 'Mulai', type: 'date', required: true },
          { name: 'ends_on', label: 'Selesai', type: 'date', required: true },
          { name: 'is_active', label: 'Tahun ajaran aktif', type: 'checkbox' },
        ]
      case 'violation_types':
        return [
          { name: 'code', label: 'Kode', type: 'text', required: true },
          { name: 'name', label: 'Nama pelanggaran', type: 'text', required: true },
          { name: 'points', label: 'Poin', type: 'number', required: true },
          { name: 'is_active', label: 'Aktif', type: 'checkbox' },
        ]
      case 'documents_templates':
        return [
          { name: 'code', label: 'Kode template', type: 'text', required: true },
          { name: 'name', label: 'Nama template', type: 'text', required: true },
          {
            name: 'language',
            label: 'Bahasa',
            type: 'select',
            options: [
              { value: 'id', label: 'Indonesia' },
              { value: 'en', label: 'Inggris' },
            ],
          },
          {
            name: 'category',
            label: 'Kategori',
            type: 'select',
            options: [
              { value: 'UTILITY', label: 'Utility' },
              { value: 'AUTHENTICATION', label: 'Authentication' },
            ],
          },
          { name: 'body', label: 'Isi pesan', type: 'textarea', required: true, full: true },
          { name: 'is_active', label: 'Aktif', type: 'checkbox' },
        ]
      default:
        return []
    }
  }, [activeEntity, lookups, semesterOptions])

  const visibleFields = fields.filter((f) => (modal?.mode === 'edit' ? !f.createOnly : !f.editOnly))

  const openCreate = () => {
    const initial: Record<string, string | boolean> = {}
    for (const f of fields) {
      initial[f.name] = f.type === 'checkbox' ? true : ''
    }
    setFormValues(initial)
    setFormError(null)
    setModal({ mode: 'create', row: null })
  }

  const openEdit = (row: Row) => {
    const initial: Record<string, string | boolean> = {}
    for (const f of fields) {
      const value = row[f.name]
      if (f.type === 'checkbox') {
        initial[f.name] = value === true
      } else if (f.name === 'role') {
        const roles = raw(row, 'roles')
        initial[f.name] = Array.isArray(roles) && roles.length > 0 ? String(roles[0]) : 'guru_mapel'
      } else if (f.type === 'date' && typeof value === 'string') {
        initial[f.name] = value.slice(0, 10)
      } else {
        initial[f.name] = value === null || value === undefined ? '' : String(value)
      }
    }
    if (activeEntity === 'teachers' && typeof initial.role !== 'string') {
      initial.role = 'guru_mapel'
    }
    setFormValues(initial)
    setFormError(null)
    setModal({ mode: 'edit', row })
  }

  const submitForm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!modal) return
    setFormError(null)

    const payload: Record<string, unknown> = {}
    for (const f of visibleFields) {
      const value = formValues[f.name]
      if (f.type === 'checkbox') {
        payload[f.name] = value === true
        continue
      }
      const strValue = typeof value === 'string' ? value.trim() : ''
      if (strValue === '') {
        if (f.required) {
          setFormError(`${f.label} wajib diisi.`)
          return
        }
        if (modal.mode === 'edit' && f.type !== 'select') continue
        if (f.type === 'select') payload[f.name] = null
        continue
      }
      if (f.type === 'number') payload[f.name] = Number(strValue)
      else payload[f.name] = strValue
    }

    if (activeEntity === 'teachers') {
      const role = typeof formValues.role === 'string' ? formValues.role : 'guru_mapel'
      delete payload.role
      if (modal.mode === 'create') {
        payload.role = role
      } else {
        payload.roles = [role]
      }
    }

    setSaving(true)
    try {
      if (modal.mode === 'create') {
        await apiRequest(`/api/v1/master/${activeEntity}`, { method: 'POST', body: payload })
        setNotice('Data baru berhasil disimpan.')
      } else {
        const id = raw(modal.row ?? {}, 'id')
        await apiRequest(`/api/v1/master/${activeEntity}/${String(id)}`, { method: 'PATCH', body: payload })
        setNotice('Perubahan data berhasil disimpan.')
      }
      setModal(null)
      await Promise.all([loadRows(), loadHealth()])
    } catch (err) {
      setFormError(errorText(err, 'Penyimpanan gagal. Periksa kembali data.'))
    } finally {
      setSaving(false)
    }
  }

  const openDetail = async (row: Row) => {
    const id = String(raw(row, 'id'))
    setDetail({ open: true, row, loading: true, error: null })
    try {
      const res = await apiRequest<{ data: Row }>(`/api/v1/master/${activeEntity}/${id}`)
      setDetail({ open: true, row: res.data, loading: false, error: null })
    } catch (err) {
      setDetail({ open: true, row, loading: false, error: errorText(err, 'Detail gagal dimuat.') })
    }
  }

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const runBulk = async (action: 'deactivate' | 'activate' | 'assign_classroom') => {
    if (selected.size === 0) return
    setBulkBusy(true)
    setNotice(null)
    try {
      const body: Record<string, unknown> = {
        action,
        ids: Array.from(selected),
        reason: bulkReason.trim(),
      }
      if (action === 'assign_classroom') {
        body.classroom_id = bulkClassroom === '' ? null : Number(bulkClassroom)
      }
      await apiRequest(`/api/v1/master/${activeEntity}/bulk`, { method: 'POST', body })
      setNotice(
        action === 'assign_classroom'
          ? `${selected.size} siswa dipindahkan ke rombel tujuan.`
          : `${selected.size} data ${action === 'activate' ? 'diaktifkan' : 'dinonaktifkan'}.`
      )
      setSelected(new Set())
      setBulkReason('')
      setBulkClassroom('')
      await Promise.all([loadRows(), loadHealth()])
    } catch (err) {
      setNotice(errorText(err, 'Aksi massal gagal dijalankan.'))
    } finally {
      setBulkBusy(false)
    }
  }

  const exportSelected = async () => {
    setNotice(null)
    try {
      await downloadFile(`/api/v1/master/${activeEntity}/bulk`, `master-${activeEntity}.csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/csv' },
        body: JSON.stringify({ action: 'export_csv', ids: Array.from(selected) }),
      })
      setNotice('CSV berhasil diunduh.')
    } catch (err) {
      setNotice(errorText(err, 'Ekspor CSV gagal.'))
    }
  }

  const columns = useMemo(() => {
    switch (activeEntity) {
      case 'students':
        return [
          { label: 'NISN', render: (r: Row) => <span className="cell-sub mono">{text(r, 'identity_number')}</span> },
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'full_name')}</span> },
          { label: 'Rombel', render: (r: Row) => text(r, 'classroom_name') },
          { label: 'No. WA', render: (r: Row) => <span className="mono">{text(r, 'phone_wa')}</span> },
          {
            label: 'Status',
            render: (r: Row) =>
              raw(r, 'is_active') === true ? (
                <StatusBadge tone="present">Aktif</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Nonaktif</StatusBadge>
              ),
          },
        ]
      case 'teachers':
        return [
          { label: 'NIP', render: (r: Row) => <span className="cell-sub mono">{text(r, 'identity_number')}</span> },
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'full_name')}</span> },
          {
            label: 'Peran',
            render: (r: Row) => (Array.isArray(raw(r, 'roles')) ? (raw(r, 'roles') as string[]).join(', ') : '—'),
          },
          { label: 'JP/minggu', render: (r: Row) => <span className="num">{count(r, 'schedule_count')}</span> },
        ]
      case 'classrooms':
        return [
          { label: 'Rombel', render: (r: Row) => <span className="cell-name">{text(r, 'name')}</span> },
          { label: 'Tingkat', render: (r: Row) => text(r, 'grade_level') },
          { label: 'Tahun ajaran', render: (r: Row) => text(r, 'academic_year_name') },
          { label: 'Wali kelas', render: (r: Row) => text(r, 'homeroom_teacher_name') },
          { label: 'Siswa', render: (r: Row) => <span className="num">{count(r, 'student_count')}</span> },
        ]
      case 'subjects':
        return [
          { label: 'Kode', render: (r: Row) => <span className="mono">{text(r, 'code')}</span> },
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'name')}</span> },
          { label: 'Jadwal aktif', render: (r: Row) => <span className="num">{count(r, 'schedule_count')}</span> },
        ]
      case 'schedules':
        return [
          {
            label: 'Hari / JP',
            render: (r: Row) => (
              <span className="cell-name">
                {DAY_LABELS[Number(raw(r, 'day_of_week'))] ?? '—'} · JP {text(r, 'jp_start')}–{text(r, 'jp_end')}
              </span>
            ),
          },
          { label: 'Waktu', render: (r: Row) => <span className="mono">{`${text(r, 'start_time')}–${text(r, 'end_time')}`}</span> },
          { label: 'Mapel', render: (r: Row) => text(r, 'subject_name') },
          { label: 'Guru', render: (r: Row) => text(r, 'teacher_name') },
          { label: 'Rombel', render: (r: Row) => text(r, 'classroom_name') },
          { label: 'Ruang', render: (r: Row) => text(r, 'room') },
        ]
      case 'guardians':
        return [
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'full_name')}</span> },
          { label: 'No. WA', render: (r: Row) => <span className="mono">{text(r, 'phone_wa')}</span> },
          { label: 'Siswa terhubung', render: (r: Row) => <span className="num">{count(r, 'students')}</span> },
          {
            label: 'Status',
            render: (r: Row) =>
              raw(r, 'is_active') === true ? (
                <StatusBadge tone="present">Aktif</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Nonaktif</StatusBadge>
              ),
          },
        ]
      case 'academic_years':
        return [
          { label: 'Tahun ajaran', render: (r: Row) => <span className="cell-name">{text(r, 'name')}</span> },
          { label: 'Mulai', render: (r: Row) => formatDateId(text(r, 'starts_on')) },
          { label: 'Selesai', render: (r: Row) => formatDateId(text(r, 'ends_on')) },
          { label: 'Semester', render: (r: Row) => <span className="num">{count(r, 'semesters')}</span> },
          {
            label: 'Status',
            render: (r: Row) =>
              raw(r, 'is_active') === true ? (
                <StatusBadge tone="present">Aktif</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Arsip</StatusBadge>
              ),
          },
        ]
      case 'violation_types':
        return [
          { label: 'Kode', render: (r: Row) => <span className="mono">{text(r, 'code')}</span> },
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'name')}</span> },
          { label: 'Poin', render: (r: Row) => <span className="num">{count(r, 'points')}</span> },
          {
            label: 'Status',
            render: (r: Row) =>
              raw(r, 'is_active') === true ? (
                <StatusBadge tone="present">Aktif</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Nonaktif</StatusBadge>
              ),
          },
        ]
      case 'documents_templates':
        return [
          { label: 'Kode', render: (r: Row) => <span className="mono">{text(r, 'code')}</span> },
          { label: 'Nama', render: (r: Row) => <span className="cell-name">{text(r, 'name')}</span> },
          { label: 'Kategori', render: (r: Row) => text(r, 'category') },
          {
            label: 'Status',
            render: (r: Row) =>
              raw(r, 'is_active') === true ? (
                <StatusBadge tone="present">Aktif</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Nonaktif</StatusBadge>
              ),
          },
        ]
      default:
        return []
    }
  }, [activeEntity])

  const statCards = useMemo(() => {
    if (!health) return []
    const cards = [
      { label: 'Siswa aktif', value: count(health, 'total_active_students') },
      { label: 'Tanpa rombel', value: count(health, 'students_without_classroom') },
      { label: 'Tanpa wali/WA', value: count(health, 'students_without_guardian') },
      { label: 'Potensi duplikat', value: count(health, 'duplicate_suspects') },
      { label: 'Rombel tanpa wali', value: count(health, 'classrooms_without_homeroom_teacher') },
      { label: 'Jadwal tanpa ruang/guru', value: count(health, 'schedules_missing_room_or_teacher') },
      { label: 'Guru tanpa jadwal', value: count(health, 'teachers_without_schedule') },
    ]
    if (raw(health, 'enrolled_students') !== undefined) {
      cards.push({ label: 'Sudah enrollment', value: count(health, 'enrolled_students') })
    }
    return cards
  }, [health])

  const healthChips = Array.isArray(raw(health ?? {}, 'chips')) ? (raw(health ?? {}, 'chips') as Row[]) : []

  const detailEntries = detail.row
    ? Object.entries(detail.row).filter(([key]) => !['photo_path', 'payload'].includes(key))
    : []

  return (
    <TatapLayout active="master">
      <Head title="Data Master — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Data master · Sumber tunggal"
          title="Data master sekolah"
          sub="Siswa, guru, rombel, mapel, dan jadwal dalam satu workspace. Data dinonaktifkan, bukan dihapus, agar riwayat tetap utuh."
          actions={
            <>
              {canImport && (
                <Link className="btn" href={`/app/master/impor${IMPORT_ENTITY[activeEntity] ? `?entity=${IMPORT_ENTITY[activeEntity]}` : ''}`}>
                  <Upload className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Impor Dapodik
                </Link>
              )}
              {canManage && (
                <button type="button" className="btn btn-primary" onClick={openCreate}>
                  <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Tambah data
                </button>
              )}
            </>
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}

        <div className="bento">
          <aside className="card span-3" aria-label="Kelompok data master">
            <div className="tabs flex-col items-stretch overflow-visible bg-transparent p-0" role="tablist" aria-label="Kelompok data master">
              {RAIL.map((item) => {
                const Icon = item.icon
                const active = item.key === activeEntity
                return (
                  <Link
                    key={item.key}
                    href={`/app/master/${item.key}`}
                    role="tab"
                    aria-selected={active}
                    className={`tab flex items-center gap-2 text-left ${
                      active ? 'active bg-[var(--surface)]' : ''
                    }`}
                  >
                    <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </aside>

          <div className="span-9 flex flex-col gap-4">
            {healthError ? (
              <div className="alert warn" role="status">
                <div>
                  <strong>Data health tidak tersedia</strong>
                  {healthError}
                </div>
              </div>
            ) : health ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {statCards.map((card) => (
                  <div key={card.label} className="card tight">
                    <div className="card-title">{card.label}</div>
                    <div className="text-2xl font-bold tabular-nums">{card.value}</div>
                  </div>
                ))}
              </div>
            ) : (
              <LoadingState label="Memuat data health…" />
            )}

            {healthChips.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-live="polite">
                {healthChips.map((chip) => (
                  <span key={text(chip, 'id')} className="pill late">
                    {text(chip, 'label')}: {count(chip, 'count')}
                  </span>
                ))}
              </div>
            )}

            <div className="table-wrap">
              <div className="between flex-wrap gap-3 p-4">
                <div>
                  <div className="card-title">{RAIL.find((r) => r.key === activeEntity)?.label}</div>
                  <span className="tiny muted">
                    {meta ? `${meta.total} baris · halaman ${meta.page} dari ${meta.last_page}` : 'Memuat…'}
                  </span>
                </div>
                <div className="row">
                  {activeEntity === 'documents_templates' && (
                    <Link className="btn btn-sm" href="/app/documents?mode=request">
                      <FileText className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Ajukan dokumen
                    </Link>
                  )}
                  <label className="flex items-center gap-2">
                    <span className="sr-only">Cari data</span>
                    <Search className="size-4 text-[var(--muted-strong)]" strokeWidth={1.75} aria-hidden="true" />
                    <input
                      className="input"
                      style={{ minWidth: 240 }}
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value)
                        setPage(1)
                      }}
                      placeholder="Cari nama, NISN, atau kode"
                      aria-label="Cari data master"
                    />
                  </label>
                  <button type="button" className="btn btn-sm" onClick={() => void loadRows()} disabled={loading}>
                    <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Muat ulang
                  </button>
                </div>
              </div>

              {selected.size > 0 && canManage && (
                <div className="between flex-wrap gap-3 border-t border-[var(--line)] bg-[var(--surface-muted)] px-4 py-3">
                  <span className="tiny">
                    <strong>{selected.size}</strong> dipilih
                  </span>
                  <div className="row">
                    <input
                      className="input"
                      style={{ minWidth: 200 }}
                      value={bulkReason}
                      onChange={(e) => setBulkReason(e.target.value)}
                      placeholder="Alasan (opsional)"
                      aria-label="Alasan aksi massal"
                    />
                    {activeEntity === 'students' && (
                      <select
                        className="select"
                        aria-label="Rombel tujuan"
                        value={bulkClassroom}
                        onChange={(e) => setBulkClassroom(e.target.value)}
                        style={{ minWidth: 180 }}
                      >
                        <option value="">Pilih rombel tujuan</option>
                        {lookups.classrooms.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => void exportSelected()}>
                      <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Ekspor CSV
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={bulkBusy}
                      onClick={() => void runBulk('activate')}
                    >
                      Aktifkan
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={bulkBusy}
                      onClick={() => void runBulk('deactivate')}
                    >
                      Nonaktifkan
                    </button>
                    {activeEntity === 'students' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={bulkBusy || bulkClassroom === ''}
                        onClick={() => void runBulk('assign_classroom')}
                      >
                        Pindahkan rombel
                      </button>
                    )}
                  </div>
                </div>
              )}

              {loading ? (
                <LoadingState />
              ) : error ? (
                <div className="p-4">
                  <ErrorState message={error} onRetry={() => void loadRows()} />
                </div>
              ) : rows.length === 0 ? (
                <EmptyState
                  title="Belum ada data"
                  description={debouncedQuery ? 'Ubah kata kunci pencarian.' : 'Tambahkan data atau impor dari Dapodik.'}
                />
              ) : (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: 36 }}>
                          <span className="sr-only">Pilih</span>
                        </th>
                        {columns.map((c) => (
                          <th key={c.label} scope="col">
                            {c.label}
                          </th>
                        ))}
                        <th scope="col" style={{ textAlign: 'right' }}>
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const id = String(raw(row, 'id'))
                        return (
                          <tr key={id}>
                            <td>
                              {canManage && (
                                <input
                                  type="checkbox"
                                  className="size-4"
                                  checked={selected.has(id)}
                                  onChange={() => toggleSelected(id)}
                                  aria-label={`Pilih ${text(row, 'full_name') || id}`}
                                />
                              )}
                            </td>
                            {columns.map((c) => (
                              <td key={c.label}>{c.render(row)}</td>
                            ))}
                            <td className="actions-cell">
                              <button type="button" className="btn btn-sm" onClick={() => void openDetail(row)}>
                                Detail
                              </button>
                              {canManage && (
                                <button type="button" className="btn btn-sm btn-ghost" onClick={() => openEdit(row)}>
                                  Ubah
                                </button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {meta && meta.last_page > 1 && (
                <div className="between flex-wrap gap-3 border-t border-[var(--line)] px-4 py-3">
                  <span className="tiny muted">
                    Halaman {meta.page} dari {meta.last_page}
                  </span>
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={meta.page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={meta.page >= meta.last_page || loading}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-[var(--muted-strong)]">
              Penghapusan permanen dan penggabungan akun tidak tersedia melalui aplikasi. Gunakan nonaktifkan agar riwayat
              kehadiran tetap tersimpan.
            </p>
          </div>
        </div>
      </main>

      <Drawer
        open={detail.open}
        onClose={() => setDetail({ open: false, row: null, loading: false, error: null })}
        title={detail.row ? text(detail.row, 'full_name') || text(detail.row, 'name') || 'Detail data' : 'Detail data'}
        sub={detail.row ? text(detail.row, 'identity_number') : undefined}
      >
        {detail.loading ? (
          <LoadingState />
        ) : detail.error ? (
          <ErrorState message={detail.error} />
        ) : (
          <dl className="grid grid-cols-1 gap-3 text-sm">
            {detailEntries.map(([key, value]) => (
              <div key={key} className="rounded-xl border border-[var(--line)] p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-strong)]">{key}</dt>
                <dd className="mt-1 break-words font-medium text-[var(--ink)]">
                  {value === null || value === undefined
                    ? '—'
                    : typeof value === 'object'
                      ? JSON.stringify(value)
                      : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Drawer>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Ubah data master' : 'Tambah data master'}
        sub={`Entitas: ${RAIL.find((r) => r.key === activeEntity)?.label ?? activeEntity}`}
        wide
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModal(null)}>
              Batal
            </button>
            <button type="submit" form="master-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          </>
        }
      >
        <form id="master-form" onSubmit={(e) => void submitForm(e)}>
          {formError && (
            <div className="alert error mb-4" role="alert" aria-live="assertive">
              <div>{formError}</div>
            </div>
          )}
          <div className="form-grid">
            {visibleFields.map((f) => (
              <div key={f.name} className={`field ${f.full ? 'full' : ''}`}>
                {f.type === 'checkbox' ? (
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={formValues[f.name] === true}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.checked }))}
                    />
                    {f.label}
                  </label>
                ) : (
                  <>
                    <label htmlFor={`master-${f.name}`}>{f.label}</label>
                    {f.type === 'select' ? (
                      <select
                        id={`master-${f.name}`}
                        className="select"
                        value={typeof formValues[f.name] === 'string' ? String(formValues[f.name]) : ''}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                        required={f.required}
                      >
                        <option value="">{f.required ? 'Pilih…' : '—'}</option>
                        {(f.options ?? []).map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : f.type === 'textarea' ? (
                      <textarea
                        id={`master-${f.name}`}
                        className="textarea"
                        value={typeof formValues[f.name] === 'string' ? String(formValues[f.name]) : ''}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                        required={f.required}
                      />
                    ) : (
                      <input
                        id={`master-${f.name}`}
                        type={f.type}
                        className="input"
                        value={typeof formValues[f.name] === 'string' ? String(formValues[f.name]) : ''}
                        onChange={(e) => setFormValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                        required={f.required}
                        autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                      />
                    )}
                    <FieldError />
                  </>
                )}
              </div>
            ))}
          </div>
        </form>
        {visibleFields.some((f) => f.type === 'select') && lookups.classrooms.length === 0 && (
          <p className="mt-3 text-xs text-[var(--muted-strong)]">
            Sebagian pilihan referensi kosong. Pastikan rombel, guru, dan tahun ajaran sudah dibuat.
          </p>
        )}
      </Modal>
    </TatapLayout>
  )
}
