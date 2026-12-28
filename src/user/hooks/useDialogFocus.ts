import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface DialogFocusOptions {
  /** Move focus into the dialog when it opens (default true). Off when the component already focuses something. */
  initialFocus?: boolean
  /** Keep Tab / Shift+Tab inside the dialog while it is open (default true). */
  trap?: boolean
  /** Give focus back to the element that opened the dialog when it closes (default true). */
  restore?: boolean
}

/**
 * Keyboard focus of a storefront dialog, drawer or overlay (the same rules as
 * Admin's useDialog). Attach the returned ref to the dialog element. Closing
 * (Escape, outside click, close button) stays with each component: this hook
 * only moves focus in on open, keeps Tab inside while open, and on close returns
 * focus to the opener when focus would otherwise be lost (it never steals focus
 * from an element the visitor moved to, or from a page navigation's target).
 */
export function useDialogFocus<T extends HTMLElement>(open: boolean, options: DialogFocusOptions = {}) {
  const ref = useRef<T>(null)
  // Read when used (not effect dependencies): e.g. pausing the trap while a
  // dialog opened on top of this one is shown never re-runs the opening logic.
  const optionsRef = useRef(options)
  useEffect(() => {
    optionsRef.current = options
  })

  useEffect(() => {
    if (!open) return
    const { initialFocus = true } = optionsRef.current
    const node = ref.current
    if (!node) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusables = () =>
      Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0)

    if (initialFocus && !node.contains(document.activeElement)) {
      const first = node.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0]
      if (first) first.focus({ preventScroll: true })
      else {
        if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1')
        node.focus({ preventScroll: true })
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (optionsRef.current.trap === false || e.key !== 'Tab') return
      const list = focusables()
      if (list.length === 0) {
        e.preventDefault()
        return
      }
      const first = list[0]
      const last = list[list.length - 1]
      const active = document.activeElement
      if (!node.contains(active)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (optionsRef.current.restore === false || !opener || !opener.isConnected || node.contains(opener)) return
      // Only when focus was inside the closed dialog (now gone) or nowhere.
      const active = document.activeElement
      if (!active || active === document.body || node.contains(active) || !active.isConnected) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [open])

  return ref
}
