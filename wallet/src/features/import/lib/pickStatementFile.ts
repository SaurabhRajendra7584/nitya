import { FilePicker } from '@capawesome/capacitor-file-picker'

/**
 * Opens the native file picker (Android/iOS) or the browser's own picker
 * (web) and returns a plain File — used instead of a bare `<input
 * type="file">`, which proved unreliable inside this app's Android WebView:
 * the system picker would close after a tap without ever handing a file
 * back to the page, silently, with nothing to explain why.
 *
 * Resolves to null when the user cancels — that's not an error.
 */
export async function pickStatementFile(): Promise<File | null> {
  let result: Awaited<ReturnType<typeof FilePicker.pickFiles>>

  try {
    result = await FilePicker.pickFiles({ readData: true, limit: 1 })
  } catch {
    // Some platforms reject the promise on cancel instead of resolving
    // with an empty file list.
    return null
  }

  const picked = result.files[0]
  if (!picked) return null

  if (picked.blob) {
    return new File([picked.blob], picked.name, { type: picked.mimeType })
  }

  if (picked.data) {
    const binary = atob(picked.data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return new File([bytes], picked.name, { type: picked.mimeType })
  }

  throw new Error("Couldn't read the selected file's contents.")
}
