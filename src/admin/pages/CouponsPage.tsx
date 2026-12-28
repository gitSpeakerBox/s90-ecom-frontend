import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Pencil, Plus, RefreshCw, TicketPercent, Trash } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { DataTable } from '../components/DataTable'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { Badge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { ResultCount, SearchInput, SelectFilter } from '../components/Filters'
import { sortRows } from '../utils/table'
import type { Column, SortState } from '../utils/table'
import { usePagination } from '../hooks/usePagination'
import { useAdminData } from '../context/AdminDataContext'
import { ApiError, errorMessage } from '../../shared/api/client'
import { useCollectionsVersion } from '../../shared/services/collectionAvailability'
import {
  AUDIENCE_OPTIONS,
  COUPON_NAME_MAX,
  DISCOUNT_TYPE_LABEL,
  FLAT_MIN_ORDER,
  couponCategoryOptions,
  couponLabel,
  couponValues,
  createCoupon,
  deleteCoupon,
  discountText,
  emptyCouponInput,
  fetchAdminCoupons,
  isPromotion,
  minimumAmountText,
  productTypesLabel,
  isSingleAudience,
  typesOfAudience,
  setCouponActive,
  updateCoupon,
  validateCoupon,
} from '../services/couponAdminService'
import type { ApiAdminCoupon, CouponAudience, CouponDiscountType, CouponInput, CouponProductType } from '../services/couponAdminService'
import './CouponsPage.css'

/**
 * Admin › Coupons: coupon promotions announced in the storefront's green
 * coupon bar and offered at checkout. Saved in MongoDB; the list is reloaded
 * from the backend after every change.
 */
const REWARD_STATUS = { available: 'Available', reserved: 'On an unpaid order', redeemed: 'Redeemed', expired: 'Expired', unavailable: 'On hold' } as const

export function CouponsPage() {
  const { commit, notify } = useAdminData()
  useCollectionsVersion() // category names / options once categories are loaded
  const [coupons, setCoupons] = useState<ApiAdminCoupon[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ open: boolean; row: ApiAdminCoupon | null }>({ open: false, row: null })
  const [confirm, setConfirm] = useState<ApiAdminCoupon | null>(null)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<SortState | null>(null)

  const reload = useCallback(async () => {
    try {
      setCoupons(await fetchAdminCoupons())
      setLoadError(null)
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])
  // First load (later reloads follow each change).
  useEffect(() => {
    let current = true
    fetchAdminCoupons()
      .then((list) => current && setCoupons(list))
      .catch((err: unknown) => current && setLoadError(errorMessage(err)))
      .finally(() => current && setLoading(false))
    return () => {
      current = false
    }
  }, [])

  /** Saved in MongoDB first; the notice only appears once the backend confirmed the change. */
  const run = async (action: () => Promise<void>, success: string, failure: string) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      await reload()
      commit(() => {}, success)
    } catch (err) {
      notify(`${failure}: ${errorMessage(err)}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return coupons.filter((c) => {
      if (type !== 'all' && !c.productTypes?.includes(type as CouponProductType)) return false
      if (status === 'active' && !c.isActive) return false
      if (status === 'inactive' && c.isActive) return false
      if (!q) return true
      return [c.name?.en, c.name?.ar, c.code, c.category?.name.en, c.category?.name.ar, c.reward?.customer?.name, c.reward?.customer?.email].some((v) => v?.toLowerCase().includes(q))
    })
  }, [coupons, query, type, status])

  const columns: Column<ApiAdminCoupon>[] = [
    {
      key: 'name',
      card: 'title',
      header: 'Coupon',
      render: (c) => (
        <span className="adm-coupon-name">
          <strong>{couponLabel(c)}</strong>
          {c.name?.ar && (
            <span dir="rtl" lang="ar">
              {c.name.ar}
            </span>
          )}
          {c.reward && (
            <>
              <span>
                Loyalty reward · {c.reward.customer?.name ?? 'Deleted customer'}
                {c.reward.customer?.email && ` (${c.reward.customer.email})`}
              </span>
              <span className="adm-coupon-muted">
                Order #{c.reward.milestone} · issued {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-GB') : '—'} · {REWARD_STATUS[c.reward.status]}
              </span>
            </>
          )}
          {!c.reward && !isPromotion(c) && c.code && <span className="adm-mono">Code only · not shown on the storefront</span>}
          {isPromotion(c) && c.code && <span className="adm-mono">Code: {c.code}</span>}
        </span>
      ),
      sortValue: (c) => couponLabel(c).toLowerCase(),
    },
    {
      key: 'type',
      header: 'Product Type',
      render: (c) =>
        c.productTypes?.length ? (
          <span className="adm-coupon-types">
            {c.productTypes.map((t) => (
              <Badge key={t} tone="neutral">
                {productTypesLabel([t])}
              </Badge>
            ))}
          </span>
        ) : (
          '—'
        ),
      sortValue: (c) => productTypesLabel(c.productTypes),
    },
    {
      key: 'category',
      header: 'Category',
      render: (c) =>
        c.category ? (
          <span>
            {c.category.name.en}
            {!c.category.isActive && <span className="adm-coupon-muted"> (inactive)</span>}
          </span>
        ) : c.productTypes?.length ? (
          <span className="adm-coupon-muted">All {productTypesLabel(c.productTypes).toLowerCase()}</span>
        ) : (
          '—'
        ),
      sortValue: (c) => c.category?.name.en ?? '',
    },
    {
      key: 'discount',
      header: 'Discount',
      render: (c) => (
        <span className="adm-coupon-discount">
          <strong className="adm-num">
            {discountText(c)} <span>{c.discountType === 'percentage' ? 'Percentage' : 'Flat'}</span>
          </strong>
        </span>
      ),
      sortValue: (c) => `${c.discountType}:${String(c.value).padStart(10, '0')}`,
    },
    {
      key: 'minimum',
      header: 'Minimum Order Amount',
      render: (c) => {
        const minimum = minimumAmountText(c)
        return minimum ? <span className="adm-num">{minimum}</span> : <span className="adm-coupon-muted">No minimum</span>
      },
      sortValue: (c) => c.minSubtotal ?? 0,
    },
    {
      key: 'active',
      card: 'badge',
      header: 'Status',
      render: (c) => (
        <div className="adm-coupon-status">
          <Toggle
            checked={c.isActive}
            disabled={busy}
            onChange={(v) =>
              void run(
                () => setCouponActive(c.id, v),
                c.reward
                  ? `Loyalty reward “${couponLabel(c)}” ${v ? 'activated' : 'deactivated'}.`
                  : v ? `“${couponLabel(c)}” activated — shown on the storefront.` : `“${couponLabel(c)}” deactivated — hidden from the storefront.`,
                `Could not update “${couponLabel(c)}”`
              )
            }
            label={c.isActive ? `Deactivate ${couponLabel(c)}` : `Activate ${couponLabel(c)}`}
            hideLabel
            title={c.isActive ? 'Active — click to deactivate' : 'Inactive — click to activate'}
          />
          {c.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
        </div>
      ),
      sortValue: (c) => (c.isActive ? 0 : 1),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => c.reward ? <span className="adm-coupon-muted">Loyalty reward</span> : (
        <span className="adm-row-actions">
          <button type="button" className="adm-icon-btn" title="Edit Coupon" aria-label={`Edit ${couponLabel(c)}`} onClick={() => setForm({ open: true, row: c })}>
            <Pencil size={16} />
          </button>
          <button type="button" className="adm-icon-btn adm-btn--danger" title="Delete Coupon" aria-label={`Delete ${couponLabel(c)}`} onClick={() => setConfirm(c)}>
            <Trash size={16} />
          </button>
        </span>
      ),
    },
  ]

  // Newest first (the API's order) unless a column sort is chosen.
  const sorted = sort ? sortRows(filtered, columns, sort) : filtered
  const pagination = usePagination(sorted, `${query}|${type}|${status}`)

  return (
    <div className="adm-stack">
      <PageHeader
        title="Coupons"
        subtitle="Active coupons scroll in the green bar above the storefront navigation and are offered at checkout."
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setForm({ open: true, row: null })}>
            <Plus size={16} aria-hidden="true" /> Add Coupon
          </button>
        }
      />

      <Card flush>
        <div className="adm-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search coupon or category…" label="Search coupons" />
          <SelectFilter
            label="Product type"
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'All product types' },
              { value: 'jersey', label: 'Jerseys' },
              { value: 'shoe', label: 'Shoes' },
              { value: 'clothes', label: 'Clothes' },
            ]}
          />
          <SelectFilter
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Any status' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
          <span className="adm-toolbar__spacer" />
          <ResultCount shown={filtered.length} total={coupons.length} noun="coupons" />
        </div>
        {loadError ? (
          <EmptyState
            icon={RefreshCw}
            title="Coupons could not be loaded"
            text={loadError}
            action={
              <button type="button" className="adm-btn" style={{ marginTop: 10 }} onClick={() => void reload()}>
                Try again
              </button>
            }
          />
        ) : (
          <DataTable
            caption="Coupons"
            className="adm-coupons-table"
            cardBelow={820}
            columns={columns}
            rows={pagination.pageItems}
            rowKey={(c) => c.id}
            sortState={sort}
            onSortChange={setSort}
            empty={
              loading ? (
                <EmptyState icon={TicketPercent} title="Loading coupons…" text="" />
              ) : coupons.length ? (
                <EmptyState icon={TicketPercent} title="No coupons match" text="Try another search or filter." />
              ) : (
                <EmptyState icon={TicketPercent} title="No coupons yet" text="Add a coupon to announce it on the storefront and offer it at checkout." />
              )
            }
          />
        )}
        <Pagination state={pagination} noun="coupons" showPageCount />
      </Card>

      <Dialog
        open={form.open}
        onClose={() => setForm({ open: false, row: null })}
        title={form.row ? 'Edit Coupon' : 'Add Coupon'}
        subtitle={form.row ? couponLabel(form.row) : 'Shown on the storefront while active'}
      >
        {form.open && (
          <CouponForm
            key={form.row?.id ?? 'new'}
            row={form.row}
            onSaved={async (message) => {
              setForm({ open: false, row: null })
              await reload()
              commit(() => {}, message)
            }}
            onCancel={() => setForm({ open: false, row: null })}
          />
        )}
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        title="Delete coupon?"
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setConfirm(null)}>
              No
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--destructive"
              onClick={() => {
                if (!confirm) return
                const row = confirm
                setConfirm(null)
                void run(() => deleteCoupon(row.id), `Coupon “${couponLabel(row)}” deleted.`, `Could not delete “${couponLabel(row)}”`)
              }}
            >
              Yes
            </button>
          </>
        }
      >
        {confirm && (
          <p style={{ fontSize: 14, color: 'var(--adm-text-2)' }}>
            Delete the coupon <strong style={{ color: 'var(--adm-text)' }}>“{couponLabel(confirm)}”</strong>? It will be removed from the storefront.
          </p>
        )}
      </Dialog>
    </div>
  )
}

const FIELD_ORDER: (keyof CouponInput)[] = ['nameEn', 'nameAr', 'code', 'audience', 'categoryId', 'percentValue', 'percentMin', 'flatValue', 'flatMin']

function Choice({ selected, title, hint, onClick, name }: { selected: boolean; title: string; hint?: string; onClick: () => void; name: string }) {
  return (
    <button type="button" name={name} className={`adm-coupon-choice${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={onClick}>
      <span className="adm-coupon-choice__check" aria-hidden="true">
        {selected && <Check size={11} strokeWidth={3.5} />}
      </span>
      <span className="adm-coupon-choice__text">
        <span className="adm-coupon-choice__title">{title}</span>
        {hint && <span className="adm-coupon-choice__hint">{hint}</span>}
      </span>
    </button>
  )
}

/** Add / Edit Coupon form. */
function CouponForm({ row, onSaved, onCancel }: { row: ApiAdminCoupon | null; onSaved: (message: string) => Promise<void>; onCancel: () => void }) {
  const [values, setValues] = useState<CouponInput>(() => (row ? couponValues(row) : emptyCouponInput()))
  const [errors, setErrors] = useState<Partial<Record<keyof CouponInput, string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const categories = couponCategoryOptions(values.audience)
  const set = <K extends keyof CouponInput>(key: K, value: CouponInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  /** A new product type clears a category of another type (Both has no category). */
  const chooseAudience = (audience: CouponAudience) => {
    setValues((v) => ({ ...v, audience, categoryId: couponCategoryOptions(audience).some((o) => o.value === v.categoryId) ? v.categoryId : '' }))
    setErrors((e) => ({ ...e, audience: undefined, categoryId: undefined }))
  }
  /** Switching the type keeps the amounts typed for each type. */
  const chooseDiscount = (discountType: CouponDiscountType) => {
    setValues((v) => ({ ...v, discountType }))
    setErrors((e) => ({ ...e, percentValue: undefined, percentMin: undefined, flatValue: undefined, flatMin: undefined }))
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    setSaveError(null)
    const errs = validateCoupon(values)
    setErrors(errs)
    const firstInvalid = FIELD_ORDER.find((k) => errs[k])
    if (firstInvalid) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    setSaving(true)
    const percentage = values.discountType === 'percentage'
    try {
      // Saved in MongoDB before anything is shown as done.
      const saved = row ? await updateCoupon(row.id, values) : await createCoupon(values)
      await onSaved(row ? `Coupon “${couponLabel(saved)}” updated.` : `Coupon “${couponLabel(saved)}” added.`)
    } catch (err) {
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const fieldErrors: Partial<Record<keyof CouponInput, string>> = {}
        for (const issue of err.issues) {
          if (issue.path === 'code') fieldErrors.code = issue.message
          else if (issue.path === 'name.en') fieldErrors.nameEn = issue.message
          else if (issue.path === 'name.ar') fieldErrors.nameAr = issue.message
          else if (issue.path === 'productTypes') fieldErrors.audience = issue.message
          else if (issue.path === 'categoryId') fieldErrors.categoryId = issue.message
          else if (issue.path === 'value' || issue.path === 'discountType') fieldErrors[percentage ? 'percentValue' : 'flatValue'] = issue.message
          else if (issue.path === 'minSubtotal') fieldErrors[percentage ? 'percentMin' : 'flatMin'] = issue.message
        }
        // Another coupon already has this code (unique index).
        if (err.code === 'DUPLICATE_KEY') fieldErrors.code = 'Another coupon already uses this code.'
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
      }
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key: keyof CouponInput) =>
    errors[key] ? (
      <span id={`coupon-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const invalid = (key: keyof CouponInput) => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `coupon-${key}-error` : undefined,
  })
  const required = (
    <span className="adm-required" aria-hidden="true">
      *
    </span>
  )
  const single = isSingleAudience(values.audience)
  const typeLabel = single ? productTypesLabel([values.audience as CouponProductType]).toLowerCase() : ''
  const multiLabel = values.audience === 'both' || values.audience === 'all' ? productTypesLabel(typesOfAudience(values.audience)).toLowerCase() : ''
  const amount = (key: 'percentValue' | 'percentMin' | 'flatValue' | 'flatMin', label: string, unit: '%' | 'QAR', placeholder: string, hint: string, isRequired: boolean) => (
    <label className="adm-field">
      <span className="adm-label">
        {label} {isRequired && required}
      </span>
      <span className="adm-coupon-value">
        {unit === 'QAR' && <span className="adm-coupon-value__unit">QAR</span>}
        <input
          className="adm-input adm-num"
          name={key}
          inputMode="decimal"
          value={values[key]}
          placeholder={placeholder}
          onChange={(e) => set(key, e.target.value.replace(',', '.'))}
          {...invalid(key)}
        />
        {unit === '%' && <span className="adm-coupon-value__unit">%</span>}
      </span>
      {fieldError(key) ?? <span className="adm-hint">{hint}</span>}
    </label>
  )
  const example = (() => {
    const percentage = values.discountType === 'percentage'
    const value = (percentage ? values.percentValue : values.flatValue).trim()
    const min = (percentage ? values.percentMin : values.flatMin).trim()
    if (!/^\d+(\.\d{1,2})?$/.test(value) || !(Number(value) > 0) || (percentage && Number(value) > 100)) return null
    const off = percentage ? `${value}% off` : `QAR ${Number(value).toFixed(2)} off`
    return Number(min) > 0 ? `${off} eligible orders of QAR ${Number(min).toFixed(2)} or more.` : `${off} any order.`
  })()

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="adm-coupon-form">
      {saveError && (
        <div className="adm-form-errors" role="alert" style={{ marginBottom: 16 }}>
          {saveError}
        </div>
      )}
      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="adm-form-grid">
          <span className="adm-coupon-section adm-field--full">Coupon Name</span>
          <label className="adm-field">
            <span className="adm-label">English Name {required}</span>
            <input
              className="adm-input"
              name="nameEn"
              value={values.nameEn}
              maxLength={COUPON_NAME_MAX}
              placeholder="e.g. Summer Sale"
              data-autofocus
              onChange={(e) => set('nameEn', e.target.value)}
              {...invalid('nameEn')}
            />
            {fieldError('nameEn')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Arabic Name {required}</span>
            <input
              className="adm-input"
              name="nameAr"
              dir="rtl"
              lang="ar"
              value={values.nameAr}
              maxLength={COUPON_NAME_MAX}
              placeholder="مثال: تخفيضات الصيف"
              onChange={(e) => set('nameAr', e.target.value)}
              {...invalid('nameAr')}
            />
            {fieldError('nameAr')}
          </label>

          <label className="adm-field adm-field--full">
            <span className="adm-label">Coupon Code (optional)</span>
            <input
              className="adm-input"
              name="code"
              value={values.code}
              maxLength={40}
              placeholder="e.g. SUMMER15"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              style={{ textTransform: 'uppercase' }}
              onChange={(e) => set('code', e.target.value.replace(/\s+/g, ''))}
              {...invalid('code')}
            />
            {fieldError('code') ?? <span className="adm-hint">Customers can type this code at checkout. Leave empty to offer the coupon only in the checkout list.</span>}
          </label>

          <div className="adm-field adm-field--full">
            <span className="adm-label" id="coupon-type-label">
              Product Type {required}
            </span>
            <div className="adm-coupon-choices" role="group" aria-labelledby="coupon-type-label">
              {AUDIENCE_OPTIONS.map((o) => (
                <Choice key={o.value} name="audience" selected={values.audience === o.value} title={o.label} onClick={() => chooseAudience(o.value)} />
              ))}
            </div>
            {fieldError('audience') ?? (
              <span className="adm-hint">Jerseys &amp; Shoes applies the coupon to all jerseys and shoes; All product types also includes clothes.</span>
            )}
          </div>

          <label className="adm-field adm-field--full">
            <span className="adm-label">Category (optional)</span>
            <select
              className="adm-select"
              name="categoryId"
              value={values.categoryId}
              disabled={!single}
              onChange={(e) => set('categoryId', e.target.value)}
              {...invalid('categoryId')}
            >
              <option value="">
                {single ? `All ${typeLabel} (no category)` : multiLabel ? `All ${multiLabel} (no category)` : 'Choose a product type first'}
              </option>
              {categories.map((o) => (
                <option key={o.value} value={o.value}>
                  {`${o.label}${o.active ? '' : ' — inactive'}`}
                </option>
              ))}
            </select>
            {fieldError('categoryId') ?? (
              <span className="adm-hint">
                {single
                  ? `Without a category the coupon applies to all ${typeLabel}.`
                  : multiLabel
                    ? `A coupon for several product types applies to all ${multiLabel} (no category).`
                    : 'Categories are loaded from Admin › Categories for the selected product type.'}
              </span>
            )}
          </label>

          <span className="adm-coupon-section adm-field--full">Coupon Value</span>
          <div className="adm-field adm-field--full">
            <span className="adm-label" id="coupon-discount-label">
              Coupon Type {required}
            </span>
            <div className="adm-coupon-choices" role="group" aria-labelledby="coupon-discount-label">
              <Choice name="discountType" selected={values.discountType === 'percentage'} title={DISCOUNT_TYPE_LABEL.percentage} hint="e.g. 20%" onClick={() => chooseDiscount('percentage')} />
              <Choice name="discountType" selected={values.discountType === 'fixed'} title={DISCOUNT_TYPE_LABEL.fixed} hint="Fixed amount in QAR" onClick={() => chooseDiscount('fixed')} />
            </div>
          </div>
          {values.discountType === 'percentage' ? (
            <>
              {amount('percentValue', 'Discount Percentage', '%', '12', 'Greater than 0 and up to 100.', true)}
              {amount('percentMin', 'Minimum Eligible Order Amount', 'QAR', 'Optional', 'Leave empty for any order amount.', false)}
            </>
          ) : (
            <>
              {amount('flatValue', 'Flat Discount Amount', 'QAR', '50.00', 'Cannot be more than the minimum order amount.', true)}
              {amount('flatMin', 'Minimum Eligible Order Amount', 'QAR', String(FLAT_MIN_ORDER), `At least QAR ${FLAT_MIN_ORDER}. The discount applies from this order amount.`, true)}
            </>
          )}
          {example && (
            <p className="adm-coupon-example adm-field--full" aria-live="polite">
              Example: {example} Customers see amounts in their own currency.
            </p>
          )}

          <div className="adm-field adm-field--full">
            <Toggle checked={values.isActive} onChange={(v) => set('isActive', v)} label="Active — show on the storefront" />
          </div>
        </div>
      </fieldset>
      <div className="adm-dialog__footer" style={{ margin: '20px -24px -20px' }}>
        <button type="button" className="adm-btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : row ? 'Save Coupon' : 'Add Coupon'}
        </button>
      </div>
    </form>
  )
}
