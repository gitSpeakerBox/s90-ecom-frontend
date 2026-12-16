import { useCallback, useEffect, useRef, useState } from 'react'
import type { NavSectionId } from './navCategories'

/** Hover intent: a short delay before opening (no flash when the pointer crosses the bar) and before closing. */
const OPEN_DELAY_MS = 120
const CLOSE_DELAY_MS = 180

/**
 * Open / close state of the desktop mega menu, shared by the three product-type
 * items so moving the pointer from one to the next switches panels without a
 * close-and-reopen flicker.
 */
export function useMegaMenu() {
  const [openId, setOpenId] = useState<NavSectionId | null>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current)
    if (closeTimer.current) clearTimeout(closeTimer.current)
    openTimer.current = null
    closeTimer.current = null
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  /** Opens a panel; immediately when one is already open (switching) or when asked (keyboard). */
  const open = useCallback(
    (id: NavSectionId, immediate = false) => {
      clearTimers()
      if (immediate || openId !== null) {
        setOpenId(id)
        return
      }
      openTimer.current = setTimeout(() => setOpenId(id), OPEN_DELAY_MS)
    },
    [clearTimers, openId]
  )

  const scheduleClose = useCallback(() => {
    clearTimers()
    closeTimer.current = setTimeout(() => setOpenId(null), CLOSE_DELAY_MS)
  }, [clearTimers])

  const close = useCallback(() => {
    clearTimers()
    setOpenId(null)
  }, [clearTimers])

  return { openId, open, scheduleClose, close }
}
