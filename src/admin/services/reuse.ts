/**
 * Short in-memory reuse of Admin answers, so returning to a page does not ask
 * for the same figures again. Forgotten whenever the Admin changes orders or
 * accounts and when new orders arrive. Changes made elsewhere (another Admin,
 * another device) show after the time-to-live at the latest.
 */
const entries = new Map<string, { expiresAt: number; value: Promise<unknown> }>()

export const REUSE_MS = 30_000

export function reuse<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.value as Promise<T>
  if (entries.size >= 20) entries.clear()
  const value = load()
  entries.set(key, { expiresAt: Date.now() + REUSE_MS, value })
  // A failure is not kept: the next call tries again.
  value.catch(() => {
    if (entries.get(key)?.value === value) entries.delete(key)
  })
  return value
}

export function forgetReused(): void {
  entries.clear()
}
