import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { downloadTextFile } from '../features/settings/lib/backup'
import { shareOrDownloadFile } from './shareFile'

const FOLDER = 'MyWallet'

export interface SavedFile {
  /** Human-readable place the file ended up, e.g. "Documents/MyWallet/backup.json". */
  location: string
  /** Pass to shareSavedFile() to open the share sheet for it (native only). */
  uri: string | null
  /** True when there was no public folder to write to and only a share sheet was offered. */
  viaShareOnly: boolean
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function isCancel(error: unknown): boolean {
  return /cancel|dismiss/i.test(error instanceof Error ? error.message : String(error))
}

/**
 * Saves a file where the user can find it. In the installed Android app a
 * browser-style "download" goes nowhere (the WebView has no download handler),
 * so it's written to Documents/MyWallet/ — visible in any file manager — and,
 * if that folder isn't writable on this phone, handed to the share sheet so it
 * can still be sent to Drive, WhatsApp, Files, etc. Plain browsers download as before.
 */
export async function saveFile(
  filename: string,
  contents: string | Uint8Array,
  mimeType: string,
): Promise<SavedFile> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof contents === 'string') downloadTextFile(filename, contents, mimeType)
    else await shareOrDownloadFile(filename, contents, mimeType)
    return { location: `your browser's Downloads folder`, uri: null, viaShareOnly: false }
  }

  const data = typeof contents === 'string' ? contents : toBase64(contents)
  const encoding = typeof contents === 'string' ? Encoding.UTF8 : undefined

  try {
    const result = await Filesystem.writeFile({
      path: `${FOLDER}/${filename}`,
      data,
      directory: Directory.Documents,
      encoding,
      recursive: true,
    })
    return { location: `Documents/${FOLDER}/${filename}`, uri: result.uri, viaShareOnly: false }
  } catch (error) {
    console.error('Could not write to Documents, falling back to the share sheet:', error)
  }

  // Fallback: a cache file is always writable and shareable.
  const cached = await Filesystem.writeFile({
    path: filename,
    data,
    directory: Directory.Cache,
    encoding,
    recursive: true,
  })
  await shareSavedFile(cached.uri, filename)
  return { location: 'the share sheet (choose where to keep it)', uri: cached.uri, viaShareOnly: true }
}

/** Opens the system share sheet for a file saved by saveFile(). Cancelling is not an error. */
export async function shareSavedFile(uri: string, title: string): Promise<void> {
  try {
    await Share.share({ title, files: [uri], dialogTitle: 'Send or save your file' })
  } catch (error) {
    if (!isCancel(error)) throw error
  }
}
