import { render, screen } from '@testing-library/react'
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

  it('renders no navigation links until the route and permission map is accepted', () => {
    render(
      <AppShell>
        <p>konten</p>
      </AppShell>,
    )

    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})
