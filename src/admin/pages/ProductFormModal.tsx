import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CircleAlert, ImagePlus, LoaderCircle, RefreshCw, Trash2, Upload } from 'lucide-react'
import type { Product, ProductType } from '../../shared/types/product'
import { Dialog } from '../components/Dialog'
import { Toggle } from '../components/Toggle'
import { useAdminData } from '../context/AdminDataContext'
import {
  MAX_PRODUCT_IMAGES,
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_IMAGE_TYPES,
  PRODUCT_NAME_MAX,
  PRODUCT_TYPE_OPTIONS,
  JERSEY_SIZE_TYPE_OPTIONS,
  PRODUCT_TYPE_LABEL,
  parseShoeSize,
  sizeOptionsFor,
  valuesForSizeType,
  createAdminProduct,
  emptyFormValues,
  extraBadgeNames,
  hasProductErrors,
  normalBadgeOptions,
  parseProductApiError,
  productCategoryOptions,
  sponsorBadgeOptions,
  toFormValues,
  updateAdminProduct,
  validateProduct,
  valuesForType,
} from '../services/productAdminService'
import type { ProductFormErrors, ProductFormImageItem, ProductFormValues } from '../services/productAdminService'
import './ProductFormModal.css'

interface Props {
  open: boolean
  /** Product to edit; null to create a new one. */
  product: Product | null
  onClose: () => void
}

export function ProductFormModal({ open, product, onClose }: Props) {
  const formId = useId()
  const [submitting, setSubmitting] = useState(false)

  const handleClose = () => {
    if (!submitting) onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={product ? 'Edit product' : 'Add product'}
      subtitle={product ? product.name : 'Saves to MongoDB and uploads images to Cloudinary'}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={handleClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form={formId} className="adm-btn adm-btn--primary" disabled={submitting} aria-busy={submitting}>
            {submitting ? (
              <>
                <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" />{' '}
                {product ? 'Saving…' : 'Creating…'}
              </>
            ) : product ? (
              'Save changes'
            ) : (
              'Add product'
            )}
          </button>
        </>
      }
    >
      {open && (
        <ProductForm
          key={product?.id ?? 'new'}
          formId={formId}
          product={product}
          submitting={submitting}
          setSubmitting={setSubmitting}
          onDone={onClose}
        />
      )}
    </Dialog>
  )
}

function validateImageFile(file: File): string | null {
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return `“${file.name}” isn’t a PNG, JPG, WebP or AVIF image.`
  }
  if (file.size === 0) return `“${file.name}” is empty.`
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) return `“${file.name}” is larger than 5 MB.`
  return null
}

const FIELD_ORDER: (keyof ProductFormValues)[] = [
  'name',
  'nameAr',
  'type',
  'sizeType',
  'gender',
  'category',
  'price',
  'description',
  'descriptionAr',
  'sizes',
  'images',
  'badge',
  'sponsorBadge',
  'nameNumberPrice',
  'stadium',
  'authenticPrice',
  'shortsPrice',
  'trackPrice',
]

function ProductForm({
  formId,
  product,
  submitting,
  setSubmitting,
  onDone,
}: {
  formId: string
  product: Product | null
  submitting: boolean
  setSubmitting: (busy: boolean) => void
  onDone: () => void
}) {
  const { refreshProducts, notify } = useAdminData()
  const [values, setValues] = useState<ProductFormValues>(() => (product ? toFormValues(product) : emptyFormValues()))
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const inFlight = useRef(false)
  const objectUrls = useRef<Set<string>>(new Set())

  useEffect(() => {
    const urls = objectUrls.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const makeImageUrl = (file: File): string => {
    const url = URL.createObjectURL(file)
    objectUrls.current.add(url)
    return url
  }

  const revokeIfOwned = (url: string) => {
    if (objectUrls.current.has(url)) {
      URL.revokeObjectURL(url)
      objectUrls.current.delete(url)
    }
  }

  const extraBadges = useMemo(() => (product ? extraBadgeNames(product) : []), [product])
  // Active categories of the chosen type (plus the product's current one when editing).
  const categories = productCategoryOptions(values.type, values.category)
  const badges = normalBadgeOptions()
  const sponsors = sponsorBadgeOptions()
  const sponsor = sponsors.find((s) => s.id === values.sponsorBadge)
  const isJersey = values.type === 'jersey'

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    setSaveError(null)
  }

  const chooseType = (type: ProductType | '') => {
    setValues((v) => valuesForType(v, type))
    setErrors((e) => ({ ...e, type: undefined, category: undefined, sizes: undefined, nameNumberPrice: undefined, stadium: undefined, authenticPrice: undefined, shortsPrice: undefined, trackPrice: undefined }))
    setSaveError(null)
  }

  /* Sizes */
  /* Jersey size type */
  const chooseSizeType = (sizeType: 'men' | 'women' | 'kids') => {
    setValues((v) => valuesForSizeType(v, sizeType))
    setErrors((e) => ({ ...e, sizeType: undefined, sizes: undefined }))
    setSaveError(null)
  }

  /* Shoe sizes (entered by the admin) */
  const [shoeSizeInput, setShoeSizeInput] = useState('')
  const [shoeSizeError, setShoeSizeError] = useState<string | null>(null)
  const addShoeSize = () => {
    const parsed = parseShoeSize(shoeSizeInput, values.sizes)
    if ('error' in parsed) {
      setShoeSizeError(parsed.error)
      return
    }
    // A default size (e.g. 42) is simply ticked; a custom size (e.g. 42.5) joins the list, ticked.
    setValues((v) => ({ ...v, sizes: [...v.sizes, parsed.size], unavailableSizes: v.unavailableSizes.filter((s) => s !== parsed.size) }))
    setShoeSizeInput('')
    setShoeSizeError(null)
    setErrors((e) => ({ ...e, sizes: undefined }))
  }

  const toggleSize = (size: string, offered: boolean) => {
    setValues((v) => ({
      ...v,
      sizes: offered ? [...v.sizes, size] : v.sizes.filter((s) => s !== size),
      unavailableSizes: v.unavailableSizes.filter((s) => s !== size),
    }))
    setErrors((e) => ({ ...e, sizes: undefined }))
  }
  const setSizeAvailable = (size: string, available: boolean) => {
    setValues((v) => ({
      ...v,
      unavailableSizes: available ? v.unavailableSizes.filter((s) => s !== size) : [...v.unavailableSizes, size],
    }))
    setErrors((e) => ({ ...e, sizes: undefined }))
  }

  /* Images */
  const addImages = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    const room = MAX_PRODUCT_IMAGES - values.images.length
    const accepted: ProductFormImageItem[] = []
    const problems: string[] = []
    for (const file of files.slice(0, Math.max(0, room))) {
      const problem = validateImageFile(file)
      if (problem) {
        problems.push(problem)
      } else {
        accepted.push({
          key: `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          previewUrl: makeImageUrl(file),
          file,
        })
      }
    }
    if (files.length > room) {
      problems.push(`Only ${MAX_PRODUCT_IMAGES} images are allowed; ${files.length - Math.max(0, room)} not added.`)
    }
    setValues((v) => ({ ...v, images: [...v.images, ...accepted].slice(0, MAX_PRODUCT_IMAGES) }))
    setErrors((er) => ({ ...er, images: problems.length ? problems.join(' ') : undefined }))
    setSaveError(null)
  }

  const replaceImage = (index: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = validateImageFile(file)
    if (problem) {
      setErrors((er) => ({ ...er, images: problem }))
      return
    }
    const nextUrl = makeImageUrl(file)
    setValues((v) => ({
      ...v,
      images: v.images.map((img, i) => {
        if (i !== index) return img
        revokeIfOwned(img.previewUrl)
        return { ...img, previewUrl: nextUrl, file }
      }),
    }))
    setErrors((er) => ({ ...er, images: undefined }))
    setSaveError(null)
  }

  const moveImage = (index: number, delta: -1 | 1) =>
    setValues((v) => {
      const images = [...v.images]
      const [img] = images.splice(index, 1)
      images.splice(index + delta, 0, img)
      return { ...v, images }
    })

  const removeImage = (index: number) =>
    setValues((v) => {
      const target = v.images[index]
      if (target) revokeIfOwned(target.previewUrl)
      return { ...v, images: v.images.filter((_, i) => i !== index) }
    })

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (inFlight.current) return
    setSaveError(null)

    const errs = validateProduct(values)
    setErrors(errs)
    if (hasProductErrors(errs)) {
      const first = FIELD_ORDER.find((k) => errs[k])
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }

    const name = values.name.trim()
    inFlight.current = true
    setSubmitting(true)
    try {
      if (product) {
        await updateAdminProduct(product, values)
      } else {
        await createAdminProduct(values)
      }
      await refreshProducts()
      notify(product ? `Saved “${name}”.` : `Added “${name}” to the catalog.`, 'success')
      onDone()
    } catch (err) {
      const parsed = parseProductApiError(err)
      setSaveError(parsed.summary)
      if (hasProductErrors(parsed.fieldErrors)) {
        setErrors((prev) => ({ ...prev, ...parsed.fieldErrors }))
      }
      if (product) {
        // Keep listing in sync if field updates succeeded before a later image step failed.
        void refreshProducts().catch(() => {})
      }
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  const err = (key: keyof ProductFormValues) =>
    errors[key] ? (
      <span id={`pf-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const aria = (key: keyof ProductFormValues) => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `pf-${key}-error` : undefined,
  })
  const req = (
    <span className="adm-required" aria-hidden="true">
      *
    </span>
  )

  return (
    <form id={formId} className="adm-pf" onSubmit={submit} noValidate>
      {saveError && (
        <div className="adm-form-errors" role="alert" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 16 }}>
          <CircleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      {/* 1. Product information */}
      <fieldset className="adm-pf-section" disabled={submitting}>
        <legend className="adm-dialog-section__title">Product information</legend>
        <div className="adm-form-grid">
          <label className="adm-field">
            <span className="adm-label">Product Name (English) {req}</span>
            <input className="adm-input" name="name" value={values.name} maxLength={PRODUCT_NAME_MAX + 20} data-autofocus autoComplete="off" onChange={(e) => set('name', e.target.value)} {...aria('name')} />
            {err('name')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Product Name (Arabic) {req}</span>
            <input className="adm-input" name="nameAr" dir="rtl" lang="ar" value={values.nameAr} maxLength={PRODUCT_NAME_MAX + 20} autoComplete="off" onChange={(e) => set('nameAr', e.target.value)} {...aria('nameAr')} />
            {err('nameAr')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Product Type {req}</span>
            <select className="adm-select" name="type" value={values.type} onChange={(e) => chooseType(e.target.value as ProductType | '')} {...aria('type')}>
              <option value="" disabled>
                Select a type
              </option>
              {PRODUCT_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {err('type')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Category {req}</span>
            <select className="adm-select" name="category" value={values.category} disabled={!values.type || categories.length === 0} onChange={(e) => set('category', e.target.value)} {...aria('category')}>
              <option value="" disabled={categories.length > 0}>
                {!values.type
                  ? 'Choose a type first'
                  : categories.length === 0
                    ? 'No categories available yet'
                    : 'Select a category'}
              </option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                  {c.active ? '' : ' — inactive'}
                </option>
              ))}
            </select>
            {values.type && categories.length === 0 && !errors.category && (
              <span className="adm-hint">No active {PRODUCT_TYPE_LABEL[values.type].toLowerCase()} categories yet — add one in Admin › Categories first.</span>
            )}
            {err('category')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Price (QAR) {req}</span>
            <input className="adm-input adm-num" name="price" inputMode="decimal" placeholder="0.00" value={values.price} autoComplete="off" onChange={(e) => set('price', e.target.value)} {...aria('price')} />
            {err('price')}
          </label>
          <span aria-hidden="true" />
          <label className="adm-field adm-field--full">
            <span className="adm-label">Description (English)</span>
            <textarea className="adm-textarea" name="description" rows={3} value={values.description} onChange={(e) => set('description', e.target.value)} {...aria('description')} />
            {err('description')}
          </label>
          <label className="adm-field adm-field--full">
            <span className="adm-label">Description (Arabic)</span>
            <textarea className="adm-textarea" name="descriptionAr" dir="rtl" lang="ar" rows={3} value={values.descriptionAr} onChange={(e) => set('descriptionAr', e.target.value)} {...aria('descriptionAr')} />
            {err('descriptionAr')}
          </label>
        </div>
      </fieldset>

      {/* 2. Sizes */}
      <fieldset className="adm-pf-section" disabled={submitting} aria-describedby={errors.sizes ? 'pf-sizes-error' : 'pf-sizes-hint'}>
        <legend className="adm-dialog-section__title">Size availability {req}</legend>
        {values.type ? (
          <>
            {values.type === 'jersey' && (
              <div className="adm-field" style={{ marginBottom: 12 }}>
                <span className="adm-label" id="pf-sizetype-label">
                  Size type {req}
                </span>
                <div className="adm-segmented" role="group" aria-labelledby="pf-sizetype-label">
                  {JERSEY_SIZE_TYPE_OPTIONS.map((o) => (
                    <button key={o.value} type="button" name="sizeType" aria-pressed={values.sizeType === o.value} onClick={() => chooseSizeType(o.value)}>
                      {o.label}
                    </button>
                  ))}
                </div>
                {err('sizeType')}
              </div>
            )}
            {values.type === 'shoe' && (
              <div className="adm-field" style={{ marginBottom: 12 }}>
                <span className="adm-label" id="pf-gender-label">
                  Gender
                </span>
                <div className="adm-segmented" role="group" aria-labelledby="pf-gender-label" aria-describedby="pf-gender-hint">
                  {JERSEY_SIZE_TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      name="gender"
                      aria-pressed={values.gender === o.value}
                      onClick={() => {
                        // Choosing the selected option again clears it (gender is optional).
                        setValues((v) => ({ ...v, gender: v.gender === o.value ? '' : o.value }))
                        setErrors((e) => ({ ...e, gender: undefined }))
                      }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <span id="pf-gender-hint" className="adm-hint">
                  Optional. Shown under Shoes › Men, Women or Kids in the storefront search.
                </span>
                {err('gender')}
              </div>
            )}
            {values.type === 'shoe' && (
              <div className="adm-field" style={{ marginBottom: 12, maxWidth: 360 }}>
                <span className="adm-label">Add shoe size</span>
                <span style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="adm-input adm-num"
                    name="shoeSize"
                    inputMode="decimal"
                    placeholder="e.g. 42 or 42.5"
                    value={shoeSizeInput}
                    autoComplete="off"
                    aria-invalid={Boolean(shoeSizeError) || undefined}
                    aria-describedby={shoeSizeError ? 'pf-shoesize-error' : undefined}
                    onChange={(e) => {
                      setShoeSizeInput(e.target.value)
                      setShoeSizeError(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addShoeSize()
                      }
                    }}
                  />
                  <button type="button" className="adm-btn" onClick={addShoeSize}>
                    Add size
                  </button>
                </span>
                {shoeSizeError && (
                  <span id="pf-shoesize-error" className="adm-field-error" role="alert">
                    {shoeSizeError}
                  </span>
                )}
              </div>
            )}
            <p id="pf-sizes-hint" className="adm-hint adm-pf-intro">
              {values.type === 'shoe'
                ? 'Tick the shoe sizes this product comes in (30–60), or use Add size for another size such as 42.5. '
                : values.type === 'clothes'
                  ? 'Tick the sizes this product comes in (same sizes as jerseys, XXS–4XL). '
                  : values.sizeType
                    ? 'Tick the sizes this product comes in. '
                    : 'Choose the size type to see its sizes. '}
              A size marked unavailable stays visible on the storefront in a grey shade, but customers can’t select it. Stock is unlimited.
            </p>
            <ul className="adm-pf-sizes">
              {sizeOptionsFor(values).map((size) => {
                const offered = values.sizes.includes(size)
                const available = offered && !values.unavailableSizes.includes(size)
                return (
                  <li key={size} className={`adm-pf-size${offered ? ' is-offered' : ''}${offered && !available ? ' is-unavailable' : ''}`} data-size={size}>
                    <label className="adm-pf-size__check">
                      <input type="checkbox" name="sizes" checked={offered} onChange={(e) => toggleSize(size, e.target.checked)} aria-invalid={Boolean(errors.sizes) || undefined} />
                      <span>{size}</span>
                    </label>
                    {offered && (
                      <button type="button" className="adm-pf-size__state" aria-pressed={!available} aria-label={`Size ${size}: ${available ? 'available' : 'unavailable'} — mark ${available ? 'unavailable' : 'available'}`} onClick={() => setSizeAvailable(size, !available)}>
                        {available ? 'Available' : 'Unavailable'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className="adm-hint adm-pf-intro">Choose the product type to see its sizes.</p>
        )}
        {err('sizes')}
      </fieldset>

      {/* 3. Images */}
      <fieldset className="adm-pf-section" disabled={submitting}>
        <legend className="adm-dialog-section__title">Product images {req}</legend>
        <p className="adm-hint adm-pf-intro">The first image is the main image. Use the arrows to change the order.</p>
        {values.images.length > 0 && (
          <ol className="adm-pf-images">
            {values.images.map((item, i) => (
              <li key={item.key} className="adm-pf-image">
                <img src={item.previewUrl} alt={`Product image ${i + 1}`} />
                <span className="adm-pf-image__tag">{i === 0 ? 'Main' : i + 1}</span>
                <div className="adm-pf-image__actions">
                  <button type="button" className="adm-icon-btn" aria-label={`Move image ${i + 1} left`} disabled={i === 0} onClick={() => moveImage(i, -1)}>
                    <ArrowLeft size={14} />
                  </button>
                  <button type="button" className="adm-icon-btn" aria-label={`Move image ${i + 1} right`} disabled={i === values.images.length - 1} onClick={() => moveImage(i, 1)}>
                    <ArrowRight size={14} />
                  </button>
                  <label className="adm-icon-btn" title="Replace">
                    <RefreshCw size={14} aria-hidden="true" />
                    <input type="file" accept={PRODUCT_IMAGE_TYPES.join(',')} className="adm-sr-only" aria-label={`Replace image ${i + 1}`} onChange={(e) => replaceImage(i, e)} />
                  </label>
                  <button type="button" className="adm-icon-btn adm-pf-image__remove" aria-label={`Remove image ${i + 1}`} onClick={() => removeImage(i)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="adm-pf-upload">
          <label className={`adm-btn adm-btn--sm${values.images.length >= MAX_PRODUCT_IMAGES ? ' is-disabled' : ''}`}>
            {values.images.length ? <Upload size={14} aria-hidden="true" /> : <ImagePlus size={14} aria-hidden="true" />} {values.images.length ? 'Add more images' : 'Upload images'}
            <input type="file" name="images" multiple accept={PRODUCT_IMAGE_TYPES.join(',')} className="adm-sr-only" disabled={values.images.length >= MAX_PRODUCT_IMAGES || submitting} onChange={addImages} aria-describedby={errors.images ? 'pf-images-error' : undefined} />
          </label>
          <span className="adm-hint">
            PNG, JPG, WebP or AVIF, up to 5 MB each · {values.images.length}/{MAX_PRODUCT_IMAGES} images.
          </span>
        </div>
        {err('images')}
      </fieldset>

      {/* 4. Badges */}
      <fieldset className="adm-pf-section" disabled={submitting}>
        <legend className="adm-dialog-section__title">Badges</legend>
        <div className="adm-form-grid">
          <label className="adm-field">
            <span className="adm-label">Badge</span>
            <select className="adm-select" name="badge" value={values.badge} onChange={(e) => set('badge', e.target.value)} {...aria('badge')}>
              <option value="">No badge</option>
              {badges.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.active ? '' : ' — inactive'}
                </option>
              ))}
            </select>
            {err('badge')}
          </label>
          <label className="adm-field">
            <span className="adm-label">Sponsor Badge</span>
            <span className="adm-pf-sponsor">
              {sponsor?.image && <img src={sponsor.image} alt="" className="adm-pf-sponsor__logo" />}
              <select className="adm-select" name="sponsorBadge" value={values.sponsorBadge} onChange={(e) => set('sponsorBadge', e.target.value)} {...aria('sponsorBadge')}>
                <option value="">No sponsor badge</option>
                {sponsors.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.active ? '' : ' — inactive'}
                  </option>
                ))}
              </select>
            </span>
            {sponsors.length === 0 && <span className="adm-hint">No Sponsor Badges yet — add them in Admin › Badges.</span>}
            {err('sponsorBadge')}
          </label>
        </div>
        {extraBadges.length > 0 && (
          <p className="adm-hint adm-pf-note" role="note">
            This product also has {extraBadges.map((b) => `“${b}”`).join(', ')}. Saving keeps only the Badge and Sponsor Badge selected above.
          </p>
        )}
      </fieldset>

      {/* 5–6. Jersey options */}
      {isJersey && (
        <fieldset className="adm-pf-section" disabled={submitting}>
          <legend className="adm-dialog-section__title">Jersey options</legend>
          <div className="adm-pf-option">
            <Toggle
              checked={values.nameNumber}
              onChange={(on) => {
                set('nameNumber', on)
                setErrors((e) => ({ ...e, nameNumberPrice: undefined }))
              }}
              label="Allow Name & Number Customization"
            />
            <span className="adm-hint">{values.nameNumber ? 'Customers can add a name and number on the product page; the price is added only when they choose it.' : 'Name and number fields are hidden on the product page.'}</span>
            {values.nameNumber && (
              <label className="adm-field adm-pf-shorts">
                <span className="adm-label">Name &amp; Number Price (QAR) {req}</span>
                <input className="adm-input adm-num" name="nameNumberPrice" inputMode="decimal" placeholder="0.00" value={values.nameNumberPrice} autoComplete="off" onChange={(e) => set('nameNumberPrice', e.target.value)} {...aria('nameNumberPrice')} />
                {err('nameNumberPrice')}
              </label>
            )}
          </div>
          <div className="adm-pf-option">
            <Toggle
              checked={values.stadium}
              onChange={(on) => {
                set('stadium', on)
                setErrors((e) => ({ ...e, stadium: undefined }))
              }}
              label="Stadium"
            />
            <span className="adm-hint">{values.stadium ? 'Customers can choose Stadium on the product page; it is sold at the product price.' : 'The Stadium option is hidden on the product page.'}</span>
            {err('stadium')}
          </div>
          <div className="adm-pf-option">
            <Toggle
              checked={values.authentic}
              onChange={(on) => {
                set('authentic', on)
                setErrors((e) => ({ ...e, authenticPrice: undefined, stadium: undefined }))
              }}
              label="Authentic"
            />
            <span className="adm-hint">{values.authentic ? 'Customers can choose the Authentic version; its price is added to the product price.' : 'The Authentic option and its info are hidden on the product page.'}</span>
            {values.authentic && (
              <label className="adm-field adm-pf-shorts">
                <span className="adm-label">Authentic Price (QAR) {req}</span>
                <input className="adm-input adm-num" name="authenticPrice" inputMode="decimal" placeholder="0.00" value={values.authenticPrice} autoComplete="off" onChange={(e) => set('authenticPrice', e.target.value)} {...aria('authenticPrice')} />
                {err('authenticPrice')}
              </label>
            )}
          </div>
          <div className="adm-pf-option">
            <Toggle
              checked={values.shorts}
              onChange={(on) => {
                set('shorts', on)
                setErrors((e) => ({ ...e, shortsPrice: undefined }))
              }}
              label="Shorts"
            />
            <span className="adm-hint">{values.shorts ? 'Customers can add matching shorts; the price is added only when they choose them.' : 'The Shorts option is hidden on the product page.'}</span>
            {values.shorts && (
              <label className="adm-field adm-pf-shorts">
                <span className="adm-label">Shorts Price (QAR) {req}</span>
                <input className="adm-input adm-num" name="shortsPrice" inputMode="decimal" placeholder="0.00" value={values.shortsPrice} autoComplete="off" onChange={(e) => set('shortsPrice', e.target.value)} {...aria('shortsPrice')} />
                {err('shortsPrice')}
              </label>
            )}
          </div>
          <div className="adm-pf-option">
            <Toggle
              checked={values.track}
              onChange={(on) => {
                set('track', on)
                setErrors((e) => ({ ...e, trackPrice: undefined }))
              }}
              label="Track"
            />
            <span className="adm-hint">{values.track ? 'Customers can add the matching track; the price is added only when they choose it.' : 'The Track option is hidden on the product page.'}</span>
            {values.track && (
              <label className="adm-field adm-pf-shorts">
                <span className="adm-label">Track Price (QAR) {req}</span>
                <input className="adm-input adm-num" name="trackPrice" inputMode="decimal" placeholder="0.00" value={values.trackPrice} autoComplete="off" onChange={(e) => set('trackPrice', e.target.value)} {...aria('trackPrice')} />
                {err('trackPrice')}
              </label>
            )}
          </div>
        </fieldset>
      )}
    </form>
  )
}
