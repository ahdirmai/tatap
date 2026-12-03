import { render, screen } from '@testing-library/react'
import { StatusBadge, type StatusTone } from './StatusBadge'

const TONES: Array<[StatusTone, string]> = [
  ['present', 'bg-status-present'],
  ['warning', 'bg-status-warning'],
  ['danger', 'bg-status-danger'],
  ['info', 'bg-status-info'],
  ['neutral', 'bg-status-neutral'],
]

describe('StatusBadge', () => {
  it.each(TONES)('renders %s as text plus a decorative icon, never color alone', (tone, className) => {
    const { container } = render(<StatusBadge tone={tone}>Hadir</StatusBadge>)

    expect(screen.getByText('Hadir')).toBeInTheDocument()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('Hadir')).toHaveClass(className)
  })
})
