import { useSyncExternalStore } from 'react'
import { apiRequest } from '../api/client'

/**
 * Women's jersey measurement chart (Admin › Settings › Women's Size Chart),
 * stored in MongoDB as the `womens_size_chart` setting and read through
 * GET /api/settings/womens_size_chart. Same layout as the men's chart.
 */

export interface WomensSizeChartRow {
  label: string
  length: string
  width: string
  weight: string
  height: string
}

type State = { status: 'idle' | 'loading' | 'loaded' | 'error'; rows: WomensSizeChartRow[] }

let state: State = { status: 'idle', rows: [] }
const listeners = new Set<() => void>()
const setState = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

/** Loads the saved chart (called each time the size guide opens, so it is always current). */
export async function loadWomensSizeChart(): Promise<void> {
  setState({ ...state, status: state.status === 'loaded' ? 'loaded' : 'loading' })
  try {
    const res = await apiRequest<{ data: { value: { rows?: WomensSizeChartRow[] } | null } }>('/api/settings/womens_size_chart')
    setState({ status: 'loaded', rows: res.data.value?.rows ?? [] })
  } catch {
    setState({ ...state, status: 'error' })
  }
}

export function useWomensSizeChart(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state
  )
}

/** A chart row as table cells, in the column order Label, Length, Width, Weight, Height. */
export const womensRowCells = (r: WomensSizeChartRow): string[] => [r.label, r.length, r.width, r.weight, r.height]
