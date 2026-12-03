import { fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import { DataMasterWorkspace, MASTER_GROUPS } from './DataMasterWorkspace'
import { applyMasterChange, parseMasterSearch, toMasterSearch } from './masterQuery'

describe('masterQuery', () => {
  it('removes unknown parameters and returns a clean URL for default state', () => {
    const { state, removed } = parseMasterSearch('?foo=1&bar=2')

    expect(removed).toEqual(['foo', 'bar'])
    expect(state).toEqual({ page: 1, per: 50 })
    expect(toMasterSearch(state)).toBe('')
  })

  it('round-trips the approved parameters and rejects invalid values', () => {
    const { state, removed } = parseMasterSearch(
      '?view=tanpa-wajah&q=budi&page=2&per=100&sort=nama&dir=asc',
    )
    expect(removed).toEqual([])
    expect(toMasterSearch(state)).toBe(
      'view=tanpa-wajah&q=budi&page=2&per=100&sort=nama&dir=asc',
    )

    const invalid = parseMasterSearch('?page=0&per=25&dir=sideways').state
    expect(invalid).toEqual({ page: 1, per: 50 })
  })

  it('resets the page when the query or a filter changes, but not for detail', () => {
    const base = parseMasterSearch('?page=3&q=budi').state

    expect(applyMasterChange(base, { q: 'siti' }).page).toBe(1)
    expect(applyMasterChange(base, { status: 'aktif' }).page).toBe(1)
    expect(applyMasterChange(base, { detail: 'uuid' }).page).toBe(3)
  })
})

describe('DataMasterWorkspace', () => {
  it('renders all nine entity groups and marks the active group', () => {
    render(
      <DataMasterWorkspace activeGroup="rombel" counts={{ rombel: 60 }} onGroupChange={() => {}}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )

    const rail = screen.getByRole('navigation', { name: 'Grup Data Master' })
    expect(within(rail).getAllByRole('button')).toHaveLength(MASTER_GROUPS.length)
    expect(MASTER_GROUPS).toHaveLength(9)
    expect(within(rail).getByRole('button', { name: /Rombel & Siswa/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(rail).getByRole('button', { name: /Rombel & Siswa/ })).toHaveTextContent('60')
  })

  it('changes group from the small-screen selector', () => {
    const onGroupChange = vi.fn()
    render(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={onGroupChange}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )

    fireEvent.change(screen.getByRole('combobox', { name: 'Grup Data Master' }), {
      target: { value: 'jadwal' },
    })
    expect(onGroupChange).toHaveBeenCalledWith('jadwal')
  })

  it('shows the read-only badge only when the server says the user cannot write', () => {
    const { rerender } = render(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={() => {}}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )
    expect(screen.queryByText('Hanya lihat')).not.toBeInTheDocument()

    rerender(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={() => {}} readOnly>
        <p>isi</p>
      </DataMasterWorkspace>,
    )
    expect(screen.getByText('Hanya lihat')).toBeVisible()
  })

  it('hides zero health chips, caps five, and shows a neutral chip when all are zero', () => {
    const onHealthFilter = vi.fn()
    const { rerender } = render(
      <DataMasterWorkspace
        activeGroup="rombel"
        onGroupChange={() => {}}
        onHealthFilter={onHealthFilter}
        health={[{ id: 'duplikat', label: 'Potensi duplikat', count: 0, tone: 'warning' }]}
      >
        <p>isi</p>
      </DataMasterWorkspace>,
    )
    expect(screen.getByText('Data sehat')).toBeInTheDocument()

    const health = [
      { id: 'duplikat', label: 'Potensi duplikat', count: 0, tone: 'warning' as const },
      { id: 'tanpa-rombel', label: 'Tanpa rombel', count: 4, tone: 'info' as const },
      { id: 'guru-jadwal', label: 'Guru tanpa jadwal', count: 2, tone: 'warning' as const },
      { id: 'enrollment', label: 'Belum enrollment', count: 9, tone: 'info' as const },
      { id: 'consent', label: 'Consent belum', count: 3, tone: 'danger' as const },
      { id: 'lain', label: 'Chip keenam', count: 1, tone: 'neutral' as const },
      { id: 'lagi', label: 'Chip ketujuh', count: 1, tone: 'neutral' as const },
    ]

    rerender(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={() => {}} health={health} onHealthFilter={onHealthFilter}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )

    expect(screen.queryByText(/Potensi duplikat/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Chip ketujuh/)).not.toBeInTheDocument()
    expect(screen.getByText(/Belum enrollment/)).toHaveTextContent('9')

    fireEvent.click(screen.getByRole('button', { name: /Tanpa rombel/ }))
    expect(onHealthFilter).toHaveBeenCalledWith('tanpa-rombel')
  })

  it('keeps the detail region out of the DOM until a row is selected', () => {
    const { rerender } = render(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={() => {}}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )
    expect(screen.queryByRole('complementary', { name: 'Detail baris' })).not.toBeInTheDocument()

    rerender(
      <DataMasterWorkspace activeGroup="rombel" onGroupChange={() => {}} detail={<p>detail</p>}>
        <p>isi</p>
      </DataMasterWorkspace>,
    )
    expect(screen.getByRole('complementary', { name: 'Detail baris' })).toHaveTextContent('detail')
  })
})
