import { useCallback, useEffect, useRef, useState } from 'react'
import type { Order } from '../../../../shared/types/order'

/**
 * Order details › items card: "Show all items" on mobile, and the fade at the
 * bottom of the scrolling list on desktop (more than 4 items, not yet scrolled
 * to the end).
 */
export function useOrderItemsScroll(order: Order | null) {
  const [expanded, setExpanded] = useState(false)
  const [hasMoreBelow, setHasMoreBelow] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const checkScrollFade = useCallback(() => {
    const el = scrollRef.current
    if (!el || !order || order.items.length <= 4) {
      setHasMoreBelow(false)
      return
    }
    if (window.innerWidth < 768) {
      setHasMoreBelow(false)
      return
    }
    const isScrollable = el.scrollHeight > el.clientHeight
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 6
    setHasMoreBelow(isScrollable && !atBottom)
  }, [order])

  useEffect(() => {
    const timer = setTimeout(() => {
      checkScrollFade()
    }, 50)
    return () => clearTimeout(timer)
  }, [order, checkScrollFade])

  useEffect(() => {
    const handleResize = () => checkScrollFade()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [checkScrollFade])

  const toggleExpanded = useCallback(() => setExpanded((prev) => !prev), [])

  return { expanded, toggleExpanded, hasMoreBelow, onScroll: checkScrollFade, scrollRef }
}

export type OrderItemsScroll = ReturnType<typeof useOrderItemsScroll>
