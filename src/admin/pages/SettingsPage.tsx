import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Coins, Globe, LoaderCircle, Pencil, Plus, Trash, Truck } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { DataTable } from '../components/DataTable'
import { Dialog } from '../components/Dialog'
import { Toggle } from '../components/Toggle'
import { Badge } from '../components/StatusBadge'
import type { Column } from '../utils/table'
import { useAdminData } from '../context/AdminDataContext'
import { useAdminAuth } from '../context/AdminAuthContext'
import { ApiError, errorMessage } from '../../shared/api/client'
import { loadShippingSettings } from '../../shared/services/shippingService'
import { loadStorefrontCountries } from '../../shared/services/countryService'
import { flagStyle } from '../../shared/utils/flags'
import {
  COUNTRY_FIELD_OF_PATH,
  DELIVERY_DAYS_MAX,
  EMPTY_COUNTRY_FORM,
  deleteCountry,
  formFromRow,
  loadAdminShippingSettings,
  loadInternationalAccess,
  saveCountry,
  saveCurrencyEnabled,
  saveInternationalAccess,
  saveFreeShippingQuantity,
  validateCountryForm,
  validateMinQuantity,
  type AdminShippingRow,
  type AdminShippingSettings,
  type CountryFormErrors,
  type CountryFormValues,
  type StoreCurrency,
} from '../services/settingsAdminService'

/** Keeps the storefront copies in this browser current after a change. */
function refreshStorefront() {
  void loadShippingSettings().catch(() => {})
  void loadStorefrontCountries().catch(() => {})
}

/**
 * Admin › Settings › Shipping & Delivery: the delivery countries customers can
 * choose, each with its own currency (code, symbol, rate from QAR, decimals),
 * shipping charge, estimated delivery days and active status, plus the
 * free-shipping quantity. Loaded from and saved to MongoDB (settings ›
 * shipping); changes need the admin role. The storefront's country / currency
 * selector, prices, cart, checkout shipping and delivery estimates use them.
 */
export function SettingsPage() {
  const { notify } = useAdminData()
  const { hasPermission } = useAdminAuth()
  const canEdit = hasPermission('settings:write')
  const [loaded, setLoaded] = useState<AdminShippingSettings | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  // Free-shipping quantity: read-only until Edit.
  const [minQuantity, setMinQuantity] = useState('')
  const [qtyError, setQtyError] = useState<string | null>(null)
  const [editingQty, setEditingQty] = useState(false)
  const [savingQty, setSavingQty] = useState(false)

  // Add / Edit country dialog, delete confirmation.
  const [form, setForm] = useState<{ open: boolean; row: AdminShippingRow | null }>({ open: false, row: null })
  const [confirm, setConfirm] = useState<AdminShippingRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const showSaved = (data: AdminShippingSettings) => {
    setLoaded(data)
    setMinQuantity(String(data.freeShippingMinQuantity))
  }

  useEffect(() => {
    let cancelled = false
    loadAdminShippingSettings()
      .then((data) => {
        if (cancelled) return
        showSaved(data)
        setEditingQty(false)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadNonce])

  const saveQty = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!loaded || savingQty || !editingQty) return
    const problem = validateMinQuantity(minQuantity)
    setQtyError(problem ?? null)
    if (problem) {
      e.currentTarget.querySelector<HTMLInputElement>('input[name="freeShippingMinQuantity"]')?.focus()
      return
    }
    setSavingQty(true)
    try {
      const saved = await saveFreeShippingQuantity(loaded, minQuantity)
      showSaved(saved)
      setEditingQty(false)
      refreshStorefront()
      notify('Free-shipping quantity saved.', 'success')
    } catch (err) {
      setQtyError(errorMessage(err))
      notify(`Could not save the free-shipping quantity: ${errorMessage(err)}`, 'error')
    } finally {
      setSavingQty(false)
    }
  }

  const removeCountry = async (row: AdminShippingRow) => {
    setDeleting(true)
    try {
      const saved = await deleteCountry(row.countryCode)
      showSaved(saved)
      setConfirm(null)
      refreshStorefront()
      notify(`${row.name.en} was removed. Customers can no longer choose it.`, 'success')
    } catch (err) {
      notify(`Could not delete ${row.name.en}: ${errorMessage(err)}`, 'error')
    } finally {
      setDeleting(false)
    }
  }

  const columns: Column<AdminShippingRow>[] = [
    {
      key: 'country',
      card: 'title',
      header: 'Country',
      render: (r) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <span className={`fi fi-${r.flag}`} aria-hidden="true" style={{ fontSize: 18, flexShrink: 0, ...flagStyle(r.flag) }} />
          <span>
            <span className="adm-cell-primary">
              {r.name.en}{' '}
              {r.name.ar && (
                <span className="adm-muted">
                  ·{' '}
                  <span dir="rtl" lang="ar">
                    {r.name.ar}
                  </span>
                </span>
              )}
            </span>
            <span className="adm-muted" style={{ display: 'block', fontSize: 12 }}>
              {r.countryCode}
              {r.dialCode ? ` · ${r.dialCode}` : ''}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'currency',
      header: 'Currency',
      render: (r) => (
        <span>
          <Badge tone="neutral">{r.currency}</Badge>{' '}
          <span className="adm-muted">{r.currencySymbol !== r.currency ? r.currencySymbol : ''}</span>
          <span className="adm-muted" style={{ display: 'block', fontSize: 12 }}>
            1 QAR = {r.exchangeRate} {r.currency}
          </span>
        </span>
      ),
    },
    {
      key: 'fee',
      header: 'Shipping Charge',
      render: (r) => (
        <span className="adm-num">
          {r.fee.toFixed(Math.min(2, r.currencyDecimals))} {r.currency}
        </span>
      ),
    },
    {
      key: 'deliveryDays',
      header: 'Delivery Days',
      render: (r) =>
        r.deliveryDays ? (
          <span>
            {r.deliveryDays.min === r.deliveryDays.max ? r.deliveryDays.min : `${r.deliveryDays.min}–${r.deliveryDays.max}`} days
            {!r.deliveryDaysSaved && <span className="adm-hint" style={{ display: 'block' }}>Example — not saved yet</span>}
          </span>
        ) : (
          <span className="adm-muted">Not set</span>
        ),
    },
    {
      key: 'status',
      card: 'badge',
      header: 'Status',
      render: (r) => <Badge tone={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Hidden'}</Badge>,
    },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: 'Actions',
            hideHeader: true,
            align: 'right' as const,
            render: (r: AdminShippingRow) => (
              <span className="adm-row-actions">
                <button
                  type="button"
                  className="adm-icon-btn"
                  title="Edit"
                  aria-label={`Edit ${r.name.en}`}
                  onClick={() => setForm({ open: true, row: r })}
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  className="adm-icon-btn adm-btn--danger"
                  title="Delete"
                  aria-label={`Delete ${r.name.en}`}
                  onClick={() => setConfirm(r)}
                >
                  <Trash size={16} />
                </button>
              </span>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="adm-stack">
      <PageHeader title="Settings" subtitle="Store configuration saved in the database." />

      <InternationalAccessCard canEdit={canEdit} />

      <Card
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Truck size={18} aria-hidden="true" /> Shipping &amp; Delivery
          </span>
        }
        subtitle="The countries customers can choose in the store header, each with its own currency, shipping charge (in that currency) and estimated delivery days. Prices, the cart, checkout and order confirmation follow the customer's country."
        actions={
          canEdit && loaded ? (
            <button type="button" className="adm-btn adm-btn--primary" onClick={() => setForm({ open: true, row: null })}>
              <Plus size={16} aria-hidden="true" /> Add country
            </button>
          ) : undefined
        }
        flush
      >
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
                Not saved yet: these are the store’s initial countries and charges. They are saved with your first change
                (add, edit or delete a country, or save the free-shipping quantity) and apply at checkout from then on.
              </p>
            )}
            {!canEdit && (
              <p className="adm-hint" role="note" style={{ padding: '12px 16px 0' }}>
                Only administrators can change countries and shipping charges.
              </p>
            )}
            <DataTable caption="Delivery countries" columns={columns} rows={loaded.rates} rowKey={(r) => r.countryCode} />

            <form onSubmit={(e) => void saveQty(e)} noValidate>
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
                    disabled={!editingQty || savingQty}
                    aria-invalid={Boolean(qtyError) || undefined}
                    aria-describedby={qtyError ? 'free-shipping-min-quantity-error' : 'free-shipping-min-quantity-hint'}
                    onChange={(e) => {
                      setMinQuantity(e.target.value)
                      setQtyError(null)
                    }}
                  />
                  <span className="adm-muted">items</span>
                </span>
                {qtyError ? (
                  <span id="free-shipping-min-quantity-error" className="adm-field-error" role="alert">
                    {qtyError}
                  </span>
                ) : (
                  <span id="free-shipping-min-quantity-hint" className="adm-hint">
                    Orders with fewer items pay the country’s charge; from this many items (all products added up) shipping is free.
                  </span>
                )}
              </div>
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
                {canEdit && !editingQty && (
                  <span style={{ display: 'inline-flex', gap: 8, marginInlineStart: 'auto' }}>
                    <button
                      type="button"
                      className="adm-btn"
                      onClick={() => {
                        setQtyError(null)
                        setEditingQty(true)
                      }}
                      aria-label="Edit the free-shipping quantity"
                    >
                      <Pencil size={15} aria-hidden="true" /> Edit
                    </button>
                  </span>
                )}
                {canEdit && editingQty && (
                  <span style={{ display: 'inline-flex', gap: 8, marginInlineStart: 'auto' }}>
                    <button
                      type="button"
                      className="adm-btn"
                      disabled={savingQty}
                      onClick={() => {
                        setMinQuantity(String(loaded.freeShippingMinQuantity))
                        setQtyError(null)
                        setEditingQty(false)
                      }}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="adm-btn adm-btn--primary" disabled={savingQty} aria-busy={savingQty}>
                      {savingQty ? (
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
            </form>
          </>
        )}
      </Card>

      {loaded && !loadError && <CurrenciesCard settings={loaded} canEdit={canEdit} onSaved={showSaved} />}

      <Dialog
        open={form.open}
        onClose={() => setForm({ open: false, row: null })}
        title={form.row ? 'Edit country' : 'Add country'}
        subtitle={form.row ? `${form.row.name.en} (${form.row.countryCode})` : 'Country, currency, shipping charge and delivery days'}
      >
        {form.open && loaded && (
          <CountryForm
            key={form.row?.countryCode ?? 'new'}
            row={form.row}
            settings={loaded}
            onCancel={() => setForm({ open: false, row: null })}
            onSaved={(saved, name, created) => {
              showSaved(saved)
              setForm({ open: false, row: null })
              refreshStorefront()
              notify(created ? `${name} added. Customers can now choose it.` : `${name} updated.`, 'success')
            }}
          />
        )}
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => {
          if (!deleting) setConfirm(null)
        }}
        size="sm"
        title="Delete country?"
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setConfirm(null)} disabled={deleting}>
              Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--destructive"
              disabled={deleting}
              onClick={() => {
                if (confirm) void removeCountry(confirm)
              }}
            >
              <Trash size={15} aria-hidden="true" /> {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </>
        }
      >
        {confirm && (
          <p style={{ fontSize: 14, color: 'var(--adm-text-2)' }}>
            <strong style={{ color: 'var(--adm-text)' }}>{confirm.name.en}</strong> ({confirm.countryCode}, {confirm.currency}) will be
            removed from the store. Customers can no longer choose it or have orders shipped there; customers who had it selected
            switch to the default country. To hide it for a while instead, edit it and turn off “Active”.
          </p>
        )}
      </Dialog>
    </div>
  )
}

/**
 * Admin › Settings › Currencies: every currency the store can price in, and
 * which ones customers see in the header's currency menu. Stored with the
 * shipping settings; a country's currency is set in the country form above.
 */
function CurrenciesCard({
  settings,
  canEdit,
  onSaved,
}: {
  settings: AdminShippingSettings
  canEdit: boolean
  onSaved: (saved: AdminShippingSettings) => void
}) {
  const { notify } = useAdminData()
  const [saving, setSaving] = useState<string | null>(null)

  // The switch only moves once the server confirmed the change.
  const change = async (code: string, enabled: boolean) => {
    if (saving) return
    setSaving(code)
    try {
      onSaved(await saveCurrencyEnabled(code, enabled))
      refreshStorefront()
      notify(`${code} is now ${enabled ? 'on' : 'off'}.`, 'success')
    } catch (err) {
      notify(`Could not change ${code}: ${errorMessage(err)}`, 'error')
    } finally {
      setSaving(null)
    }
  }

  const columns: Column<StoreCurrency>[] = [
    {
      key: 'currency',
      card: 'title',
      header: 'Currency',
      render: (c) => (
        <span>
          <span className="adm-cell-primary">
            {c.code} <span className="adm-muted">· {c.name}</span>
          </span>
          {c.symbol !== c.code && <span className="adm-muted" style={{ display: 'block', fontSize: 12 }}>{c.symbol}</span>}
        </span>
      ),
    },
    {
      key: 'rate',
      header: 'Rate',
      render: (c) => (
        <span className="adm-num">
          1 QAR = {c.exchangeRate} {c.code}
        </span>
      ),
    },
    {
      key: 'countries',
      header: 'Default currency of',
      render: (c) => (c.countries.length ? c.countries.join(', ') : <span className="adm-muted">—</span>),
    },
    {
      key: 'status',
      card: 'badge',
      header: 'In currency menu',
      render: (c) => {
        // The store currency and a currency an active country uses cannot be switched off.
        const required = c.enabled && (c.code === 'QAR' || c.countries.length > 0)
        return (
          <Toggle
            checked={c.enabled}
            disabled={!canEdit || saving !== null || required}
            onChange={(v) => void change(c.code, v)}
            label={c.enabled ? (required ? 'On (in use)' : 'On') : 'Off'}
          />
        )
      },
    },
  ]

  return (
    <Card
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Coins size={18} aria-hidden="true" /> Currencies
        </span>
      }
      subtitle="Which currencies customers can choose in the store header. A currency used by an active country stays on. Customers in any country can pick any of them; their country only sets the starting currency (Qatar starts in QAR, India in USD)."
      flush
    >
      <DataTable caption="Store currencies" columns={columns} rows={settings.currencyList} rowKey={(c) => c.code} />
      <p className="adm-hint" style={{ padding: '12px 16px', margin: 0 }}>
        A currency’s rate comes from the country that uses it; with no country, the built-in rate shown here applies.
      </p>
    </Card>
  )
}

/**
 * Admin › Settings › International Access (MongoDB settings ›
 * international_access, off until saved). On: the phone-number country lists
 * in login, sign-up and the checkout contact step offer every country. Off:
 * only the countries in Shipping & Delivery. Delivery countries, shipping
 * charges and currencies always stay the Shipping & Delivery list.
 */
function InternationalAccessCard({ canEdit }: { canEdit: boolean }) {
  const { notify } = useAdminData()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadInternationalAccess()
      .then((s) => {
        if (cancelled) return
        setEnabled(s.enabled)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadNonce])

  // Saved in MongoDB first; the switch only moves once the backend confirmed it.
  const change = async (next: boolean) => {
    if (saving) return
    setSaving(true)
    try {
      const saved = await saveInternationalAccess(next)
      setEnabled(saved.enabled)
      refreshStorefront()
      notify(
        saved.enabled
          ? 'International Access is on — customers can choose any country in phone login and checkout.'
          : 'International Access is off — only the countries in Shipping & Delivery are offered.',
        'success'
      )
    } catch (err) {
      notify(`Could not save International Access: ${errorMessage(err)}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Globe size={18} aria-hidden="true" /> International Access
        </span>
      }
      subtitle="Which countries customers can pick in the phone number fields of login, sign-up and checkout."
    >
      {loadError ? (
        <div className="adm-form-errors" role="alert">
          Could not load International Access: {loadError}{' '}
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => setReloadNonce((n) => n + 1)}>
            Retry
          </button>
        </div>
      ) : enabled === null ? (
        <p className="adm-hint">Loading…</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Toggle
              checked={enabled}
              disabled={!canEdit || saving}
              onChange={(v) => void change(v)}
              label={enabled ? 'On — all countries' : 'Off — Shipping & Delivery countries only'}
            />
            {saving && <LoaderCircle size={16} className="adm-pf-spin" aria-label="Saving" />}
            {enabled ? <Badge tone="success">All countries</Badge> : <Badge tone="neutral">Added countries only</Badge>}
          </div>
          <p className="adm-hint" style={{ margin: 0 }}>
            {enabled
              ? 'Customers from any country can select their country code in phone login, sign-up and the checkout phone field. The countries added below are listed first.'
              : 'Only the countries added in Shipping & Delivery below appear in the phone login, sign-up and checkout country selectors.'}{' '}
            Delivery countries, shipping charges and currencies always come from Shipping &amp; Delivery.
            {!canEdit && ' Changing this needs the admin role.'}
          </p>
        </div>
      )}
    </Card>
  )
}

function CountryForm({
  row,
  settings,
  onCancel,
  onSaved,
}: {
  row: AdminShippingRow | null
  settings: AdminShippingSettings
  onCancel: () => void
  onSaved: (saved: AdminShippingSettings, name: string, created: boolean) => void
}) {
  const [values, setValues] = useState<CountryFormValues>(() => (row ? formFromRow(row) : EMPTY_COUNTRY_FORM))
  const [errors, setErrors] = useState<CountryFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof CountryFormValues>(key: K, value: CountryFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    setFormError(null)
  }

  /** Picking a currency another country (or the known list) uses fills its symbol, rate and decimals. */
  const pickCurrency = (raw: string) => {
    const code = raw.toUpperCase().slice(0, 3)
    const used = settings.rates.find((r) => r.currency === code && r.countryCode !== row?.countryCode)
    const known = settings.currencies.find((c) => c.code === code)
    setValues((v) => ({
      ...v,
      currency: code,
      ...(used
        ? { currencySymbol: used.currencySymbol, exchangeRate: String(used.exchangeRate), currencyDecimals: String(used.currencyDecimals) }
        : known
          ? { currencySymbol: known.symbol, exchangeRate: String(known.exchangeRate), currencyDecimals: String(known.decimals) }
          : {}),
    }))
    setErrors((e) => ({ ...e, currency: undefined, currencySymbol: undefined, exchangeRate: undefined, currencyDecimals: undefined }))
    setFormError(null)
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    const problems = validateCountryForm(values, settings.rates, row?.countryCode)
    setErrors(problems)
    const first = Object.keys(problems)[0]
    if (first) {
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
      return
    }
    setSaving(true)
    try {
      const saved = await saveCountry(values, row?.countryCode)
      onSaved(saved, values.nameEn.trim(), !row)
    } catch (err) {
      // Nothing was saved: keep the form open with the entered values.
      const fieldErrors: CountryFormErrors = {}
      if (err instanceof ApiError) {
        for (const issue of err.issues) {
          const field = issue.path ? COUNTRY_FIELD_OF_PATH[issue.path] : undefined
          if (field && !fieldErrors[field]) fieldErrors[field] = issue.message
        }
      }
      setErrors(fieldErrors)
      setFormError(`Could not save the country: ${errorMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key: keyof CountryFormValues) =>
    errors[key] ? (
      <span id={`country-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const invalid = (key: keyof CountryFormValues) => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `country-${key}-error` : undefined,
  })
  const required = <span className="adm-required" aria-hidden="true">*</span>
  const flag = /^[A-Za-z]{2}$/.test(values.countryCode.trim()) ? values.countryCode.trim().toLowerCase() : null

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      {formError && (
        <div className="adm-form-errors" role="alert" style={{ marginBottom: 16 }}>
          {formError}
        </div>
      )}
      <div className="adm-form-grid">
        <label className="adm-field">
          <span className="adm-label">Country code (ISO) {required}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              className="adm-input"
              name="countryCode"
              value={values.countryCode}
              data-autofocus={!row || undefined}
              maxLength={2}
              placeholder="e.g. KW"
              autoComplete="off"
              disabled={Boolean(row)}
              style={{ textTransform: 'uppercase' }}
              onChange={(e) => set('countryCode', e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              {...invalid('countryCode')}
            />
            {flag && <span className={`fi fi-${flag}`} aria-hidden="true" style={{ fontSize: 20, flexShrink: 0, ...flagStyle(flag) }} />}
          </span>
          {fieldError('countryCode') ?? (
            <span className="adm-hint">{row ? 'The code cannot change. Delete and add the country to use another.' : 'Two letters; also sets the flag.'}</span>
          )}
        </label>

        <label className="adm-field">
          <span className="adm-label">Phone dialling code</span>
          <input
            className="adm-input"
            name="dialCode"
            value={values.dialCode}
            placeholder="e.g. +965"
            autoComplete="off"
            onChange={(e) => set('dialCode', e.target.value.trim())}
            {...invalid('dialCode')}
          />
          {fieldError('dialCode') ?? <span className="adm-hint">Optional; offered in the checkout phone field.</span>}
        </label>

        <label className="adm-field">
          <span className="adm-label">Name {required}</span>
          <input
            className="adm-input"
            name="nameEn"
            value={values.nameEn}
            data-autofocus={row ? true : undefined}
            maxLength={60}
            placeholder="e.g. Kuwait"
            autoComplete="off"
            onChange={(e) => set('nameEn', e.target.value)}
            {...invalid('nameEn')}
          />
          {fieldError('nameEn')}
        </label>

        <label className="adm-field">
          <span className="adm-label">Name in Arabic</span>
          <input
            className="adm-input"
            name="nameAr"
            dir="rtl"
            lang="ar"
            value={values.nameAr}
            maxLength={60}
            placeholder="مثال: الكويت"
            autoComplete="off"
            onChange={(e) => set('nameAr', e.target.value)}
            {...invalid('nameAr')}
          />
          {fieldError('nameAr')}
        </label>

        <label className="adm-field">
          <span className="adm-label">Currency code {required}</span>
          <input
            className="adm-input"
            name="currency"
            list="adm-known-currencies"
            value={values.currency}
            maxLength={3}
            placeholder="e.g. KWD"
            autoComplete="off"
            style={{ textTransform: 'uppercase' }}
            onChange={(e) => pickCurrency(e.target.value.replace(/[^A-Za-z]/g, ''))}
            {...invalid('currency')}
          />
          <datalist id="adm-known-currencies">
            {settings.currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </datalist>
          {fieldError('currency') ?? <span className="adm-hint">Choose a listed currency or type any 3-letter ISO code.</span>}
        </label>

        <label className="adm-field">
          <span className="adm-label">Currency symbol {required}</span>
          <input
            className="adm-input"
            name="currencySymbol"
            value={values.currencySymbol}
            maxLength={8}
            placeholder="e.g. KD"
            autoComplete="off"
            onChange={(e) => set('currencySymbol', e.target.value)}
            {...invalid('currencySymbol')}
          />
          {fieldError('currencySymbol')}
        </label>

        <label className="adm-field">
          <span className="adm-label">Exchange rate (1 QAR =) {required}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              className="adm-input adm-num"
              name="exchangeRate"
              inputMode="decimal"
              value={values.exchangeRate}
              placeholder="e.g. 0.0844"
              autoComplete="off"
              disabled={values.currency === 'QAR'}
              onChange={(e) => set('exchangeRate', e.target.value.replace(',', '.'))}
              {...invalid('exchangeRate')}
            />
            <span className="adm-muted">{values.currency || '—'}</span>
          </span>
          {fieldError('exchangeRate') ?? <span className="adm-hint">Product prices (in QAR) are converted with this rate.</span>}
        </label>

        <label className="adm-field">
          <span className="adm-label">Decimals {required}</span>
          <input
            className="adm-input adm-num"
            name="currencyDecimals"
            inputMode="numeric"
            value={values.currencyDecimals}
            maxLength={1}
            autoComplete="off"
            onChange={(e) => set('currencyDecimals', e.target.value)}
            {...invalid('currencyDecimals')}
          />
          {fieldError('currencyDecimals') ?? <span className="adm-hint">Digits after the decimal point (0–3), e.g. 3 for KWD.</span>}
        </label>

        <label className="adm-field">
          <span className="adm-label">Shipping charge {required}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              className="adm-input adm-num"
              name="fee"
              inputMode="decimal"
              value={values.fee}
              placeholder="0.00"
              autoComplete="off"
              onChange={(e) => set('fee', e.target.value.replace(',', '.'))}
              {...invalid('fee')}
            />
            <span className="adm-muted">{values.currency || '—'}</span>
          </span>
          {fieldError('fee') ?? <span className="adm-hint">In the country’s currency. Use 0 for free shipping.</span>}
        </label>

        <div className="adm-field">
          <span className="adm-label" id="country-days-label">
            Delivery days {required}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} role="group" aria-labelledby="country-days-label">
            <input
              className="adm-input adm-num"
              style={{ width: 72 }}
              name="daysMin"
              inputMode="numeric"
              aria-label="Minimum delivery days"
              value={values.daysMin}
              onChange={(e) => set('daysMin', e.target.value)}
              {...invalid('daysMin')}
            />
            <span className="adm-muted" aria-hidden="true">
              –
            </span>
            <input
              className="adm-input adm-num"
              style={{ width: 72 }}
              name="daysMax"
              inputMode="numeric"
              aria-label="Maximum delivery days"
              value={values.daysMax}
              onChange={(e) => set('daysMax', e.target.value)}
              {...invalid('daysMax')}
            />
            <span className="adm-muted">days</span>
          </span>
          {fieldError('daysMin') ?? fieldError('daysMax') ?? <span className="adm-hint">1–{DELIVERY_DAYS_MAX} days; equal values for an exact number.</span>}
        </div>

        <div className="adm-field adm-field--full">
          <Toggle checked={values.isActive} onChange={(v) => set('isActive', v)} label="Active — customers can choose this country" />
          {fieldError('isActive')}
        </div>
      </div>

      <div className="adm-dialog__footer" style={{ margin: '20px -24px -20px' }}>
        <button type="button" className="adm-btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={saving} aria-busy={saving}>
          {saving ? (
            <>
              <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" /> Saving…
            </>
          ) : row ? (
            'Save Changes'
          ) : (
            'Add country'
          )}
        </button>
      </div>
    </form>
  )
}
