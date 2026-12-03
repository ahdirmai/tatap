import { QRCodeSVG } from 'qrcode.react'

/**
 * Standards-compliant QR (ISO/IEC 18004) rendered as an inline SVG, so camera
 * scanners on student cards, gate passes, warning letters and verified
 * documents decode the server-issued payload instead of a decorative pattern.
 */
export function QrMatrix({
  value,
  size = 220,
  label = 'Kode QR',
}: {
  value: string
  size?: number
  label?: string
}) {
  return (
    <QRCodeSVG
      role="img"
      aria-label={label}
      value={value}
      size={size}
      level="M"
      marginSize={1}
      bgColor="#ffffff"
      fgColor="#0f172a"
      className="block rounded-xl bg-white"
    />
  )
}
