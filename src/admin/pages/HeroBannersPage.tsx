import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { GalleryHorizontalEnd, ImagePlus, Pencil, Plus, Trash, Upload } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { DataTable } from '../components/DataTable'
import { sortRows } from '../utils/table'
import type { Column, SortState } from '../utils/table'
import { newestFirst } from '../../shared/utils/createdAt'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../hooks/usePagination'
import { EmptyState } from '../components/EmptyState'
import { Badge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { useAdminData } from '../context/AdminDataContext'
import { ApiError, errorMessage } from '../../shared/api/client'
import {
  HERO_BANNER_TYPES,
  HOME_PLACEMENTS,
  HERO_TEXT_MAX,
  createHeroBanner,
  deleteHeroBanner,
  heroBannerValues,
  heroCategoryOptions,
  listHeroBanners,
  setHeroBannerActive,
  updateHeroBanner,
  validateHeroBanner,
} from '../services/bannerAdminService'
import type { HeroBannerInput, HeroBannerView } from '../services/bannerAdminService'
import './HeroBannersPage.css'

export function HeroBannersPage() {
  const { commit, notify } = useAdminData()
  const [busy, setBusy] = useState(false)
  /** Saved in MongoDB first; the notice only appears once the backend confirmed the change. */
  const run = async (action: () => Promise<void>, success: string, failure: string) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      commit(() => {}, success)
    } catch (err) {
      notify(`${failure}: ${errorMessage(err)}`, 'error')
    } finally {
      setBusy(false)
    }
  }
  const [form, setForm] = useState<{ open: boolean; row: HeroBannerView | null }>({ open: false, row: null })
  const [confirm, setConfirm] = useState<HeroBannerView | null>(null)

  const [sort, setSort] = useState<SortState | null>(null)
  const rows = listHeroBanners()

  const columns: Column<HeroBannerView>[] = [
    {
      key: 'image',
      header: 'Image',
      render: (r) => (
        <span className="adm-hero-thumb">
          <img src={r.image} alt={r.name} loading="lazy" />
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Banner Type',
      render: (r) => <Badge tone="neutral">{r.type}</Badge>,
      sortValue: (r) => r.type,
    },
    {
      key: 'active',
      header: 'Active',
      render: (r) => (
        <div className="adm-hero-status">
          <Toggle
            checked={r.active}
            disabled={busy}
            onChange={(v) =>
              void run(() => setHeroBannerActive(r, v), v ? `“${r.name}” unblocked — shown on the storefront.` : `“${r.name}” blocked — hidden from the storefront.`, `Could not update “${r.name}”`)
            }
            label={r.active ? `Block ${r.name}` : `Unblock ${r.name}`}
            hideLabel
            title={r.active ? 'Active — click to block' : 'Blocked — click to unblock'}
          />
          {r.active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Blocked</Badge>}
        </div>
      ),
      sortValue: (r) => (r.active ? 0 : 1),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <span className="adm-row-actions">
          <button
            type="button"
            className="adm-icon-btn"
            title="Edit"
            aria-label={`Edit ${r.name}`}
            onClick={() => setForm({ open: true, row: r })}
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="adm-icon-btn adm-btn--danger"
            title="Delete"
            aria-label={`Delete ${r.name}`}
            onClick={() => setConfirm(r)}
          >
            <Trash size={16} />
          </button>
        </span>
      ),
    },
  ]

  // Newest first (creation date) unless a column sort is chosen; the whole list is sorted, then paged.
  const sorted = sort ? sortRows(rows, columns, sort) : newestFirst(rows, (r) => r.slide.createdAt)
  const pagination = usePagination(sorted, '')

  return (
    <div className="adm-stack">
      <PageHeader
        title="Hero Banners"
        subtitle="Full-width banners at the top of the Home, Jerseys and Shoes pages."
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setForm({ open: true, row: null })}>
            <Plus size={16} aria-hidden="true" /> Add Hero Banner
          </button>
        }
      />

      <Card flush>
        <div className="adm-hero-table">
          <DataTable
            caption="Hero banners"
            columns={columns}
            rows={pagination.pageItems}
            rowKey={(r) => r.key}
            sortState={sort}
            onSortChange={setSort}
            empty={<EmptyState icon={GalleryHorizontalEnd} title="No hero banners" text="Add a hero banner to show it on the storefront." />}
          />
        </div>
        <Pagination state={pagination} noun="banners" showPageCount />
      </Card>

      <Dialog
        open={form.open}
        onClose={() => setForm({ open: false, row: null })}
        title={form.row ? 'Edit Hero Banner' : 'Add Hero Banner'}
        subtitle={form.row ? form.row.name : 'Shown in its section while active'}
      >
        {form.open && (
          <HeroBannerForm key={form.row?.key ?? 'new'} row={form.row} onDone={() => setForm({ open: false, row: null })} />
        )}
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        title="Delete hero banner?"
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
                const name = confirm.name
                const row = confirm
                setConfirm(null)
                void run(() => deleteHeroBanner(row), `Hero banner “${name}” deleted.`, `Could not delete “${name}”`)
              }}
            >
              Yes
            </button>
          </>
        }
      >
        {confirm && (
          <p style={{ fontSize: 14, color: 'var(--adm-text-2)' }}>
            Delete the {confirm.type} banner <strong style={{ color: 'var(--adm-text)' }}>“{confirm.name}”</strong>? It
            will be removed from the storefront.
          </p>
        )}
      </Dialog>
    </div>
  )
}

const HERO_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const HERO_IMAGE_MAX_BYTES = 2 * 1024 * 1024

/** Add / Edit Hero Banner form: Banner Type (+ Home Placement), Categories, banner text (EN/AR), Banner Image. The headline is the category's name. */
function HeroBannerForm({ row, onDone }: { row: HeroBannerView | null; onDone: () => void }) {
  const { commit } = useAdminData()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const previewUrl = useRef<string | null>(null)
  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
  }, [])
  const [values, setValues] = useState<HeroBannerInput>(() =>
    row ? heroBannerValues(row) : { type: '', homePlacement: '', text: '', textAr: '', category: '', image: '' }
  )
  const [errors, setErrors] = useState<Partial<Record<keyof HeroBannerInput, string>>>({})
  const categoryOptions = heroCategoryOptions()
  const set = <K extends keyof HeroBannerInput>(key: K, value: HeroBannerInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  /** Changing the type clears Home Placement unless the type is Home. */
  const chooseType = (type: HeroBannerInput['type']) => {
    setValues((v) => ({ ...v, type, homePlacement: type === 'Home' ? v.homePlacement : '' }))
    setErrors((e) => ({ ...e, type: undefined, homePlacement: undefined }))
  }

  const onImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow choosing the same file again after replacing
    if (!file) return
    if (!HERO_IMAGE_TYPES.includes(file.type)) {
      setErrors((er) => ({ ...er, image: 'Use a PNG, JPG or WebP image.' }))
      return
    }
    if (file.size > HERO_IMAGE_MAX_BYTES) {
      setErrors((er) => ({ ...er, image: 'Image must be 2 MB or smaller.' }))
      return
    }
    // Uploaded to Cloudinary by the backend when the form is saved.
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = URL.createObjectURL(file)
    setValues((v) => ({ ...v, image: previewUrl.current ?? '', imageFile: file }))
    setErrors((er) => ({ ...er, image: undefined }))
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    setSaveError(null)
    const errs = validateHeroBanner(values)
    setErrors(errs)
    const firstInvalid = (['type', 'homePlacement', 'category', 'text', 'textAr', 'image'] as const).find((k) => errs[k])
    if (firstInvalid) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    const name = categoryOptions.find((o) => o.value === values.category)?.label ?? values.category
    setSaving(true)
    try {
      // Saved in MongoDB (image uploaded to Cloudinary) before anything is shown as done.
      if (row) await updateHeroBanner(row, values)
      else await createHeroBanner(values)
      commit(() => {}, row ? `Hero banner “${name}” updated.` : `Hero banner “${name}” added.`)
      onDone()
    } catch (err) {
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const fieldErrors: Partial<Record<keyof HeroBannerInput, string>> = {}
        for (const issue of err.issues) {
          if (issue.path === 'categoryId') fieldErrors.category = issue.message
          else if (issue.path === 'placement' || issue.path === 'kind') fieldErrors.type = issue.message
          else if (issue.path === 'image' || issue.file) fieldErrors.image = issue.file ? `${issue.file}: ${issue.message}` : issue.message
        }
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
      }
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key: keyof HeroBannerInput) =>
    errors[key] ? (
      <span id={`hero-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const invalid = (key: keyof HeroBannerInput) => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `hero-${key}-error` : undefined,
  })
  const required = <span className="adm-required" aria-hidden="true">*</span>

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      {saveError && (
        <div className="adm-form-errors" role="alert" style={{ marginBottom: 16 }}>
          {saveError}
        </div>
      )}
      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <div className="adm-form-grid">
        <label className="adm-field adm-field--full">
          <span className="adm-label">Banner Type {required}</span>
          <select
            className="adm-select"
            name="type"
            value={values.type}
            data-autofocus
            onChange={(e) => chooseType(e.target.value as HeroBannerInput['type'])}
            {...invalid('type')}
          >
            <option value="" disabled>
              Select a type
            </option>
            {HERO_BANNER_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {fieldError('type')}
        </label>

        {values.type === 'Home' && (
          <label className="adm-field adm-field--full">
            <span className="adm-label">Home Placement {required}</span>
            <select
              className="adm-select"
              name="homePlacement"
              value={values.homePlacement}
              onChange={(e) => set('homePlacement', e.target.value as HeroBannerInput['homePlacement'])}
              {...invalid('homePlacement')}
            >
              <option value="" disabled>
                Select a section
              </option>
              {HOME_PLACEMENTS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {fieldError('homePlacement') ?? <span className="adm-hint">The Home page section this banner appears in.</span>}
          </label>
        )}

        <label className="adm-field adm-field--full">
          <span className="adm-label">Categories {required}</span>
          <select
            className="adm-select"
            name="category"
            value={values.category}
            onChange={(e) => set('category', e.target.value)}
            {...invalid('category')}
          >
            <option value="" disabled>
              Select a category
            </option>
            {(['Jerseys', 'Shoes'] as const).map((group) => (
              <optgroup key={group} label={group}>
                {categoryOptions
                  .filter((o) => o.type === group)
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {/* The ID tells apart categories that share a name. */}
                      {`${o.label} (${o.value})${o.active ? '' : ' — inactive'}`}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {fieldError('category') ?? (
            <span className="adm-hint">The category’s name is shown on the banner, and clicking it opens the category’s page.</span>
          )}
        </label>

        <label className="adm-field adm-field--full">
          <span className="adm-label">Banner Text (English)</span>
          <textarea
            className="adm-textarea"
            name="text"
            rows={2}
            value={values.text}
            maxLength={HERO_TEXT_MAX}
            placeholder="Text shown inside the banner, under the name"
            onChange={(e) => set('text', e.target.value)}
            {...invalid('text')}
          />
          {fieldError('text')}
        </label>

        <label className="adm-field adm-field--full">
          <span className="adm-label">Banner Text (Arabic)</span>
          <textarea
            className="adm-textarea"
            name="textAr"
            dir="rtl"
            lang="ar"
            rows={2}
            value={values.textAr}
            maxLength={HERO_TEXT_MAX}
            placeholder="النص الظاهر داخل البانر، أسفل الاسم"
            onChange={(e) => set('textAr', e.target.value)}
            {...invalid('textAr')}
          />
          {fieldError('textAr')}
        </label>

        <div className="adm-field adm-field--full">
          <span className="adm-label" id="hero-image-label">
            Banner Image {required}
          </span>
          <div className="adm-hero-image-preview">
            {values.image ? (
              <img src={values.image} alt="Selected banner image preview" />
            ) : (
              <ImagePlus size={24} aria-hidden="true" />
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="adm-btn adm-btn--sm">
              <Upload size={14} aria-hidden="true" /> {values.image ? 'Replace image' : 'Choose image'}
              <input
                type="file"
                name="image"
                accept={HERO_IMAGE_TYPES.join(',')}
                onChange={onImage}
                className="adm-sr-only"
                aria-labelledby="hero-image-label"
              />
            </label>
            <span className="adm-hint">PNG, JPG or WebP, up to 2 MB. Stored in Cloudinary when you save.</span>
          </div>
          {fieldError('image')}
        </div>
      </div>
      </fieldset>
      <div className="adm-dialog__footer" style={{ margin: '20px -24px -20px' }}>
        <button type="button" className="adm-btn" onClick={onDone} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : row ? 'Save Hero Banner' : 'Add Hero Banner'}
        </button>
      </div>
    </form>
  )
}
