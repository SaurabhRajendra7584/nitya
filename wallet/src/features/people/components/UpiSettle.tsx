import { Link } from 'react-router-dom'
import { Send, Wallet } from 'lucide-react'
import { formatMinor } from '../../../lib/currency'
import { showNotice } from '../../../lib/notice'
import { buildUpiLink, getMyUpiId, isValidUpiId } from '../../../lib/upi'
import { getDoItBridge } from '../../../lib/embedded'
import type { Person } from '../../../types'

/** One-tap UPI: ask for money someone owes you, or pay someone you owe (needs their UPI id). */
export function UpiSettle({ person, balanceMinor }: { person: Person; balanceMinor: number }) {
  const amountMinor = Math.abs(balanceMinor)

  async function ask() {
    const vpa = getMyUpiId()
    const link = buildUpiLink({ vpa, name: 'Me', amountMinor, note: 'Settle up' })
    const message = `Hi ${person.name}, please settle ${formatMinor(amountMinor)}. Pay via UPI to ${vpa}\n${link}`
    try {
      if (navigator.share) {
        await navigator.share({ text: message })
        return
      }
      await navigator.clipboard.writeText(message)
      showNotice({ message: 'Request copied — paste it in a chat.' })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      showNotice({ message: 'Could not share the request.', tone: 'warning' })
    }
  }

  function pay() {
    if (!person.upiId) return
    const link = buildUpiLink({ vpa: person.upiId, name: person.name, amountMinor, note: 'Settle up' })
    const bridge = getDoItBridge()
    if (bridge?.openExternal) bridge.openExternal(link)
    else window.location.href = link
  }

  const myUpi = getMyUpiId()

  if (balanceMinor > 0) {
    return isValidUpiId(myUpi) ? (
      <button
        type="button"
        onClick={ask}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-content active:bg-pressed"
      >
        <Send size={16} /> Ask via UPI · {formatMinor(amountMinor)}
      </button>
    ) : (
      <Link to="/account" className="block text-center text-xs text-accent-ink">
        Add your UPI ID in Account to send "pay me" links
      </Link>
    )
  }

  if (balanceMinor < 0) {
    return person.upiId && isValidUpiId(person.upiId) ? (
      <button
        type="button"
        onClick={pay}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-content active:bg-pressed"
      >
        <Wallet size={16} /> Pay {person.name} via UPI · {formatMinor(amountMinor)}
      </button>
    ) : (
      <p className="text-center text-xs text-faint">Add {person.name}'s UPI ID (edit person) for a one-tap Pay button.</p>
    )
  }

  return null
}
