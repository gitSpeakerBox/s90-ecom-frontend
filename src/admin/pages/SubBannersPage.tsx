import { sizedImageUrl } from '../../shared/utils/imageUrl'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ImagePlus, Images, Pencil, Plus, Trash, Upload } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { DataTable } from '../components/DataTable'
import { sortRows } from '../utils/table'
import type { Column, SortState } from '../utils/table'
import { newestFirst } from '../../shared/utils/createdAt'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { Badge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { useAdminData } from '../context/AdminDataContext'
import { ApiError, errorMessage } from '../../shared/api/client'
import { usePagination } from '../hooks/usePagination'
import {
  SUB_BANNER_SECTIONS,
  createSubBanner,
  deleteSubBanner,
  listSubBanners,
  setSubBannerActive,
  subBannerValues,
  subCategoryMatches,
  subCategoryOptions,
  subSectionLabel,
  updateSubBanner,
  validateSubBanner,
} from '../services/bannerAdminService'
import type { SubBannerInput, SubBannerView } from '../services/bannerAdminService'
import './SubBannersPage.css'

export function SubBannersPage() {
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
  const [form, setForm] = useState<{ open: boolean; row: SubBannerView | null }>({ open: false, row: null })
  const [confirm, setConfirm] = useState<SubBannerView | null>(null)

  const [sort, setSort] = useState<SortState | null>(null)
  const rows = listSubBanners()

  const columns: Column<SubBannerView>[] = [
    {
      key: 'image',
      header: 'Image',
      render: (r) => (
        <span className="adm-sub-thumb">
          <img src={sizedImageUrl(r.image, 400)} alt={r.name} loading="lazy" />
        </span>
      ),
    },
    {
      key: 'type',
      card: 'title',
      header: 'Section',
      render: (r) => <Badge tone="neutral">{subSectionLabel(r.placement)}</Badge>,
      sortValue: (r) => subSectionLabel(r.placement),
    },
    {
      key: 'active',
      card: 'badge',
      header: 'Active',
      render: (r) => (
        <div className="adm-sub-status">
          <Toggle
            checked={r.active}
            disabled={busy}
            onChange={(v) =>
              void run(() => setSubBannerActive(r, v), v ? `“${r.name}” unblocked — shown on the storefront.` : `“${r.name}” blocked — hidden from the storefront.`, `Could not update “${r.name}”`)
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
  const sorted = sort ? sortRows(rows, columns, sort) : newestFirst(rows, (r) => r.record.item.createdAt)
  const pagination = usePagination(sorted, '')

  return (
    <div className="adm-stack">
      <PageHeader
        title="Sub Banners"
        subtitle="Category banners in the Home page Jerseys, Shoes and Clothes sections and on the Jerseys, Shoes and Clothes pages."
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setForm({ open: true, row: null })}>
            <Plus size={16} aria-hidden="true" /> Add Sub Banner
          </button>
        }
      />

      <Card flush>
        <DataTable
          caption="Sub banners"
          columns={columns}
          rows={pagination.pageItems}
          rowKey={(r) => r.key}
          sortState={sort}
          onSortChange={setSort}
          empty={<EmptyState icon={Images} title="No sub banners" text="Add a sub banner to show it on the storefront." />}
        />
        <Pagination state={pagination} noun="banners" showPageCount />
      </Card>

      <Dialog
        open={form.open}
        onClose={() => setForm({ open: false, row: null })}
        title={form.row ? 'Edit Sub Banner' : 'Add Sub Banner'}
        subtitle={form.row ? form.row.name : 'Shown in its section while active'}
      >
        {form.open && (
          <SubBannerForm key={form.row?.key ?? 'new'} row={form.row} onDone={() => setForm({ open: false, row: null })} />
        )}
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        title="Delete sub banner?"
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
                void run(() => deleteSubBanner(row), `Sub banner “${name}” deleted.`, `Could not delete “${name}”`)
              }}
            >
              Yes
            </button>
          </>
        }
      >
        {confirm && (
          <p style={{ fontSize: 14, color: 'var(--adm-text-2)' }}>
            Delete the {subSectionLabel(confirm.placement)} banner{' '}
            <strong style={{ color: 'var(--adm-text)' }}>“{confirm.name}”</strong>? It will be removed from the storefront.
          </p>
        )}
      </Dialog>
    </div>
  )
}

const SUB_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const SUB_IMAGE_MAX_BYTES = 2 * 1024 * 1024

/**
 * Add / Edit Sub Banner form: Section, Category (only the section's product type), Image.
 * The storefront shows the category's name on the banner.
 */
function SubBannerForm({ row, onDone }: { row: SubBannerView | null; onDone: () => void }) {
  const { commit } = useAdminData()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const previewUrl = useRef<string | null>(null)
  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
  }, [])
  const [values, setValues] = useState<SubBannerInput>(() =>
    row ? subBannerValues(row) : { placement: '', category: '', image: '' }
  )
  const [errors, setErrors] = useState<Partial<Record<keyof SubBannerInput, string>>>({})
  /** Only the selected section's categories (Jerseys, Shoes or Clothes). */
  const categoryOptions = subCategoryOptions(values.placement)
  const set = <K extends keyof SubBannerInput>(key: K, value: SubBannerInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  /** Changing the section keeps the category only if it belongs to the new section's product type (the image is kept). */
  const chooseSection = (placement: SubBannerInput['placement']) => {
    setValues((v) => ({ ...v, placement, category: subCategoryMatches(placement, v.category) ? v.category : '' }))
    setErrors((e) => ({ ...e, placement: undefined, category: undefined }))
  }

  const onImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow choosing the same file again after replacing
    if (!file) return
    if (!SUB_IMAGE_TYPES.includes(file.type)) {
      setErrors((er) => ({ ...er, image: 'Use a PNG, JPG or WebP image.' }))
      return
    }
    if (file.size > SUB_IMAGE_MAX_BYTES) {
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
    const errs = validateSubBanner(values)
    setErrors(errs)
    const firstInvalid = (['placement', 'category', 'image'] as const).find((k) => errs[k])
    if (firstInvalid) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    const name = categoryOptions.find((o) => o.value === values.category)?.label ?? values.category
    setSaving(true)
    try {
      // Saved in MongoDB (image uploaded to Cloudinary) before anything is shown as done.
      if (row) await updateSubBanner(row, values)
      else await createSubBanner(values)
      commit(() => {}, row ? `Sub banner “${name}” updated.` : `Sub banner “${name}” added.`)
      onDone()
    } catch (err) {
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const fieldErrors: Partial<Record<keyof SubBannerInput, string>> = {}
        for (const issue of err.issues) {
          if (issue.path === 'categoryId') fieldErrors.category = issue.message
          else if (issue.path === 'placement' || issue.path === 'kind') fieldErrors.placement = issue.message
          else if (issue.path === 'image' || issue.file) fieldErrors.image = issue.file ? `${issue.file}: ${issue.message}` : issue.message
        }
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
      }
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (key: keyof SubBannerInput) =>
    errors[key] ? (
      <span id={`sub-${key}-error`} className="adm-field-error" role="alert">
        {errors[key]}
      </span>
    ) : null
  const invalid = (key: keyof SubBannerInput) => ({
    'aria-invalid': Boolean(errors[key]) || undefined,
    'aria-describedby': errors[key] ? `sub-${key}-error` : undefined,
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
          <span className="adm-label">Section {required}</span>
          <select
            className="adm-select"
            name="placement"
            value={values.placement}
            data-autofocus
            onChange={(e) => chooseSection(e.target.value as SubBannerInput['placement'])}
            {...invalid('placement')}
          >
            <option value="" disabled>
              Select a section
            </option>
            {SUB_BANNER_SECTIONS.map((o) => (
              <option key={o.placement} value={o.placement}>
                {o.label}
              </option>
            ))}
          </select>
          {fieldError('placement') ?? <span className="adm-hint">Where the banner appears. Home sections are the category rows of the Home page.</span>}
        </label>

        <label className="adm-field adm-field--full">
          <span className="adm-label">Select Category {required}</span>
          <select
            className="adm-select"
            name="category"
            value={values.category}
            disabled={!values.placement}
            onChange={(e) => set('category', e.target.value)}
            {...invalid('category')}
          >
            <option value="" disabled>
              {!values.placement ? 'Choose a section first' : categoryOptions.length ? 'Select a category' : 'No categories of this type yet'}
            </option>
            {/* A saved category that no longer matches the section stays visible, so editing never changes it silently. */}
            {values.category && !categoryOptions.some((o) => o.value === values.category) && (
              <option value={values.category}>{`${values.category} — not in this section`}</option>
            )}
            {categoryOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {/* The slug tells apart categories that share a name. */}
                {`${o.label} (${o.value})${o.active ? '' : ' — inactive'}`}
              </option>
            ))}
          </select>
          {fieldError('category') ?? (
            <span className="adm-hint">
              {values.placement && !categoryOptions.length
                ? 'Add a category of this product type in Admin › Categories first.'
                : 'The category’s name is shown on the banner, and clicking it opens the category’s page.'}
            </span>
          )}
        </label>

        <div className="adm-field adm-field--full">
          <span className="adm-label" id="sub-image-label">
            Image {required}
          </span>
          <div className="adm-sub-image-preview">
            {values.image ? <img src={values.image} alt="Selected banner image preview" /> : <ImagePlus size={24} aria-hidden="true" />}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="adm-btn adm-btn--sm">
              <Upload size={14} aria-hidden="true" /> {values.image ? 'Replace image' : 'Choose image'}
              <input
                type="file"
                name="image"
                accept={SUB_IMAGE_TYPES.join(',')}
                onChange={onImage}
                className="adm-sr-only"
                aria-labelledby="sub-image-label"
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
          {saving ? 'Saving…' : row ? 'Save Sub Banner' : 'Add Sub Banner'}
        </button>
      </div>
    </form>
  )
}
