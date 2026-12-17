import { FilePicker } from '@capawesome/capacitor-file-picker'

const MAX_EDGE = 1280
const JPEG_QUALITY = 0.72

function loadBitmap(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob).then((bitmap) => ({
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    }))
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () =>
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      })
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Couldn't read that image."))
    }
    image.src = url
  })
}

/** Downscales to MAX_EDGE and re-encodes as JPEG — a phone photo is several MB, a receipt needs ~150 KB. */
export async function blobToReceiptDataUrl(blob: Blob): Promise<string> {
  const { source, width, height, release } = await loadBitmap(blob)
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error("Couldn't process that image.")
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  } finally {
    release()
  }
}

/** Lets the user pick a photo from the gallery/files; resolves to null if they cancel. */
export async function pickReceiptImage(): Promise<string | null> {
  let result: Awaited<ReturnType<typeof FilePicker.pickImages>>
  try {
    result = await FilePicker.pickImages({ readData: true, limit: 1 })
  } catch {
    return null
  }

  const picked = result.files[0]
  if (!picked) return null

  if (picked.blob) return blobToReceiptDataUrl(picked.blob)

  if (picked.data) {
    const binary = atob(picked.data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return blobToReceiptDataUrl(new Blob([bytes], { type: picked.mimeType }))
  }

  throw new Error("Couldn't read the selected photo.")
}
