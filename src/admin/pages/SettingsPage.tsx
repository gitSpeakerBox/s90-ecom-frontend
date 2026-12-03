import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CircleAlert, LoaderCircle, Truck } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { DataTable } from '../components/DataTable'
import { Badge } from '../components/StatusBadge'
import type { Column } from '../utils/table'
import { useAdminData } from '../context/AdminDataContext'
import { useAdminAuth } from '../context/AdminAuthContext'
import { WomensSizeChartCard } from './WomensSizeChartCard'
import { ApiError, errorMessage } from '../../shared/api/client'
import { loadShippingSettings } from '../../shared/services/shippingService'
import {
  loadAdminShippingSettings,
  saveShippingSettings,
  validateMinQuantity,
  validateShippingFee,
  type AdminShippingRow,
  type AdminShippingSettings,
} from '../services/settingsAdminService'

/**
 * Admin › Settings › Shipping & Delivery: one shipping charge per delivery
 * country, in that country's currency. Loaded from and saved to MongoDB
 * (GET / PUT /api/admin/settings/shipping); saving needs the admin role.
 */
export function SettingsPage() {
  const { notify } = useAdminData()
  const { hasPermission } = useAdminAuth()
  const canEdit = hasPermission('settings:write')
  const [loaded, setLoaded] = useState<AdminShippingSettings | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fees, setFees] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [minQuantity, setMinQuantity] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadAdminShippingSettings()
      .then((data) => {
        if (cancelled) return
        setLoaded(data)
        setFees(Object.fromEntries(data.rates.map((r) => [r.countryCode, String(r.fee)])))
        setMinQuantity(String(data.freeShippingMinQuantity))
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

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!loaded || saving) return
    setSaveError(null)
    const errs: Record<string, string> = {}
    for (const row of loaded.rates) {
      const problem = validateShippingFee(fees[row.countryCode] ?? '')
      if (problem) errs[row.countryCode] = problem
    }
    const qtyProblem = validateMinQuantity(minQuantity)
    if (qtyProblem) errs.minQuantity = qtyProblem
    setErrors(errs)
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
      const saved = await saveShippingSettings(loaded, fees, minQuantity)
      setLoaded(saved)
      setFees(Object.fromEntries(saved.rates.map((r) => [r.countryCode, String(r.fee)])))
      setMinQuantity(String(saved.freeShippingMinQuantity))
      // Keep the storefront copy in this browser current as well.
      void loadShippingSettings().catch(() => {})
      notify('Shipping charges saved. Checkout uses the new charges.', 'success')
    } catch (err) {
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const issue of err.issues) {
          const m = /^value\.rates\.(\d+)\./.exec(issue.path ?? '') ?? /^rates\.(\d+)\./.exec(issue.path ?? '')
          const row = m ? loaded.rates[Number(m[1])] : undefined
          if (row) fieldErrors[row.countryCode] = issue.message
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
              disabled={!canEdit || saving}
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
          subtitle="Shipping charge per delivery country, in that country's currency. Checkout applies the charge of the customer's delivery country."
          actions={
            canEdit ? (
              <button type="submit" className="adm-btn adm-btn--primary" disabled={!loaded || saving} aria-busy={saving}>
                {saving ? (
                  <>
                    <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" /> Saving…
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            ) : undefined
          }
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
                  Not saved yet: these are the initial charges. Click “Save Changes” to apply them at checkout.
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
                    disabled={!canEdit || saving}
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
              {loaded.updatedAt && (
                <p className="adm-hint" style={{ padding: '0 16px 16px' }}>
                  Last saved {new Date(loaded.updatedAt).toLocaleString('en-GB')}.
                </p>
              )}
            </>
          )}
        </Card>
      </form>

      <WomensSizeChartCard canEdit={canEdit} />
    </div>
  )
}
