import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, CircleAlert, Link2, LoaderCircle, Minus, PackageSearch, Pencil, Plus, Search, Trash } from 'lucide-react'
import type { Order } from '../../shared/types/order'
import { Dialog } from '../components/Dialog'
import { useAdminData } from '../context/AdminDataContext'
import {
  MAX_QUANTITY,
  ManualOrderError,
  PAYMENT_METHODS,
  PAYMENT_METHOD_HINTS,
  countryOptions,
  findOrderableProduct,
  hasErrors,
  jerseyBadgeOptions,
  manualOrderTotals,
  manualShippingAvailable,
  newLine,
  putLine,
  placeManualOrder,
  priceLine,
  regionsFor,
  phoneCountryCodeOf,
  phoneHint,
  validateManualPhone,
  searchProducts,
  searchTerm,
  orderContact,
  accountCanBeLinked,
  RESULT_LIMIT,
  MIN_SEARCH_LENGTH,
  MAX_SEARCH_LENGTH,
  PRODUCT_TYPE_FILTERS,
  PRODUCT_TYPE_FILTER_LABEL,
  validateManualOrder,
  automaticCurrency,
  manualCurrencyOptions,
} from '../services/manualOrderService'
import type {
  CustomerAccount,
  ManualOrderCustomer,
  ManualOrderErrors,
  ManualOrderLine,
  ManualPaymentMethod,
  PricedLine,
} from '../services/manualOrderService'
import { authenticOptionFor, selectableSizes, shortsOptionFor, stadiumOffered, trackOptionFor } from '../../shared/services/productOptions'
import { money } from '../utils/format'
import { ProductImage } from '../../shared/components/ProductImage/ProductImage'
import type { Product, ProductType } from '../../shared/types/product'
import { ManualOrderAccount } from './ManualOrderAccount'
import './ManualOrderModal.css'

/** Product type shown on a product / order line (explicit per type). */
const LINE_TYPE_LABEL: Record<ProductType, string> = { jersey: 'Jersey', shoe: 'Shoes', clothes: 'Clothes' }

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (order: Order) => void
}

/** "+ Manual Order" modal (Admin › Orders). Mounted fresh each time it opens. */
export function ManualOrderModal({ open, onClose, onCreated }: Props) {
  if (!open) return null
  return <ManualOrderDialog onClose={onClose} onCreated={onCreated} />
}

/** Pause after the last keystroke before the server is asked. */
const SEARCH_DELAY_MS = 300

const EMPTY_CUSTOMER: ManualOrderCustomer = { name: '', email: '', country: '', region: '', phoneCountry: '', phone: '', city: '', address: '', postalCode: '' }

function ManualOrderDialog({ onClose, onCreated }: Omit<Props, 'open'>) {
  const { commitOrders } = useAdminData()
  const formId = useId()
  const [customer, setCustomer] = useState<ManualOrderCustomer>(EMPTY_CUSTOMER)
  const [lines, setLines] = useState<ManualOrderLine[]>([])
  const [payment, setPayment] = useState<ManualPaymentMethod | ''>('')
  const [couponCode, setCouponCode] = useState('')
  // '' = automatic. A chosen currency stays when the phone number changes.
  const [currency, setCurrency] = useState('')
  const [query, setQuery] = useState('')
  // The product type is chosen first; the search only covers that type.
  const [typeFilter, setTypeFilter] = useState<ProductType | null>(null)
  // The product being configured; `replaceKey` when an order line is being changed.
  const [draft, setDraft] = useState<{ line: ManualOrderLine; replaceKey: string | null; error?: string } | null>(null)
  // The last answer of the server, with the type and keyword it belongs to.
  const [search, setSearch] = useState<{ key: string; items: Product[]; more: boolean; failed: boolean } | null>(null)
  const [retry, setRetry] = useState(0)
  const [errors, setErrors] = useState<ManualOrderErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // The account the Admin linked; it counts only while the typed email / phone still match it.
  const [account, setAccount] = useState<CustomerAccount | null>(null)
  // Synchronous guard: extra clicks before React re-renders never start a second save.
  const inFlight = useRef(false)

  const priced = lines.map(priceLine).filter((p): p is PricedLine => p !== null)
  // Before saving, totals carry no coupon discount: the server checks the code and calculates it.
  const totals = manualOrderTotals(lines, null, customer.country)
  const hasCouponCode = couponCode.trim().length > 0
  const contact = orderContact(customer)
  const linked = account && accountCanBeLinked(account, contact) ? account : null
  const term = searchTerm(query)
  const searching = typeFilter !== null && term.length >= MIN_SEARCH_LENGTH
  const searchKey = searching ? `${typeFilter}|${term}|${retry}` : ''
  // Only the answer to exactly what is typed now is shown; anything older is not.
  const found = searching && search?.key === searchKey ? search : null
  const results = found?.items ?? []
  const showResults = typeFilter !== null && !draft

  useEffect(() => {
    if (!searchKey || !typeFilter) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      searchProducts(term, typeFilter, controller.signal).then(
        ({ items, more }) => {
          if (!controller.signal.aborted) setSearch({ key: searchKey, items, more, failed: false })
        },
        () => {
          if (!controller.signal.aborted) setSearch({ key: searchKey, items: [], more: false, failed: true })
        },
      )
    }, SEARCH_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [searchKey, term, typeFilter])
  const draftPriced = draft ? priceLine(draft.line) : null
  const units = priced.reduce((sum, p) => sum + p.line.quantity, 0)
  // Why the order cannot be placed yet (the button stays disabled until there is no reason).
  const problems = validateManualOrder({ customer, lines, payment, couponCode, currency })
  const blocker = draft
    ? 'Add or cancel the product being configured.'
    : ((['name', 'email', 'country', 'region', 'phone', 'city', 'address', 'postalCode', 'products'] as const).map((k) => problems[k]).find(Boolean) ??
      Object.values(problems.lines ?? {})[0] ??
      problems.payment ??
      problems.couponCode)
  const typeName = typeFilter ? PRODUCT_TYPE_FILTER_LABEL[typeFilter] : ''

  const setField = <K extends keyof ManualOrderCustomer>(key: K, value: string) => {
    setCustomer((c) => ({ ...c, [key]: value, ...(key === 'country' ? { region: '' } : {}) }))
    setErrors((e) => ({ ...e, [key]: undefined, ...(key === 'country' ? { region: undefined } : {}) }))
  }
  /* Phone: the calling code follows Country, and an entered number is
     re-checked against the new country's rules straight away. */
  const setPhone = (patch: Partial<Pick<ManualOrderCustomer, 'country' | 'phoneCountry' | 'phone'>>, check: boolean) => {
    const next = { ...customer, ...patch }
    if ('country' in patch) {
      next.region = ''
      next.phoneCountry = phoneCountryCodeOf(next.country) || next.phoneCountry
    }
    setCustomer(next)
    setErrors((e) => ({
      ...e,
      ...('country' in patch ? { country: undefined, region: undefined } : {}),
      phone: check && next.phone.trim() ? validateManualPhone(next.phoneCountry, next.phone) : undefined,
    }))
  }
  const clearLineError = (key: string) => setErrors((e) => ({ ...e, lines: e.lines ? { ...e.lines, [key]: '' } : undefined }))
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const configure = (slug: string) => {
    const product = findOrderableProduct(slug)
    if (!product) return
    const sizes = selectableSizes(product)
    setDraft({ line: { ...newLine(product), size: sizes.length === 1 ? sizes[0]! : '' }, replaceKey: null })
  }
  const edit = (line: ManualOrderLine) => setDraft({ line: { ...line }, replaceKey: line.key })
  const changeDraft = (patch: Partial<ManualOrderLine>) => setDraft((d) => (d ? { ...d, line: { ...d.line, ...patch }, error: undefined } : d))
  const commitDraft = () => {
    if (!draft || !draftPriced) return
    if (!draft.line.size || !selectableSizes(draftPriced.product).includes(draft.line.size)) {
      setDraft({ ...draft, error: 'Choose a size.' })
      return
    }
    const result = putLine(lines, draft.line, draft.replaceKey)
    if (result.error) {
      setDraft({ ...draft, error: result.error })
      return
    }
    setLines(result.lines)
    setErrors((e) => ({ ...e, products: undefined, lines: undefined }))
    setDraft(null)
    setQuery('')
  }
  /** Plus / minus on a summary row (worked out from the latest state, so quick clicks all count). */
  const stepQuantity = (key: string, delta: number) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, Math.min(MAX_QUANTITY, l.quantity + delta)) } : l)))
    clearLineError(key)
  }
  const removeLine = (key: string) => {
    setLines((ls) => ls.filter((l) => l.key !== key))
    setDraft((d) => (d?.replaceKey === key ? null : d))
    clearLineError(key)
  }

  const close = () => {
    if (!submitting) onClose()
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (inFlight.current) return // no duplicate submissions
    setSaveError(null)
    const input = { customer, lines, payment, couponCode, currency, ...(linked ? { customerId: linked.id } : {}) }
    const errs = validateManualOrder(input)
    setErrors(errs)
    if (hasErrors(errs)) {
      const form = e.currentTarget
      const first = (['name', 'email', 'country', 'region', 'phone', 'city', 'address', 'postalCode'] as const).find((k) => errs[k])
      const badLine = Object.keys(errs.lines ?? {})[0]
      const target = first
        ? form.querySelector<HTMLElement>(`[name="${first === 'phone' && !customer.phoneCountry ? 'phoneCountry' : first}"]`)
        : errs.products
          ? form.querySelector<HTMLElement>('[name="productSearch"]')
          : badLine
            ? form.querySelector<HTMLElement>(`[data-line="${badLine}"] select, [data-line="${badLine}"] button`)
            : form.querySelector<HTMLElement>(errs.payment ? '[name="payment"]' : '[name="couponCode"]')
      target?.focus()
      return
    }
    inFlight.current = true
    setSubmitting(true)
    try {
      const order = await placeManualOrder(input)
      // Success is shown only now that the order is saved.
      commitOrders('Manual order created successfully!')
      onCreated(order)
    } catch (err) {
      // A refusal about one product or the coupon is also shown next to it.
      if (err instanceof ManualOrderError && (err.lineKey || err.field)) {
        const { lineKey, field } = err
        setErrors((x) => ({ ...x, ...(field ? { [field]: err.message } : {}), ...(lineKey ? { lines: { ...x.lines, [lineKey]: err.message } } : {}) }))
      }
      setSaveError(err instanceof Error ? err.message : 'The order could not be created. Please try again.')
      setSubmitting(false)
      inFlight.current = false
    }
  }

  const err = (key: keyof ManualOrderCustomer | 'payment' | 'couponCode' | 'products') =>
    errors[key] ? (
      <span id={`mo-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const aria = (key: keyof ManualOrderCustomer | 'payment' | 'couponCode') => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `mo-${key}-error` : undefined,
  })
  const req = <span className="adm-required" aria-hidden="true">*</span>
  const regions = regionsFor(customer.country)

  return (
    <Dialog
      open
      onClose={close}
      title="Manual Order"
      subtitle="Create an order on behalf of a customer"
      footer={
        <div className="adm-mo-footer">
          {saveError && (
            <p className="adm-mo-save-error" role="alert">
              <CircleAlert size={16} aria-hidden="true" /> {saveError}
            </p>
          )}
          {blocker && !submitting && (
            <p className="adm-mo-footer__hint" id={`${formId}-blocker`}>
              {blocker}
            </p>
          )}
          <span className="adm-mo-footer__total">
            <span className="adm-num">{units}</span> {units === 1 ? 'item' : 'items'} · {hasCouponCode ? 'Total before discount' : 'Total'}{' '}
            <strong className="adm-num">{money(totals.finalTotal)}</strong>
          </span>
          <button type="button" className="adm-btn" onClick={close} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form={formId} className="adm-btn adm-btn--primary adm-mo-place" disabled={submitting || Boolean(blocker)} aria-busy={submitting} aria-describedby={blocker ? `${formId}-blocker` : undefined}>
            {submitting ? (
              <>
                <LoaderCircle size={16} className="adm-mo-spin" aria-hidden="true" /> Placing order…
              </>
            ) : (
              'Place Order'
            )}
          </button>
        </div>
      }
    >
      <form id={formId} className="adm-mo" onSubmit={submit} noValidate>
        <fieldset className="adm-mo-section" disabled={submitting}>
          <legend className="adm-dialog-section__title">Customer information</legend>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span className="adm-label">Customer Name {req}</span>
              <input className="adm-input" name="name" value={customer.name} data-autofocus autoComplete="off" onChange={(e) => setField('name', e.target.value)} {...aria('name')} />
              {err('name')}
            </label>
            <label className="adm-field">
              <span className="adm-label">Email {req}</span>
              <input className="adm-input" name="email" type="email" value={customer.email} autoComplete="off" onChange={(e) => setField('email', e.target.value)} {...aria('email')} />
              {err('email')}
            </label>
            <label className="adm-field">
              <span className="adm-label">Country {req}</span>
              <select className="adm-select" name="country" value={customer.country} onChange={(e) => setPhone({ country: e.target.value }, true)} {...aria('country')}>
                <option value="" disabled>
                  Select a country
                </option>
                {countryOptions().map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              {err('country')}
            </label>
            <label className="adm-field">
              <span className="adm-label">Region / State {req}</span>
              <select className="adm-select" name="region" value={customer.region} disabled={!regions.length} onChange={(e) => setField('region', e.target.value)} {...aria('region')}>
                <option value="" disabled>
                  {customer.country ? 'Select a region' : 'Choose a country first'}
                </option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {err('region')}
            </label>
            <div className="adm-field adm-field--full">
              <span className="adm-label" id={`${formId}-phone`}>
                Phone Number {req}
              </span>
              <div className={`adm-mo-phone${errors.phone ? ' adm-mo-phone--invalid' : ''}`} role="group" aria-labelledby={`${formId}-phone`}>
                <select
                  className="adm-select adm-mo-phone__code"
                  name="phoneCountry"
                  aria-label="Country calling code"
                  value={customer.phoneCountry}
                  onChange={(e) => setPhone({ phoneCountry: e.target.value }, true)}
                >
                  <option value="" disabled>
                    Code
                  </option>
                  {countryOptions()
                    .filter((c) => c.dialCode)
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} {c.dialCode}
                      </option>
                    ))}
                </select>
                <input
                  className="adm-input"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={customer.phone}
                  autoComplete="off"
                  aria-labelledby={`${formId}-phone`}
                  placeholder={customer.phoneCountry ? phoneHint(customer.phoneCountry).split(': ')[1] : 'Choose a country or calling code'}
                  onChange={(e) => setPhone({ phone: e.target.value }, Boolean(errors.phone))}
                  onBlur={() => setPhone({}, true)}
                  {...aria('phone')}
                />
              </div>
              {errors.phone ? err('phone') : customer.phoneCountry ? <span className="adm-hint">{phoneHint(customer.phoneCountry)}</span> : null}
            </div>
            <ManualOrderAccount
              contact={contact}
              linked={linked}
              onLink={(chosen) => {
                setAccount(chosen)
                if (chosen.email) setField('email', chosen.email)
              }}
              onUnlink={() => setAccount(null)}
            />
            <label className="adm-field">
              <span className="adm-label">City {req}</span>
              <input className="adm-input" name="city" value={customer.city} autoComplete="off" onChange={(e) => setField('city', e.target.value)} {...aria('city')} />
              {err('city')}
            </label>
            <label className="adm-field">
              <span className="adm-label">Postal Code {req}</span>
              <input className="adm-input" name="postalCode" value={customer.postalCode} autoComplete="off" onChange={(e) => setField('postalCode', e.target.value)} {...aria('postalCode')} />
              {err('postalCode')}
            </label>
            <label className="adm-field adm-field--full">
              <span className="adm-label">Address {req}</span>
              <input className="adm-input" name="address" value={customer.address} placeholder="Street, building, apartment" autoComplete="off" onChange={(e) => setField('address', e.target.value)} {...aria('address')} />
              {err('address')}
            </label>
          </div>
        </fieldset>

        <fieldset className="adm-mo-section" disabled={submitting}>
          <legend className="adm-dialog-section__title">Products</legend>
          <div className="adm-mo-search">
            <div className="adm-mo-search-row">
              <select
                className="adm-select adm-mo-type"
                name="productType"
                value={typeFilter ?? ''}
                aria-label="Product type"
                onChange={(e) => {
                  setTypeFilter((e.target.value || null) as ProductType | null)
                  setQuery('')
                  setSearch(null)
                  setDraft(null)
                }}
              >
                <option value="" disabled>
                  Select product type
                </option>
                {PRODUCT_TYPE_FILTERS.map((t) => (
                  <option key={t} value={t}>
                    {PRODUCT_TYPE_FILTER_LABEL[t]}
                  </option>
                ))}
              </select>
              <span className="adm-search">
                <Search size={16} aria-hidden="true" />
                <input
                  className="adm-input"
                  name="productSearch"
                  type="search"
                  value={query}
                  disabled={!typeFilter}
                  placeholder={typeFilter ? 'Search products by name, team or brand...' : 'Choose a product type first'}
                  aria-label={typeFilter ? `Search ${typeName}` : 'Search products'}
                  aria-describedby={errors.products ? 'mo-products-error' : undefined}
                  autoComplete="off"
                  maxLength={MAX_SEARCH_LENGTH}
                  onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (searchTerm(e.target.value).length < MIN_SEARCH_LENGTH) setSearch(null)
                    setDraft(null)
                  }}
                />
              </span>
            </div>
            {showResults && (
              <ul className="adm-mo-results" aria-label={`Matching ${typeName.toLowerCase()}`} aria-live="polite" aria-busy={(searching && !found) || undefined}>
                {!searching ? (
                  <li className="adm-mo-results__empty">
                    <Search size={16} aria-hidden="true" /> {term ? `Type at least ${MIN_SEARCH_LENGTH} characters to search.` : 'Search for a product to see results.'}
                  </li>
                ) : !found ? (
                  <li className="adm-mo-results__empty">
                    <LoaderCircle size={16} className="adm-mo-spin" aria-hidden="true" /> Searching…
                  </li>
                ) : found.failed ? (
                  <li className="adm-mo-results__empty" role="alert">
                    <CircleAlert size={16} aria-hidden="true" /> The search failed.
                    <button type="button" className="adm-btn adm-btn--sm" onClick={() => setRetry((n) => n + 1)}>
                      Try again
                    </button>
                  </li>
                ) : results.length === 0 ? (
                  <li className="adm-mo-results__empty">
                    <PackageSearch size={16} aria-hidden="true" /> No matching products found. Try another keyword.
                  </li>
                ) : null}
                {results.map((p) => (
                  <li key={p.slug}>
                    <button type="button" className="adm-mo-result" onClick={() => configure(p.slug)}>
                      <ProductImage src={p.images[0]} requestWidth={120} alt="" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} />
                      <span className="adm-mo-result__name">
                        <span dir="auto">{p.name}</span>
                        <span className="adm-cell-secondary">{[LINE_TYPE_LABEL[p.productType], p.category, p.brandOrTeam].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="adm-num adm-mo-result__price">{money(p.price)}</span>
                      <span className="adm-mo-result__add" aria-hidden="true">
                        Select
                      </span>
                    </button>
                  </li>
                ))}
                {found?.more && <li className="adm-mo-results__empty">Showing the first {RESULT_LIMIT} matches. Type more to narrow the list.</li>}
              </ul>
            )}
            {draft && draftPriced && (
              <ConfigPanel
                priced={draftPriced}
                editing={draft.replaceKey !== null}
                error={draft.error}
                onChange={changeDraft}
                onConfirm={commitDraft}
                onCancel={() => setDraft(null)}
                toggle={toggle}
              />
            )}
          </div>
          {err('products')}
        </fieldset>

        <fieldset className="adm-mo-section" disabled={submitting}>
          <legend className="adm-dialog-section__title">Order summary</legend>
          {lines.length === 0 ? (
            <p className="adm-muted adm-mo-summary-empty">No products selected yet.</p>
          ) : (
            <>
              <div className="adm-mo-row adm-mo-row--head" aria-hidden="true">
                <span className="adm-mo-row__product">Product</span>
                <span className="adm-mo-row__qty">Quantity</span>
                <span className="adm-mo-row__unit">Unit price</span>
                <span className="adm-mo-row__total">Total</span>
              </div>
              <ul className="adm-mo-rows" aria-label="Selected products">
                {lines.map((line) => {
                  const p = priceLine(line)
                  return p ? (
                    <SummaryRow
                      key={line.key}
                      priced={p}
                      editing={draft?.replaceKey === line.key}
                      error={errors.lines?.[line.key] || problems.lines?.[line.key]}
                      onStep={(delta) => stepQuantity(line.key, delta)}
                      onEdit={() => edit(line)}
                      onRemove={() => removeLine(line.key)}
                    />
                  ) : (
                    // The product was blocked / removed after it was added.
                    <li key={line.key} className="adm-mo-row adm-mo-row--gone" data-line={line.key}>
                      <span className="adm-field-error" role="alert">
                        A selected product is no longer available. Remove it to continue.
                      </span>
                      <button type="button" className="adm-btn adm-btn--sm" onClick={() => removeLine(line.key)}>
                        <Trash size={14} aria-hidden="true" /> Remove
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          <div className="adm-order-totals adm-num adm-mo-totals">
            <div>
              <span>Subtotal</span>
              <span>{money(totals.subtotal)}</span>
            </div>
            <div>
              <span>Shipping</span>
              <span>
                {priced.length === 0
                  ? money(0)
                  : customer.country && !manualShippingAvailable(customer.country)
                    ? 'Not available for this country'
                    : totals.isFreeShipping
                      ? `Free (${money(0)})`
                      : money(totals.shippingCost)}
              </span>
            </div>
            {hasCouponCode && (
              <div>
                <span>Discount ({couponCode.trim().toUpperCase()})</span>
                <span className="adm-muted">Calculated on save</span>
              </div>
            )}
            <div className="is-total">
              <span>{hasCouponCode ? 'Total before discount' : 'Total'}</span>
              <span>{money(totals.finalTotal)}</span>
            </div>
          </div>
        </fieldset>

        <fieldset className="adm-mo-section" disabled={submitting}>
          <legend className="adm-dialog-section__title">Payment & discount</legend>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span className="adm-label">Payment Method {req}</span>
              <select
                className="adm-select"
                name="payment"
                value={payment}
                onChange={(e) => {
                  setPayment(e.target.value as ManualPaymentMethod)
                  setErrors((x) => ({ ...x, payment: undefined }))
                }}
                {...aria('payment')}
              >
                <option value="" disabled>
                  Select a payment method
                </option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {err('payment') ??
                (payment && PAYMENT_METHOD_HINTS[payment] ? (
                  <span className="adm-hint adm-mo-pay-hint">
                    <Link2 size={13} aria-hidden="true" /> {PAYMENT_METHOD_HINTS[payment]}
                  </span>
                ) : null)}
            </label>
            <label className="adm-field">
              <span className="adm-label">Customer currency</span>
              <select className="adm-select" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="">Automatic ({automaticCurrency(customer.phoneCountry) ?? 'delivery country'})</option>
                {currency && !manualCurrencyOptions(customer.phoneCountry).includes(currency) && (
                  <option value={currency} disabled>
                    {currency} (not available for this phone number — choose another)
                  </option>
                )}
                {manualCurrencyOptions(customer.phoneCountry).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
              <span className="adm-hint">
                The customer is quoted in this currency at today's configured rate, saved with the order. Amounts in this form are in QAR.
              </span>
            </label>
            <label className="adm-field">
              <span className="adm-label">Coupon Code</span>
              <input
                className="adm-input"
                name="couponCode"
                value={couponCode}
                placeholder="Optional"
                autoComplete="off"
                onChange={(e) => {
                  setCouponCode(e.target.value)
                  setErrors((x) => ({ ...x, couponCode: undefined }))
                }}
                {...aria('couponCode')}
              />
              {err('couponCode') ??
                (hasCouponCode ? <span className="adm-hint">Checked when the order is created; its discount is then deducted from the total.</span> : null)}
            </label>
          </div>
        </fieldset>

      </form>
    </Dialog>
  )
}

/**
 * Options of one order line, one option per line, in this order:
 * Size, Jersey Version, Badges, Sponsor, Matching Shorts, Matching Track.
 * Only options the admin selected are listed (the version only when the
 * jersey offers versions); Size is always listed because it is required.
 */
function summaryOptions(p: PricedLine): [string, string][] {
  const rows: [string, string][] = [['Size', p.line.size]]
  const c = p.customization
  if (!p.isJersey || !c) return rows
  const version = p.options.find((o) => o === 'Authentic' || o === 'Stadium')
  if (version) rows.push(['Jersey Version', version])
  if (c.badges.length) rows.push(['Badges', c.badges.join(', ')])
  if (c.sponsorBadges.length) rows.push(['Sponsor', c.sponsorBadges.join(', ')])
  if (c.shorts) rows.push(['Matching Shorts', 'Shorts'])
  if (c.track) rows.push(['Matching Track', 'Track'])
  return rows
}

/** A selectable option card (jersey version, Shorts, Track): black with white text when selected. */
function ChoiceCard({ selected, title, price, onClick, label }: { selected: boolean; title: string; price: string; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`adm-mo-choice${selected ? ' is-selected' : ''}`} aria-pressed={selected} aria-label={label} onClick={onClick}>
      <span className="adm-mo-choice__check" aria-hidden="true">
        {selected && <Check size={11} strokeWidth={3.5} />}
      </span>
      <span className="adm-mo-choice__text">
        <span className="adm-mo-choice__title">{title}</span>
        <span className="adm-mo-choice__price adm-num">{price}</span>
      </span>
    </button>
  )
}

/** Size, quantity and options of the product being added or changed. */
function ConfigPanel({
  priced,
  editing,
  error,
  onChange,
  onConfirm,
  onCancel,
  toggle,
}: {
  priced: PricedLine
  editing: boolean
  error?: string
  onChange: (patch: Partial<ManualOrderLine>) => void
  onConfirm: () => void
  onCancel: () => void
  toggle: (list: string[], id: string) => string[]
}) {
  const { line, product, isJersey } = priced
  const sizes = selectableSizes(product)
  const shorts = shortsOptionFor(product)
  const track = trackOptionFor(product)
  const authentic = authenticOptionFor(product)
  const stadium = stadiumOffered(product)
  const version = authentic && (line.version === 'authentic' || !stadium) ? 'authentic' : 'stadium'
  const options = isJersey ? jerseyBadgeOptions(product) : null
  const setQty = (q: number) => onChange({ quantity: Math.max(1, Math.min(MAX_QUANTITY, Math.round(q) || 1)) })
  const errorId = 'mo-config-error'

  return (
    <div className="adm-mo-line adm-mo-config" role="group" aria-label={`Configure ${product.name}`}>
      <div className="adm-mo-line__head">
        <ProductImage src={product.images[0]} requestWidth={120} alt="" className="adm-thumb" placeholderClassName="adm-thumb adm-thumb--placeholder" iconSize={16} />
        <div className="adm-mo-line__name">
          <div className="adm-cell-primary" dir="auto">
            {product.name}
          </div>
          <div className="adm-cell-secondary">
            {LINE_TYPE_LABEL[product.productType]} · {money(product.price)}
          </div>
        </div>
      </div>

      <div className="adm-mo-line__controls">
        <label className="adm-field">
          <span className="adm-label">Size</span>
          <select
            className="adm-select"
            value={line.size}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => onChange({ size: e.target.value })}
          >
            <option value="" disabled>
              Select
            </option>
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="adm-field">
          <span className="adm-label">Quantity</span>
          <div className="adm-mo-qty">
            <button type="button" className="adm-icon-btn" onClick={() => setQty(line.quantity - 1)} disabled={line.quantity <= 1} aria-label="Decrease quantity">
              <Minus size={14} />
            </button>
            <input
              className="adm-input adm-num"
              type="number"
              min={1}
              max={MAX_QUANTITY}
              value={line.quantity}
              aria-label={`Quantity of ${product.name}`}
              onChange={(e) => setQty(Number(e.target.value))}
            />
            <button type="button" className="adm-icon-btn" onClick={() => setQty(line.quantity + 1)} disabled={line.quantity >= MAX_QUANTITY} aria-label="Increase quantity">
              <Plus size={14} />
            </button>
          </div>
        </div>
      </div>
      {error && (
        <span id={errorId} className="adm-field-error" role="alert">
          {error}
        </span>
      )}

      {isJersey && options && (
        <div className="adm-mo-jersey" aria-label="Jersey customization">
          {(stadium || authentic) && (
            <div className="adm-mo-opt">
              <span className="adm-label">Jersey version</span>
              <div className="adm-mo-choices" role="group" aria-label="Jersey version">
                {stadium && (
                  <ChoiceCard selected={version === 'stadium'} title="Stadium" price="Included" label="Stadium version, included" onClick={() => onChange({ version: 'stadium' })} />
                )}
                {authentic && (
                  <ChoiceCard
                    selected={version === 'authentic'}
                    title="Authentic"
                    price={`+ ${money(authentic.price)}`}
                    label={`Authentic version, plus ${money(authentic.price)}`}
                    onClick={() => onChange({ version: 'authentic' })}
                  />
                )}
              </div>
            </div>
          )}
          {(shorts || track) && (
            <div className="adm-mo-opt">
              <span className="adm-label">Add-ons</span>
              <div className="adm-mo-choices" role="group" aria-label="Add-ons">
                {shorts && (
                  <ChoiceCard selected={line.shorts} title="Shorts" price={`+ ${money(shorts.price)}`} label={`Shorts, plus ${money(shorts.price)}`} onClick={() => onChange({ shorts: !line.shorts })} />
                )}
                {track && (
                  <ChoiceCard selected={line.track} title="Track" price={`+ ${money(track.price)}`} label={`Track, plus ${money(track.price)}`} onClick={() => onChange({ track: !line.track })} />
                )}
              </div>
            </div>
          )}
          <div className="adm-mo-opt">
            <span className="adm-label">Badges</span>
            {options.badges.length ? (
              <div className="adm-checkbox-row" role="group" aria-label="Badges">
                {options.badges.map((b) => (
                  <label key={b.id} className="adm-chip-check">
                    <input type="checkbox" checked={line.badgeIds.includes(b.id)} onChange={() => onChange({ badgeIds: toggle(line.badgeIds, b.id) })} />
                    {b.image && <img src={b.image} alt="" className="adm-mo-sponsor-logo" />}
                    {b.name} {b.price ? `(+ ${money(b.price)})` : ''}
                  </label>
                ))}
              </div>
            ) : (
              <span className="adm-hint">No active badges with an image are assigned to this jersey (Admin › Badges).</span>
            )}
          </div>
          <div className="adm-mo-opt">
            <span className="adm-label">Sponsor Badges</span>
            {options.sponsors.length ? (
              <div className="adm-checkbox-row" role="group" aria-label="Sponsor Badges">
                {options.sponsors.map((s) => (
                  <label key={s.id} className="adm-chip-check">
                    <input type="checkbox" checked={line.sponsorIds.includes(s.id)} onChange={() => onChange({ sponsorIds: toggle(line.sponsorIds, s.id) })} />
                    {s.image && <img src={s.image} alt="" className="adm-mo-sponsor-logo" />}
                    {s.name} {s.price ? `(+ ${money(s.price)})` : ''}
                  </label>
                ))}
              </div>
            ) : (
              <span className="adm-hint">No active sponsor badges are assigned to this jersey (Admin › Badges).</span>
            )}
          </div>
        </div>
      )}

      {/* Price of this item as configured, updated on every change. */}
      <div className="adm-mo-line__total" aria-live="polite">
        {priced.unitPrice !== product.price || line.quantity > 1 ? (
          <span className="adm-cell-secondary adm-num">
            {line.quantity} × {money(priced.unitPrice)}
          </span>
        ) : null}
        <span className="adm-mo-line__total-label">Line total</span>
        <strong className="adm-num" data-testid="config-total">
          {money(priced.lineTotal)}
        </strong>
      </div>
      <div className="adm-mo-config__actions">
        <button type="button" className="adm-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="adm-btn adm-btn--primary adm-mo-add" onClick={onConfirm}>
          {editing ? 'Update item' : 'Add to order'}
        </button>
      </div>
    </div>
  )
}

/** One compact line of the order summary. */
function SummaryRow({
  priced,
  editing,
  error,
  onStep,
  onEdit,
  onRemove,
}: {
  priced: PricedLine
  editing: boolean
  error?: string
  onStep: (delta: number) => void
  onEdit: () => void
  onRemove: () => void
}) {
  const { line, product } = priced
  return (
    <li className={`adm-mo-row${editing ? ' is-editing' : ''}`} data-line={line.key} aria-label={product.name}>
      <ProductImage src={product.images[0]} requestWidth={120} alt="" className="adm-thumb adm-mo-row__thumb" placeholderClassName="adm-thumb adm-thumb--placeholder adm-mo-row__thumb" iconSize={16} />
      <div className="adm-mo-row__info">
        <div className="adm-mo-row__name" dir="auto">
          {product.name}
        </div>
        <div className="adm-mo-row__opts">
          {summaryOptions(priced).map(([label, value]) => (
            <span key={label}>
              {label}: <b>{value || 'Not selected'}</b>
            </span>
          ))}
        </div>
        <button type="button" className="adm-mo-row__edit" onClick={onEdit} aria-label={`Edit options of ${product.name}`}>
          <Pencil size={12} aria-hidden="true" /> Edit options
        </button>
        {error && (
          <span className="adm-field-error" role="alert">
            {error}
          </span>
        )}
      </div>
      <div className="adm-mo-qty adm-mo-row__qty">
        <button type="button" className="adm-icon-btn" onClick={() => onStep(-1)} disabled={line.quantity <= 1} aria-label={`Decrease quantity of ${product.name}`}>
          <Minus size={14} />
        </button>
        <output className="adm-mo-row__count adm-num" aria-live="polite">
          {line.quantity}
        </output>
        <button type="button" className="adm-icon-btn" onClick={() => onStep(1)} disabled={line.quantity >= MAX_QUANTITY} aria-label={`Increase quantity of ${product.name}`}>
          <Plus size={14} />
        </button>
      </div>
      <span className="adm-mo-row__unit adm-num">{money(priced.unitPrice)}</span>
      <strong className="adm-mo-row__total adm-num">{money(priced.lineTotal)}</strong>
      <button type="button" className="adm-icon-btn adm-btn--danger adm-mo-row__remove" onClick={onRemove} aria-label={`Remove ${product.name}`} title="Remove">
        <Trash size={15} />
      </button>
    </li>
  )
}
