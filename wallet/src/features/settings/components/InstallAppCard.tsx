import { useState } from 'react'
import { Download, Share, SquarePlus } from 'lucide-react'
import { Card } from '../../../components/ui/Card'
import { useInstallPrompt } from '../../../hooks/useInstallPrompt'

export function InstallAppCard() {
  const { state, promptInstall } = useInstallPrompt()
  const [dismissedPrompt, setDismissedPrompt] = useState(false)

  // Nothing to offer once it's already running as an installed app.
  if (state === 'installed') return null

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Download size={18} className="text-accent-ink" />
        <h2 className="text-sm font-medium">Install on your phone</h2>
      </div>

      <p className="text-xs text-subtle">
        Adds MyWallet to your home screen so it opens like a normal app and works with no
        connection at all. Your data stays on the device either way.
      </p>

      {state === 'promptable' && (
        <>
          <button
            type="button"
            onClick={async () => {
              const outcome = await promptInstall()
              if (outcome === 'dismissed') setDismissedPrompt(true)
            }}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent-from to-accent-to text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
          >
            <Download size={16} strokeWidth={2.5} />
            Install app
          </button>
          {dismissedPrompt && (
            <p className="text-xs text-faint">
              Install cancelled — you can start it again any time from here.
            </p>
          )}
        </>
      )}

      {state === 'ios-manual' && (
        <ol className="space-y-2 text-xs text-subtle">
          <li className="flex items-center gap-2">
            <Share size={14} className="shrink-0 text-accent-ink" />
            <span>
              1. Tap the <span className="font-medium text-muted">Share</span> button in
              Safari&apos;s toolbar.
            </span>
          </li>
          <li className="flex items-center gap-2">
            <SquarePlus size={14} className="shrink-0 text-accent-ink" />
            <span>
              2. Choose <span className="font-medium text-muted">Add to Home Screen</span>.
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span className="w-3.5 shrink-0" />
            <span>
              3. Tap <span className="font-medium text-muted">Add</span> — the icon appears with
              your other apps.
            </span>
          </li>
        </ol>
      )}

      {state === 'browser-menu' && (
        <p className="text-xs text-subtle">
          Open your browser&apos;s menu and choose{' '}
          <span className="font-medium text-muted">Install app</span> or{' '}
          <span className="font-medium text-muted">Add to Home screen</span>. On a phone, make
          sure you opened this page over <span className="font-medium text-muted">https</span>.
        </p>
      )}
    </Card>
  )
}
