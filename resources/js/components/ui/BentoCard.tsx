import type { ReactNode } from 'react'

type BentoCardProps = {
  children: ReactNode
  className?: string
}

export function BentoCard({ children, className = '' }: BentoCardProps) {
  return (
    <section
      className={`rounded-card border border-white/80 bg-surface p-6 shadow-card sm:p-8 ${className}`}
    >
      {children}
    </section>
  )
}
