import { resolveNavigation } from './navigation'

describe('navigation catalog', () => {
  it('maps approved ids to documented labels and keeps server hrefs and badges', () => {
    const items = resolveNavigation([
      { id: 'master', href: '/app/master/siswa?q=budi' },
      { id: 'inval', href: '/app/inval', badge: 3 },
    ])

    expect(items.map((item) => [item.id, item.label, item.href])).toEqual([
      ['master', 'Data Master', '/app/master/siswa?q=budi'],
      ['inval', 'Inval', '/app/inval'],
    ])
    expect(items[1]?.badge).toBe(3)
  })

  it('drops unknown ids, unapproved hrefs, and duplicates', () => {
    const items = resolveNavigation([
      { id: 'not-a-screen', href: '/app/not-a-screen' },
      { id: 'master', href: '/admin' },
      { id: 'master', href: 'javascript:alert(1)' },
      { id: 'gate', href: '/app/gate' },
      { id: 'gate', href: '/app/gate?status=late' },
      { id: 'kiosk', href: '/kiosk' },
    ])

    expect(items.map((item) => item.id)).toEqual(['gate', 'kiosk'])
    expect(items[0]?.href).toBe('/app/gate')
  })

  it('does not invent an entry for a permission or role label', () => {
    expect(resolveNavigation([{ id: 'report.export', href: '/app/reports' }])).toEqual([])
  })
})
