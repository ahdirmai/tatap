import { useState } from 'react'

export type BrandMarkVariant = 'dark' | 'light' | 'mono' | 'school-placeholder'

interface TatapBrandMarkProps {
  /** Optional school white-label logo path (US-01); falls back cleanly to TATAP brand icon. */
  logoPath?: string | null
  variant?: BrandMarkVariant
  size?: number
  className?: string
  alt?: string
}

const VARIANT_SRC: Record<BrandMarkVariant, string> = {
  dark: '/brand/tatap-icon-dark.svg',
  light: '/brand/tatap-icon-light.svg',
  mono: '/brand/tatap-mark-mono.svg',
  'school-placeholder': '/brand/tatap-school-placeholder.svg',
}

function resolveSafeLogoUrl(logoPath?: string | null): string | null {
  if (!logoPath) return null
  const trimmed = logoPath.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('/')) return trimmed
  if (trimmed.startsWith('storage/')) return `/${trimmed}`
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `/storage/${trimmed}`
}

export function TatapBrandMark({
  logoPath,
  variant = 'dark',
  size = 32,
  className = '',
  alt = '',
}: TatapBrandMarkProps) {
  const [failed, setFailed] = useState(false)
  const schoolSrc = !failed ? resolveSafeLogoUrl(logoPath) : null
  const src = schoolSrc ?? VARIANT_SRC[variant]
  const radiusClass = size >= 40 ? 'rounded-[13px]' : size >= 32 ? 'rounded-xl' : 'rounded-lg'

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt === '' ? true : undefined}
      decoding="async"
      onError={() => {
        if (schoolSrc) setFailed(true)
      }}
      className={`shrink-0 object-contain select-none ${radiusClass} ${className}`.trim()}
      style={{ width: size, height: size }}
    />
  )
}
