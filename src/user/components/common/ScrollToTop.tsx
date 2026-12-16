import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { scrollToAnchor } from '../../utils/scrollToAnchor'

/**
 * ScrollToTop
 *
 * Handles global scroll restoration across route transitions:
 * - When navigating to a new pathname (PUSH or REPLACE), scrolls window to top (0, 0).
 * - Preserves native scroll position restoration on browser back/forward (POP) navigation.
 * - Handles hash-anchor navigation (e.g. #section-id) by scrolling the target element into view:
 *   waits for late-rendered targets (e.g. after a refresh on /#clothes), keeps them aligned
 *   while content above loads, scrolls again when the same anchor is clicked again (new
 *   location key), and respects reduced motion (see utils/scrollToAnchor).
 * - Ignores query-string-only changes (does not reset scroll when only searchParams change).
 */
export const ScrollToTop = () => {
  const { pathname, hash, key } = useLocation()
  const navigationType = useNavigationType()
  const prevPathnameRef = useRef(pathname)

  useEffect(() => {
    const isNewPathname = prevPathnameRef.current !== pathname
    prevPathnameRef.current = pathname

    // If there is a valid hash anchor in the URL, attempt to scroll to it
    if (hash) {
      const targetId = decodeURIComponent(hash.slice(1))
      if (targetId) {
        // A new pathname starts at the top; the anchor scroll follows once its target renders.
        if (isNewPathname && navigationType !== 'POP') {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
        }
        return scrollToAnchor(targetId)
      }
    }

    // On POP navigation (browser back/forward), allow the browser's native scroll restoration
    if (navigationType === 'POP') {
      return
    }

    // If pathname changed (PUSH or REPLACE) and no hash anchor is targeted, scroll to top
    if (isNewPathname) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
    // `key` changes on every navigation, so clicking the same anchor again scrolls again.
  }, [pathname, hash, key, navigationType])

  return null
}

