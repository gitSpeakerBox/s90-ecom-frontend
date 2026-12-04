import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CircleAlert, LoaderCircle, Pencil, Truck } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { DataTable } from '../components/DataTable'
import { Badge } from '../components/StatusBadge'
import type { Column } from '../utils/table'
import { useAdminData } from '../context/AdminDataContext'
import { useAdminAuth } from '../context/AdminAuthContext'
import { ApiError, errorMessage } from '../../shared/api/client'
import { loadShippingSettings } from '../../shared/services/shippingService'
import {
  loadAdminShippingSettings,
  saveShippingSettings,
  validateDeliveryDays,
  validateMinQuantity,
  validateShippingFee,
  type DeliveryDaysInput,
  type AdminShippingRow,
  type AdminShippingSettings,
} from '../services/settingsAdminService'

/**
 * Admin › Settings › Shipping & Delivery: one shipping charge (in the country's
 * currency) and estimated delivery days per delivery country, plus the
 * free-shipping quantity. Loaded from and saved to MongoDB
 * (GET / PUT /api/admin/settings/shipping); saving needs the admin role.
 *
 * Read-only by default: Edit enables the fields, Save Changes validates and
 * saves them (then shows the saved values read-only), Cancel restores the
 * saved values. Nothing is saved while typing.
 */
export function SettingsPage() {
  const { notify } = useAdminData()
  const { hasPermission } = useAdminAuth()
  const canEdit = hasPermission('settings:write')
  const [loaded, setLoaded] = useState<AdminShippingSettings | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fees, setFees] = useState<Record<string, string>>({})
  const [days, setDays] = useState<Record<string, DeliveryDaysInput>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [minQuantity, setMinQuantity] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [editing, setEditing] = useState(false)

  /** Shows saved settings in the form fields (after loading, saving or cancelling). */
  const showSaved = (data: AdminShippingSettings) => {
    setFees(Object.fromEntries(data.rates.map((r) => [r.countryCode, String(r.fee)])))
    setDays(Object.fromEntries(data.rates.map((r) => [r.countryCode, { min: String(r.deliveryDays.min), max: String(r.deliveryDays.max) }])))
    setMinQuantity(String(data.freeShippingMinQuantity))
  }

  const startEditing = () => {
    if (!loaded || !canEdit) return
    setErrors({})
    setSaveError(null)
    setEditing(true)
  }

  /** Discards unsaved changes: back to the saved values, read-only. */
  const cancelEditing = () => {
    if (saving) return
    if (loaded) showSaved(loaded)
    setErrors({})
    setSaveError(null)
    setEditing(false)
  }

  useEffect(() => {
    let cancelled = false
    loadAdminShippingSettings()
      .then((data) => {
        if (cancelled) return
        setLoaded(data)
        showSaved(data)
        setEditing(false)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadNonce])

  const setFee = (code: string, value: string) => {
    setFees((f) => ({ ...f, [code]: value }))
    setErrors((e) => ({ ...e, [code]: '' }))
    setSaveError(null)
  }

  const setDay = (code: string, which: 'min' | 'max', value: string) => {
    setDays((d) => ({ ...d, [code]: { ...(d[code] ?? { min: '', max: '' }), [which]: value } }))
    setErrors((e) => ({ ...e, [`days-${code}-min`]: '', [`days-${code}-max`]: '' }))
    setSaveError(null)
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!loaded || saving || !editing) return
    setSaveError(null)
    const errs: Record<string, string> = {}
    for (const row of loaded.rates) {
      const problem = validateShippingFee(fees[row.countryCode] ?? '')
      if (problem) errs[row.countryCode] = problem
      const dayProblems = validateDeliveryDays(days[row.countryCode])
      if (dayProblems.min) errs[`days-${row.countryCode}-min`] = dayProblems.min
      if (dayProblems.max) errs[`days-${row.countryCode}-max`] = dayProblems.max
    }
    const qtyProblem = validateMinQuantity(minQuantity)
    if (qtyProblem) errs.minQuantity = qtyProblem
    setErrors(errs)
    const firstDays = loaded.rates
      .flatMap((r) => [`days-${r.countryCode}-min`, `days-${r.countryCode}-max`])
      .find((k) => errs[k] && !loaded.rates.some((r) => errs[r.countryCode]))
    if (firstDays) {
      e.currentTarget.querySelector<HTMLInputElement>(`input[name="${firstDays}"]`)?.focus()
      return
    }
    if (qtyProblem && !loaded.rates.some((r) => errs[r.countryCode])) {
      e.currentTarget.querySelector<HTMLInputElement>('input[name="freeShippingMinQuantity"]')?.focus()
      return
    }
    const firstInvalid = loaded.rates.find((r) => errs[r.countryCode])
    if (firstInvalid) {
      e.currentTarget.querySelector<HTMLInputElement>(`input[name="fee-${firstInvalid.countryCode}"]`)?.focus()
      return
    }
    setSaving(true)
    try {
      const saved = await saveShippingSettings(loaded, fees, minQuantity, days)
      setLoaded(saved)
      showSaved(saved)
      setEditing(false)
      // Keep the storefront copy in this browser current as well.
      void loadShippingSettings().catch(() => {})
      notify('Shipping charges and delivery days saved. Checkout and product pages use the new values.', 'success')
    } catch (err) {
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const issue of err.issues) {
          const m = /^value\.rates\.(\d+)\./.exec(issue.path ?? '') ?? /^rates\.(\d+)\./.exec(issue.path ?? '')
          const row = m ? loaded.rates[Number(m[1])] : undefined
          const dayField = /deliveryDays\.(min|max)/.exec(issue.path ?? '')
          if (row && dayField) fieldErrors[`days-${row.countryCode}-${dayField[1]}`] = issue.message
          else if (row) fieldErrors[row.countryCode] = issue.message
          if (/freeShippingMinQuantity/.test(issue.path ?? '')) fieldErrors.minQuantity = issue.message
        }
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
      }
      notify(`Could not save the shipping charges: ${errorMessage(err)}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<AdminShippingRow>[] = [
    {
      key: 'country',
      header: 'Country',
      render: (r) => (
        <span className="adm-cell-primary">
          {r.name.en} <span className="adm-muted" dir="rtl" lang="ar">· {r.name.ar}</span>
        </span>
      ),
    },
    { key: 'currency', header: 'Currency', render: (r) => <Badge tone="neutral">{r.currency}</Badge> },
    {
      key: 'fee',
      header: 'Shipping Charge',
      render: (r) => (
        <div className="adm-field" style={{ margin: 0, maxWidth: 220 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              className="adm-input adm-num"
              name={`fee-${r.countryCode}`}
              inputMode="decimal"
              aria-label={`Shipping charge for ${r.name.en} (${r.currency})`}
              aria-invalid={Boolean(errors[r.countryCode]) || undefined}
              aria-describedby={errors[r.countryCode] ? `fee-${r.countryCode}-error` : undefined}
              value={fees[r.countryCode] ?? ''}
              disabled={!editing || saving}
              onChange={(e) => setFee(r.countryCode, e.target.value)}
            />
            <span className="adm-muted">{r.currency}</span>
          </span>
          {errors[r.countryCode] && (
            <span id={`fee-${r.countryCode}-error`} className="adm-field-error" role="alert">
              {errors[r.countryCode]}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'deliveryDays',
      header: 'Delivery Days',
      render: (r) => {
        const minErr = errors[`days-${r.countryCode}-min`]
        const maxErr = errors[`days-${r.countryCode}-max`]
        const errId = `days-${r.countryCode}-error`
        return (
          <div className="adm-field" style={{ margin: 0, maxWidth: 240 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                className="adm-input adm-num"
                style={{ width: 64 }}
                name={`days-${r.countryCode}-min`}
                inputMode="numeric"
                aria-label={`Minimum delivery days for ${r.name.en}`}
                aria-invalid={Boolean(minErr) || undefined}
                aria-describedby={minErr || maxErr ? errId : undefined}
                value={days[r.countryCode]?.min ?? ''}
                disabled={!editing || saving}
                onChange={(e) => setDay(r.countryCode, 'min', e.target.value)}
              />
              <span className="adm-muted" aria-hidden="true">–</span>
              <input
                className="adm-input adm-num"
                style={{ width: 64 }}
                name={`days-${r.countryCode}-max`}
                inputMode="numeric"
                aria-label={`Maximum delivery days for ${r.name.en}`}
                aria-invalid={Boolean(maxErr) || undefined}
                aria-describedby={minErr || maxErr ? errId : undefined}
                value={days[r.countryCode]?.max ?? ''}
                disabled={!editing || saving}
                onChange={(e) => setDay(r.countryCode, 'max', e.target.value)}
              />
              <span className="adm-muted">days</span>
            </span>
            {(minErr || maxErr) && (
              <span id={errId} className="adm-field-error" role="alert">
                {minErr || maxErr}
              </span>
            )}
            {!r.deliveryDaysSaved && !minErr && !maxErr && <span className="adm-hint">Example — not saved yet</span>}
          </div>
        )
      },
    },
  ]

  return (
    <div className="adm-stack">
      <PageHeader title="Settings" subtitle="Store configuration saved in the database." />

      <form onSubmit={(e) => void submit(e)} noValidate>
        <Card
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Truck size={18} aria-hidden="true" /> Shipping &amp; Delivery
            </span>
          }
          subtitle="Shipping charge (in that country's currency) and estimated delivery days per delivery country. Checkout applies the charge of the customer's delivery country; the product page, checkout and order confirmation show its delivery days."
          actions={canEdit && loaded && editing ? <Badge tone="neutral">Editing</Badge> : undefined}
          flush
        >
          {saveError && (
            <div className="adm-form-errors" role="alert" style={{ display: 'flex', gap: 10, margin: 16 }}>
              <CircleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          )}
          {loadError ? (
            <div className="adm-form-errors" role="alert" style={{ margin: 16 }}>
              Could not load the shipping settings: {loadError}{' '}
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => setReloadNonce((n) => n + 1)}>
                Retry
              </button>
            </div>
          ) : !loaded ? (
            <p className="adm-hint" style={{ padding: 16 }}>
              Loading shipping settings…
            </p>
          ) : (
            <>
              {!loaded.saved && (
                <p className="adm-hint" role="note" style={{ padding: '12px 16px 0' }}>
                  Not saved yet: these are the initial charges. Click “Edit”, then “Save Changes” to apply them at checkout.
                </p>
              )}
              {!canEdit && (
                <p className="adm-hint" role="note" style={{ padding: '12px 16px 0' }}>
                  Only administrators can change shipping charges.
                </p>
              )}
              <DataTable caption="Shipping charges by country" columns={columns} rows={loaded.rates} rowKey={(r) => r.countryCode} />
              <div className="adm-field" style={{ padding: '16px 16px 0', maxWidth: 360 }}>
                <label className="adm-label" htmlFor="free-shipping-min-quantity">
                  Free shipping from (items in the cart)
                </label>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    id="free-shipping-min-quantity"
                    className="adm-input adm-num"
                    name="freeShippingMinQuantity"
                    inputMode="numeric"
                    value={minQuantity}
                    disabled={!editing || saving}
                    aria-invalid={Boolean(errors.minQuantity) || undefined}
                    aria-describedby={errors.minQuantity ? 'free-shipping-min-quantity-error' : 'free-shipping-min-quantity-hint'}
                    onChange={(e) => {
                      setMinQuantity(e.target.value)
                      setErrors((er) => ({ ...er, minQuantity: '' }))
                      setSaveError(null)
                    }}
                  />
                  <span className="adm-muted">items</span>
                </span>
                {errors.minQuantity ? (
                  <span id="free-shipping-min-quantity-error" className="adm-field-error" role="alert">
                    {errors.minQuantity}
                  </span>
                ) : (
                  <span id="free-shipping-min-quantity-hint" className="adm-hint">
                    Orders with fewer items pay the country’s charge; from this many items (all products added up) shipping is free.
                  </span>
                )}
              </div>
              {/* Action bar below every country's charge and delivery days */}
              <div
                className="adm-settings-actions"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginTop: 16,
                  padding: '14px 16px',
                  borderTop: '1px solid var(--adm-border)',
                }}
              >
                <p className="adm-hint" style={{ margin: 0 }}>
                  {loaded.updatedAt ? `Last saved ${new Date(loaded.updatedAt).toLocaleString('en-GB')}.` : 'Not saved yet.'}
                </p>
                {/* Bottom-right: Edit (read-only), or Cancel + Save Changes (edit mode) */}
                {canEdit && !editing && (
                  <span style={{ display: 'inline-flex', gap: 8, marginInlineStart: 'auto' }}>
                    <button type="button" className="adm-btn" onClick={startEditing} aria-label="Edit Shipping & Delivery settings">
                      <Pencil size={15} aria-hidden="true" /> Edit
                    </button>
                  </span>
                )}
                {canEdit && editing && (
                  <span style={{ display: 'inline-flex', gap: 8, marginInlineStart: 'auto' }}>
                    <button type="button" className="adm-btn" onClick={cancelEditing} disabled={saving}>
                      Cancel
                    </button>
                    <button type="submit" className="adm-btn adm-btn--primary" disabled={saving} aria-busy={saving}>
                      {saving ? (
                        <>
                          <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" /> Saving…
                        </>
                      ) : (
                        'Save Changes'
                      )}
                    </button>
                  </span>
                )}
              </div>
            </>
          )}
        </Card>
      </form>

    </div>
  )
}
