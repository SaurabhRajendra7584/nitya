import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { initNotifications, onNotificationOpened } from '../lib/notifications'

/** Creates the Android channel, asks for permission on first launch, and opens the right screen when a notification is tapped. */
export function useNotificationSetup(): void {
  const navigate = useNavigate()

  useEffect(() => {
    initNotifications().catch((error) => console.error('Could not set up notifications:', error))
  }, [])

  useEffect(() => onNotificationOpened((route) => navigate(route)), [navigate])
}
