import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

// Error boundaries have no hooks equivalent, so this stays a class component.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
  }

  render() {
    const { error } = this.state

    if (!error) return this.props.children

    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4">
        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-5">
          <div className="mb-3 flex items-center gap-2 text-danger">
            <AlertTriangle size={20} />
            {/* Not `text-base`: this theme defines a semantic color named
                "base" (the page background), and Tailwind's generated
                `text-base` color utility silently wins over the built-in
                font-size one of the same name, overriding the danger-red
                inherited from the parent with a near-invisible color. */}
            <h1 className="text-[15px] font-medium tracking-tight">Something went wrong</h1>
          </div>
          <p className="text-sm text-subtle">
            Your expenses are still saved on this device — this screen just failed to render.
          </p>
          <p className="mt-3 rounded-xl bg-well px-3 py-2 font-mono text-xs break-words text-subtle">
            {error.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 w-full rounded-xl bg-gradient-to-br from-accent-from to-accent-to py-3 text-sm font-medium text-on-accent shadow-lg shadow-accent-from/40 transition-transform active:scale-[0.98]"
        >
          Reload the app
        </button>
      </div>
    )
  }
}
