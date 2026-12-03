import { describe, expect, it } from 'vitest'
import {
  CROP_SIZE,
  CropTooLargeError,
  MAX_JPEG_BYTES,
  base64ToBytes,
  bytesToBase64,
  canvasJpegBase64,
} from './capture'

function fakeCanvas(sizes: number[]): HTMLCanvasElement {
  let call = 0
  return {
    width: 0,
    height: 0,
    toBlob(callback: BlobCallback) {
      const size = sizes[Math.min(call, sizes.length - 1)] ?? 0
      call += 1
      callback(new Blob([new Uint8Array(size)], { type: 'image/jpeg' }))
    },
  } as unknown as HTMLCanvasElement
}

describe('BIO-07 camera crop and 40 KB JPEG ceiling', () => {
  it('round-trips bytes through base64', () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255])
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes))
  })

  it('keeps the canonical 256x256 crop size', () => {
    expect(CROP_SIZE).toBe(256)
    expect(MAX_JPEG_BYTES).toBe(40 * 1024)
  })

  it('returns a base64 JPEG that fits, lowering quality when needed', async () => {
    const canvas = fakeCanvas([50_000, 41_000, 39_000])
    const base64 = await canvasJpegBase64(canvas, MAX_JPEG_BYTES)
    expect(base64ToBytes(base64).byteLength).toBe(39_000)
  })

  it('fails closed instead of sending an oversized crop', async () => {
    const canvas = fakeCanvas([50_000])
    await expect(canvasJpegBase64(canvas, MAX_JPEG_BYTES)).rejects.toBeInstanceOf(CropTooLargeError)
  })
})
