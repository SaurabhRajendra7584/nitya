import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { getDoItBridge } from './embedded'

export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * Opens the system share sheet with the file when the platform supports
 * sharing files (most Android WebViews and mobile browsers), and otherwise
 * falls back to a normal browser download.
 */
export async function shareOrDownloadFile(
  filename: string,
  bytes: Uint8Array,
  mimeType: string,
): Promise<ShareResult> {
  const bridge = getDoItBridge()
  if (bridge?.saveFileBase64) {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    bridge.saveFileBase64(filename, btoa(binary), mimeType)
    return 'shared'
  }

  if (Capacitor.isNativePlatform()) {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const cached = await Filesystem.writeFile({ path: filename, data: btoa(binary), directory: Directory.Cache, recursive: true })
    try {
      await Share.share({ title: filename, files: [cached.uri], dialogTitle: 'Send or save your file' })
      return 'shared'
    } catch (error) {
      if (/cancel|dismiss/i.test(error instanceof Error ? error.message : String(error))) return 'cancelled'
      throw error
    }
  }

  const blob = new Blob([bytes as BlobPart], { type: mimeType })
  const file = new File([blob], filename, { type: mimeType })

  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // Any other failure falls through to a plain download.
    }
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}
