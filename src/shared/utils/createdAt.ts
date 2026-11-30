/**
 * Creation timestamps for records created in the Admin.
 *
 * Records get an optional `createdAt` (ISO 8601) when they are created.
 * Catalog / demo records have none and their data is left as is. Listings
 * sort newest first: dated records by `createdAt` (descending), then records
 * without a date in their existing order, so nothing breaks or moves around
 * unpredictably.
 */

/** Timestamp for a record created now. */
export function createdNow(): string {
  return new Date().toISOString()
}

/** Milliseconds for a creation date, or undefined when missing / invalid. */
export function createdTime(value: string | undefined): number | undefined {
  if (!value) return undefined
  const t = Date.parse(value)
  return Number.isNaN(t) ? undefined : t
}

/** Newest first by creation date; records without one keep their order, after the dated ones. Stable. */
export function newestFirst<T>(rows: T[], createdOf: (row: T) => string | undefined): T[] {
  return rows
    .map((row, index) => ({ row, index, t: createdTime(createdOf(row)) }))
    .sort((a, b) => {
      if (a.t === undefined && b.t === undefined) return a.index - b.index
      if (a.t === undefined) return 1
      if (b.t === undefined) return -1
      return b.t - a.t || a.index - b.index
    })
    .map((x) => x.row)
}
