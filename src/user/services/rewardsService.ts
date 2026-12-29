/**
 * Loyalty rewards of the signed-in customer (GET /api/account/rewards). The
 * server identifies the customer from the session cookie, counts the
 * qualifying orders and issues the vouchers; nothing is stored in the browser.
 */

import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { apiRequest } from '../../shared/api/client'
import { useAuth } from '../context/AuthContext'

export type RewardStatus = 'available' | 'reserved' | 'redeemed' | 'expired' | 'unavailable'

export interface ApiReward {
  code: string
  /** QAR. */
  value: number
  /** The order count that earned it (6, 12, …). */
  milestone: number
  earnedAt: string
  status: RewardStatus
}

export interface ApiRewards {
  ordersPerReward: number
  /** QAR. */
  rewardValue: number
  qualifyingOrders: number
  /** 0 to ordersPerReward; equal to it = a reward was just unlocked. */
  cycleProgress: number
  ordersRemaining: number
  nextMilestone: number
  rewards: ApiReward[]
}

export async function fetchRewards(signal?: AbortSignal): Promise<ApiRewards> {
  return (await apiRequest<{ data: ApiRewards }>('/api/account/rewards', { signal })).data
}

/* ───────────── Shared copy (navbar, sidebar, My Rewards) ───────────── */

/**
 * The last answer of the API for the signed-in customer, in memory only, so
 * the navbar indicator, the sidebar badge and My Rewards always show the same
 * figures. It is re-read on navigation or tab focus once it is five minutes old
 * or an order or payment has changed it, and dropped on sign-out.
 */
interface RewardsState {
  userId: string | null
  data: ApiRewards | null
  failed: boolean
}

const EMPTY: RewardsState = { userId: null, data: null, failed: false }
/** Navigation and focus do not ask again within this time; opening My Rewards always does. */
const FRESH_MS = 5 * 60_000

let state = EMPTY
let loadedAt = 0
let pending: string | null = null
/** Counts invalidations, so an answer asked for before one is not trusted as fresh. */
let changes = 0
const listeners = new Set<() => void>()
const publish = (next: RewardsState) => {
  state = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** An order was placed or a payment checked: the next navigation reads the rewards again. */
export function invalidateRewards(): void {
  changes += 1
  loadedAt = 0
}

export function refreshRewards(userId: string, force = false): void {
  if (pending === userId) return
  if (!force && state.userId === userId && Date.now() - loadedAt < FRESH_MS) return
  pending = userId
  const askedAt = changes
  if (state.userId !== userId) publish({ userId, data: null, failed: false })
  else if (state.failed) publish({ ...state, failed: false })
  void fetchRewards()
    .then(
      (data) => {
        // Ignored when the customer signed out or changed meanwhile.
        if (state.userId === userId) publish({ userId, data, failed: false })
      },
      () => {
        if (state.userId === userId) publish({ ...state, failed: true })
      },
    )
    .finally(() => {
      if (pending === userId) pending = null
      loadedAt = askedAt === changes ? Date.now() : 0
    })
}

/** The signed-in customer's rewards; empty for a signed-out visitor. */
export function useRewards(): RewardsState {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { pathname } = useLocation()
  const snapshot = useSyncExternalStore(subscribe, () => state)

  useEffect(() => {
    if (userId) refreshRewards(userId)
    else if (state !== EMPTY) publish(EMPTY)
  }, [userId, pathname])

  useEffect(() => {
    if (!userId) return
    const onFocus = () => refreshRewards(userId)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [userId])

  return userId && snapshot.userId === userId ? snapshot : EMPTY
}

/** What the indicators show: usable vouchers, and the orders placed in the current cycle (0 right after a milestone). */
export function rewardIndicator(data: ApiRewards) {
  return {
    available: data.rewards.filter((reward) => reward.status === 'available').length,
    done: data.ordersPerReward - data.ordersRemaining,
    total: data.ordersPerReward,
  }
}
