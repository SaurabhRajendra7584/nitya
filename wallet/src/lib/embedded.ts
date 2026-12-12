/**
 * The wallet ships inside the Do-It task manager app, where an Android
 * WebView screen (WalletActivity.kt) hosts it and exposes this bridge as
 * `window.DoItBridge`. In a normal browser it is undefined, so every caller
 * falls back to plain web behaviour.
 */
interface DoItBridge {
  isEmbedded(): boolean
  /** Leave the wallet and return to the task list. */
  openTasks(): void
  /** Blob downloads don't work in a WebView; this opens Android's "save as". */
  saveFile(filename: string, contents: string, mimeType: string): void
}

export function getDoItBridge(): DoItBridge | null {
  const bridge = (window as unknown as { DoItBridge?: DoItBridge }).DoItBridge
  return bridge ?? null
}

export const isEmbeddedInDoIt = getDoItBridge() !== null
