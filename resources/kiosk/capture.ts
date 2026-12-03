export const CROP_SIZE = 256
export const MAX_JPEG_BYTES = 40 * 1024

const JPEG_QUALITIES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]

export class CameraUnavailableError extends Error {
  readonly code = 'CAMERA_UNAVAILABLE'
  constructor(message = 'Kamera tidak tersedia di perangkat ini.') {
    super(message)
    this.name = 'CameraUnavailableError'
  }
}

export class CropTooLargeError extends Error {
  readonly code = 'CROP_TOO_LARGE'
  constructor(bytes: number) {
    super(`Crop JPEG is ${bytes} bytes; the contract limit is ${MAX_JPEG_BYTES}.`)
    this.name = 'CropTooLargeError'
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

/** Center-crops a 3:4-ish video frame into the canonical 256x256 square. */
export function drawCenterCrop(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
  const source = Math.min(video.videoWidth, video.videoHeight)
  if (source <= 0) throw new CameraUnavailableError('Frame kamera belum siap.')
  canvas.width = CROP_SIZE
  canvas.height = CROP_SIZE
  const context = canvas.getContext('2d')
  if (context === null) throw new CameraUnavailableError('Canvas 2D tidak tersedia.')
  context.drawImage(
    video,
    (video.videoWidth - source) / 2,
    (video.videoHeight - source) / 2,
    source,
    source,
    0,
    0,
    CROP_SIZE,
    CROP_SIZE,
  )
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  const { promise, resolve } = Promise.withResolvers<Blob | null>()
  canvas.toBlob(resolve, 'image/jpeg', quality)
  return promise
}

/** Re-encodes until the JPEG fits the 40 KB cap; never sends an oversized crop. */
export async function canvasJpegBase64(
  canvas: HTMLCanvasElement,
  maxBytes = MAX_JPEG_BYTES,
): Promise<string> {
  let lastSize = 0
  for (const quality of JPEG_QUALITIES) {
    const blob = await toBlob(canvas, quality)
    if (blob === null) throw new CameraUnavailableError('Kamera gagal menghasilkan gambar.')
    lastSize = blob.size
    if (blob.size <= maxBytes) {
      return bytesToBase64(new Uint8Array(await blob.arrayBuffer()))
    }
  }
  throw new CropTooLargeError(lastSize)
}

export async function captureFaceCrop(video: HTMLVideoElement): Promise<string> {
  const canvas = document.createElement('canvas')
  drawCenterCrop(video, canvas)
  return canvasJpegBase64(canvas)
}

export async function startKioskCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraUnavailableError('Kamera membutuhkan HTTPS dan dukungan browser.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
  })
  video.srcObject = stream
  await video.play()
  return stream
}

export function stopKioskCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}
