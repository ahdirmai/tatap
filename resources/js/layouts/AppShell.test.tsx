import { render, screen, within } from '@testing-library/react'
import { AppShell } from './AppShell'

describe('AppShell', () => {
  it('exposes a skip link that targets the main landmark', () => {
    render(
      <AppShell>
        <p>konten</p>
      </AppShell>,
    )

    expect(screen.getByRole('link', { name: 'Lewati ke konten utama' })).toHaveAttribute(
      'href',
      '#main',
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })

  it('renders no navigation links when the server sends no nav entries', () => {
    render(
      <AppShell nav={[]}>
        <p>konten</p>
      </AppShell>,
    )

    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('navigation', { name: 'Navigasi utama' })).not.toBeInTheDocument()
  })

  it('renders only server-resolved entries and marks the active screen', () => {
    render(
      <AppShell
        active="inval"
        nav={[
          { id: 'master', href: '/app/master' },
          { id: 'inval', href: '/app/inval', badge: 2 },
          { id: 'unknown-screen', href: '/app/unknown' },
        ]}
      >
        <p>konten</p>
      </AppShell>,
    )

    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' })
    const links = within(nav).getAllByRole('link')

    expect(links).toHaveLength(2)
    expect(links[0]).toHaveTextContent('Data Master')
    expect(links[0]).toHaveAttribute('href', '/app/master')
    expect(links[1]).toHaveTextContent('Inval')
    expect(links[1]).toHaveTextContent('2')
    expect(links[1]).toHaveAttribute('aria-current', 'page')
  })

  it('keeps unapproved hrefs out of the DOM', () => {
    render(
      <AppShell nav={[{ id: 'master', href: 'https://example.test/phish' }]}>
        <p>konten</p>
      </AppShell>,
    )

    expect(screen.queryByRole('navigation', { name: 'Navigasi utama' })).not.toBeInTheDocument()
  })
})
