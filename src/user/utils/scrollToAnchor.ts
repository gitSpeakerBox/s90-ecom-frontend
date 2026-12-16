/**
 * Scrolls to an in-page anchor (e.g. the Home page's #jerseys / #shoes /
 * #clothes sections), robust to content that is still loading:
 *
 * - waits (up to `waitMs`) for the target element to exist;
 * - after scrolling, keeps the target aligned while content above it is still
 *   loading (banners, product rows), until the layout settles or the user
 *   scrolls themselves;
 * - honours `prefers-reduced-motion` (instant jump instead of smooth scroll).
 *
 * The sticky header offset comes from the target's CSS `scroll-margin-top`,
 * which `scrollIntoView` respects. Returns a cancel function.
 */
export function scrollToAnchor(id: string, { waitMs = 4000, settleMs = 2500 } = {}): () => void {
  if (typeof window === 'undefined' || !id) return () => {}
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  let cancelled = false
  let frame = 0
  let observer: ResizeObserver | null = null
  const timers: ReturnType<typeof setTimeout>[] = []

  const stopOnUserScroll = () => cleanup()
  const userEvents = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const

  function cleanup() {
    cancelled = true
    window.cancelAnimationFrame(frame)
    timers.forEach(clearTimeout)
    observer?.disconnect()
    userEvents.forEach((type) => window.removeEventListener(type, stopOnUserScroll))
  }

  const align = (element: HTMLElement, smooth: boolean) => {
    element.scrollIntoView({ behavior: smooth && !reduceMotion ? 'smooth' : 'auto', block: 'start' })
  }

  const onFound = (element: HTMLElement) => {
    align(element, true)
    // Keep the section aligned while content above it changes size (late images / rows).
    userEvents.forEach((type) => window.addEventListener(type, stopOnUserScroll, { passive: true }))
    if (typeof ResizeObserver !== 'undefined') {
      let lastTop = element.getBoundingClientRect().top
      observer = new ResizeObserver(() => {
        if (cancelled) return
        const top = element.getBoundingClientRect().top
        if (Math.abs(top - lastTop) > 2) align(element, false)
        lastTop = element.getBoundingClientRect().top
      })
      observer.observe(document.body)
    }
    timers.push(setTimeout(cleanup, settleMs))
  }

  const started = Date.now()
  const find = () => {
    if (cancelled) return
    const element = document.getElementById(id)
    if (element) {
      onFound(element)
      return
    }
    if (Date.now() - started < waitMs) frame = window.requestAnimationFrame(find)
  }
  frame = window.requestAnimationFrame(find)
  return cleanup
}
