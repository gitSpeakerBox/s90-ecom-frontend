import { useSyncExternalStore } from 'react'

/**
 * Collection-level Active / Inactive status.
 *
 * An inactive collection is hidden from customer-facing collection browsing:
 * the header Collections menu, the collection cards on /jerseys and /shoes,
 * the home-page category strips, and its /collection/:slug page. Products and
 * their collection associations are not modified.
 *
 * This is deliberately separate from header-menu visibility (which only
 * controls whether a collection is listed in the menu) — both are kept.
 *
 * Source of truth: the category's `isActive` flag in MongoDB. The set below is
 * filled when categories are loaded (shared/services/categoryService) and
 * updated after the Admin saves a change through the API.
 */

type Listener = () => void
const listeners = new Set<Listener>()
let version = 0

function notify(): void {
  version++
  listeners.forEach((l) => l())
}

let inactiveSlugs = new Set<string>()

/** True unless the collection (by canonical slug) is inactive. */
export function isCollectionActive(slug: string): boolean {
  return !inactiveSlugs.has(slug)
}

/** Records a status the backend confirmed. */
export function setCollectionActive(slug: string, active: boolean): void {
  if (active === !inactiveSlugs.has(slug)) return
  if (active) inactiveSlugs.delete(slug)
  else inactiveSlugs.add(slug)
  notify()
}

/** Replaces every status with the backend's (after categories are loaded). Always notifies: the list itself changed. */
export function replaceCollectionStatuses(inactive: string[]): void {
  inactiveSlugs = new Set(inactive)
  notify()
}

export function subscribeCollectionAvailability(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getCollectionAvailabilityVersion(): number {
  return version
}

/** Re-renders the calling component when categories or their status change. */
export function useCollectionsVersion(): number {
  return useSyncExternalStore(subscribeCollectionAvailability, getCollectionAvailabilityVersion)
}
