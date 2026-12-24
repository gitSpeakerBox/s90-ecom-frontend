import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Clapperboard, ImagePlus, Pencil, Play, Plus, Trash, Upload, X } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { DataTable } from '../components/DataTable'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { SegmentedControl } from '../components/Filters'
import { Badge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { sortRows } from '../utils/table'
import type { Column, SortState } from '../utils/table'
import { useAdminData } from '../context/AdminDataContext'
import { usePagination } from '../hooks/usePagination'
import { ApiError, errorMessage } from '../../shared/api/client'
import type { ProductType } from '../../shared/types/product'
import { REELS_PER_PRODUCT_PAGE, type Reel } from '../../shared/types/reel'
import {
  REEL_ACCEPT,
  REEL_CATEGORIES,
  REEL_CATEGORY_LABEL,
  REEL_FILES_MAX,
  createAdminReel,
  deleteAdminReel,
  fileMediaType,
  fileProblem,
  listAdminReels,
  setAdminReelActive,
  shownOnProductPages,
  updateAdminReel,
} from '../services/reelAdminService'
import './ReelsPage.css'

type CategoryFilter = ProductType | 'all'

const categoryName = (r: Reel) => (r.category ? REEL_CATEGORY_LABEL[r.category] : 'No category')
const mediaName = (r: Reel) => `${categoryName(r)} ${r.media.type === 'video' ? 'video' : 'image'}`
const addedOn = (r: Reel) => (r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

/**
 * Admin › Reels Management: images and videos by product category. An item
 * under Jerseys is shown on every jersey product page (Shoes, Clothes alike):
 * the newest active items of the category, one row of six.
 */
export function ReelsPage() {
  const { notify } = useAdminData()
  const [reels, setReels] = useState<Reel[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<CategoryFilter>('all')
  const [form, setForm] = useState<{ open: boolean; row: Reel | null }>({ open: false, row: null })
  const [formBusy, setFormBusy] = useState(false)
  const [confirm, setConfirm] = useState<Reel | null>(null)
  const [sort, setSort] = useState<SortState | null>(null)

  const reload = useCallback(async () => {
    try {
      setReels(await listAdminReels())
      setLoadError(null)
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // First load (MongoDB through the admin API).
  useEffect(() => {
    let cancelled = false
    listAdminReels()
      .then((list) => {
        if (!cancelled) setReels(list)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  /** Saved in MongoDB first; the notice only appears once the backend confirmed the change. */
  const run = async (action: () => Promise<void>, success: string, failure: string) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      await reload()
      notify(success)
    } catch (err) {
      notify(`${failure}: ${errorMessage(err)}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const shown = useMemo(() => shownOnProductPages(reels), [reels])

  const columns: Column<Reel>[] = [
    {
      key: 'image',
      header: 'Media',
      render: (r) => <ReelThumb reel={r} />,
    },
    {
      key: 'category',
      card: 'title',
      header: 'Category',
      render: (r) => (
        <span className="adm-reel-cat">
          <strong>{categoryName(r)}</strong>
          <span>{r.media.type === 'video' ? 'Video' : 'Image'}</span>
        </span>
      ),
      sortValue: (r) => categoryName(r),
    },
    {
      key: 'shown',
      header: 'Product pages',
      render: (r) =>
        shown.has(r.id) ? (
          <Badge tone="success">Shown</Badge>
        ) : !r.isActive ? (
          <Badge tone="neutral">Hidden</Badge>
        ) : !r.category ? (
          <Badge tone="warning">Choose a category</Badge>
        ) : (
          <span title={`Only the ${REELS_PER_PRODUCT_PAGE} newest active items of a category are shown.`}>
            <Badge tone="warning">Not in the newest {REELS_PER_PRODUCT_PAGE}</Badge>
          </span>
        ),
      sortValue: (r) => (shown.has(r.id) ? 0 : 1),
    },
    {
      key: 'added',
      header: 'Added',
      render: (r) => <span className="adm-reel-muted">{addedOn(r)}</span>,
      sortValue: (r) => r.createdAt ?? '',
    },
    {
      key: 'active',
      card: 'badge',
      header: 'Active',
      render: (r) => (
        <div className="adm-sub-status">
          <Toggle
            checked={r.isActive}
            disabled={busy}
            onChange={(v) =>
              void run(
                () => setAdminReelActive(r.id, v).then(() => undefined),
                v ? `${mediaName(r)} is active.` : `${mediaName(r)} is inactive — hidden from product pages.`,
                `Could not update the ${mediaName(r).toLowerCase()}`
              )
            }
            label={r.isActive ? `Deactivate ${mediaName(r)}` : `Activate ${mediaName(r)}`}
            hideLabel
            title={r.isActive ? 'Active — click to deactivate' : 'Inactive — click to activate'}
          />
          {r.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
        </div>
      ),
      sortValue: (r) => (r.isActive ? 0 : 1),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <span className="adm-row-actions">
          <button type="button" className="adm-icon-btn" title="Edit" aria-label={`Edit ${mediaName(r)} added ${addedOn(r)}`} onClick={() => setForm({ open: true, row: r })}>
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="adm-icon-btn adm-btn--danger"
            title="Delete"
            aria-label={`Delete ${mediaName(r)} added ${addedOn(r)}`}
            onClick={() => setConfirm(r)}
          >
            <Trash size={16} />
          </button>
        </span>
      ),
    },
  ]

  const filtered = filter === 'all' ? reels : reels.filter((r) => r.category === filter)
  // Newest first (as on the storefront) unless a column sort is chosen.
  const sorted = sort ? sortRows(filtered, columns, sort) : filtered
  const pagination = usePagination(sorted, filter)
  const countOf = (c: ProductType) => reels.filter((r) => r.category === c).length
  const closeForm = () => {
    if (!formBusy) setForm({ open: false, row: null })
  }

  return (
    <div className="adm-stack">
      <PageHeader
        title="Reels Management"
        subtitle={`Images and videos shown on product pages by category: Jerseys media on every jersey page, Shoes on every shoe page, Clothes on every clothes page. The ${REELS_PER_PRODUCT_PAGE} newest active items of a category are shown.`}
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setForm({ open: true, row: null })}>
            <Plus size={16} aria-hidden="true" /> Add Media
          </button>
        }
      />

      {loadError && (
        <div className="adm-form-errors" role="alert">
          Could not load media: {loadError}{' '}
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      )}

      <Card flush>
        <div className="adm-toolbar adm-reel-toolbar">
          <SegmentedControl<CategoryFilter>
            label="Category"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `All (${reels.length})` },
              ...REEL_CATEGORIES.map((c) => ({ value: c, label: `${REEL_CATEGORY_LABEL[c]} (${countOf(c)})` })),
            ]}
          />
        </div>
        <DataTable
          caption="Reels media"
          columns={columns}
          rows={pagination.pageItems}
          rowKey={(r) => r.id}
          sortState={sort}
          onSortChange={setSort}
          empty={
            <EmptyState
              icon={Clapperboard}
              title={loading ? 'Loading media…' : filter === 'all' ? 'No media yet' : `No ${REEL_CATEGORY_LABEL[filter]} media yet`}
              text={loading ? 'Loading from the server.' : 'Choose a category and upload images or videos to show them on its product pages.'}
            />
          }
        />
        <Pagination state={pagination} noun="items" showPageCount />
      </Card>

      <Dialog
        open={form.open}
        onClose={closeForm}
        title={form.row ? 'Edit Media' : 'Add Media'}
        subtitle={form.row ? `${mediaName(form.row)} · added ${addedOn(form.row)}` : 'Shown on every product page of the category'}
      >
        {form.open &&
          (form.row ? (
            <EditReelForm
              key={form.row.id}
              row={form.row}
              onBusy={setFormBusy}
              onSaved={(message) => {
                setForm({ open: false, row: null })
                void reload()
                notify(message)
              }}
              onCancel={closeForm}
            />
          ) : (
            <AddReelsForm
              defaultCategory={filter === 'all' ? '' : filter}
              onBusy={setFormBusy}
              onUploaded={() => void reload()}
              onDone={(message) => {
                setForm({ open: false, row: null })
                notify(message)
              }}
              onCancel={closeForm}
            />
          ))}
      </Dialog>

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        title="Delete media?"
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
                void run(() => deleteAdminReel(row.id), `${mediaName(row)} deleted.`, `Could not delete the ${mediaName(row).toLowerCase()}`)
              }}
            >
              Yes
            </button>
          </>
        }
      >
        {confirm && (
          <div className="adm-reel-confirm">
            <ReelThumb reel={confirm} />
            <p>
              Delete this <strong>{mediaName(confirm).toLowerCase()}</strong>? It is removed from {confirm.category ? `${categoryName(confirm)} product pages` : 'the list'} and its
              file is deleted from Cloudinary. Products are not changed.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  )
}

function ReelThumb({ reel }: { reel: Reel }) {
  const src = reel.media.type === 'video' ? reel.media.posterUrl : reel.media.url
  return (
    <span className="adm-reel-thumb">
      {src ? <img src={src} alt="" loading="lazy" /> : <Clapperboard size={18} aria-hidden="true" />}
      {reel.media.type === 'video' && (
        <span className="adm-reel-thumb__play" aria-label="Video">
          <Play size={12} fill="currentColor" aria-hidden="true" />
        </span>
      )}
    </span>
  )
}

/** Category dropdown (the product types). */
function CategorySelect({ value, onChange, error }: { value: ProductType | ''; onChange: (v: ProductType) => void; error?: string }) {
  return (
    <label className="adm-field">
      <span className="adm-label">
        Category{' '}
        <span className="adm-required" aria-hidden="true">
          *
        </span>
      </span>
      <select
        className="adm-select"
        name="category"
        value={value}
        data-autofocus
        onChange={(e) => onChange(e.target.value as ProductType)}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? 'reel-category-error' : undefined}
      >
        <option value="" disabled>
          Select a category
        </option>
        {REEL_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {REEL_CATEGORY_LABEL[c]}
          </option>
        ))}
      </select>
      {error ? (
        <span id="reel-category-error" className="adm-field-error" role="alert">
          {error}
        </span>
      ) : (
        <span className="adm-hint">{value ? `Shown on every ${REEL_CATEGORY_LABEL[value].toLowerCase()} product page.` : 'The product pages that show the media.'}</span>
      )}
    </label>
  )
}

const FILE_HINT = 'Images: JPG, PNG, WebP or AVIF up to 5 MB. Videos: MP4, WebM or MOV up to 50 MB. Vertical (9:16) suits the cards best. Stored in Cloudinary.'

interface ChosenFile {
  key: string
  file: File
  url: string
  type: 'image' | 'video'
  error?: string
}

/** Object URLs of local previews, revoked when no longer shown. */
function useObjectUrls() {
  const urls = useRef(new Set<string>())
  useEffect(() => {
    const set = urls.current
    return () => set.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  return {
    create: (file: File) => {
      const url = URL.createObjectURL(file)
      urls.current.add(url)
      return url
    },
    revoke: (url: string) => {
      URL.revokeObjectURL(url)
      urls.current.delete(url)
    },
  }
}

/** Add: a category and one or more images / videos (each saved as its own item, active right away). */
function AddReelsForm({
  defaultCategory,
  onBusy,
  onUploaded,
  onDone,
  onCancel,
}: {
  defaultCategory: ProductType | ''
  onBusy: (busy: boolean) => void
  onUploaded: () => void
  onDone: (message: string) => void
  onCancel: () => void
}) {
  const [category, setCategory] = useState<ProductType | ''>(defaultCategory)
  const [files, setFiles] = useState<ChosenFile[]>([])
  const [errors, setErrors] = useState<{ category?: string; media?: string }>({})
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const objectUrls = useObjectUrls()
  const keySeq = useRef(0)
  const uploading = progress !== null

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? [])
    e.target.value = '' // allow choosing the same files again
    if (!list.length) return
    const rejected: string[] = []
    const added: ChosenFile[] = []
    for (const file of list) {
      const problem = fileProblem(file)
      if (problem) {
        rejected.push(`${file.name}: ${problem}`)
        continue
      }
      if (files.length + added.length >= REEL_FILES_MAX) {
        rejected.push(`${file.name}: choose at most ${REEL_FILES_MAX} files at a time.`)
        continue
      }
      keySeq.current += 1
      added.push({ key: `f${keySeq.current}`, file, url: objectUrls.create(file), type: fileMediaType(file) ?? 'image' })
    }
    setFiles((prev) => [...prev, ...added])
    setErrors((er) => ({ ...er, media: rejected.length ? rejected.join(' ') : undefined }))
  }

  const remove = (key: string) => {
    setFiles((prev) => {
      const gone = prev.find((f) => f.key === key)
      if (gone) objectUrls.revoke(gone.url)
      return prev.filter((f) => f.key !== key)
    })
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (uploading) return
    setSaveError(null)
    const errs = { category: category ? undefined : 'Choose a category.', media: files.length ? undefined : 'Add at least one image or video.' }
    setErrors(errs)
    if (!category || !files.length) {
      e.currentTarget.querySelector<HTMLElement>(errs.category ? '[name="category"]' : '[name="media"]')?.focus()
      return
    }
    // One request per file (uploaded one after another): a failed file can be retried without re-uploading the others.
    const queue = files
    onBusy(true)
    setProgress({ done: 0, total: queue.length })
    const failed: ChosenFile[] = []
    for (const [i, item] of queue.entries()) {
      try {
        await createAdminReel(category, item.file)
        objectUrls.revoke(item.url)
      } catch (err) {
        const issue = err instanceof ApiError ? err.issues.find((x) => x.message)?.message : undefined
        failed.push({ ...item, error: issue ?? errorMessage(err) })
      }
      setProgress({ done: i + 1, total: queue.length })
    }
    setProgress(null)
    onBusy(false)
    const added = queue.length - failed.length
    if (added > 0) onUploaded()
    if (!failed.length) {
      onDone(`${added} ${added === 1 ? 'item' : 'items'} added to ${REEL_CATEGORY_LABEL[category]}.`)
      return
    }
    setFiles(failed)
    setSaveError(
      added > 0
        ? `${added} of ${queue.length} uploaded. The ${failed.length === 1 ? 'file below was' : `${failed.length} files below were`} not saved — try again or remove ${failed.length === 1 ? 'it' : 'them'}.`
        : 'Nothing was uploaded. See the files below and try again.'
    )
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      {saveError && (
        <div className="adm-form-errors" role="alert" style={{ marginBottom: 16 }}>
          {saveError}
        </div>
      )}
      <fieldset disabled={uploading} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="adm-form-grid">
          <CategorySelect
            value={category}
            error={errors.category}
            onChange={(v) => {
              setCategory(v)
              setErrors((er) => ({ ...er, category: undefined }))
            }}
          />

          <div className="adm-field adm-field--full">
            <span className="adm-label" id="reel-media-label">
              Images or videos{' '}
              <span className="adm-required" aria-hidden="true">
                *
              </span>
              {files.length > 0 && <span className="adm-reel-count"> · {files.length} selected</span>}
            </span>
            {files.length > 0 && (
              <ul className="adm-reel-files" aria-labelledby="reel-media-label">
                {files.map((f) => (
                  <li key={f.key} className={`adm-reel-file${f.error ? ' has-error' : ''}`}>
                    <span className="adm-reel-file__media">
                      {f.type === 'video' ? <video src={f.url} muted playsInline preload="metadata" aria-hidden="true" /> : <img src={f.url} alt="" />}
                      {f.type === 'video' && (
                        <span className="adm-reel-thumb__play" aria-hidden="true">
                          <Play size={12} fill="currentColor" />
                        </span>
                      )}
                      <button type="button" className="adm-reel-file__remove" onClick={() => remove(f.key)} aria-label={`Remove ${f.file.name}`}>
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                    <span className="adm-reel-file__name" title={f.file.name}>
                      {f.file.name}
                    </span>
                    {f.error && <span className="adm-reel-file__error">{f.error}</span>}
                  </li>
                ))}
              </ul>
            )}
            <label className={`adm-reel-drop${errors.media ? ' has-error' : ''}`}>
              {files.length ? <Upload size={18} aria-hidden="true" /> : <ImagePlus size={22} aria-hidden="true" />}
              <span>{files.length ? 'Add more files' : 'Choose images or videos'}</span>
              <span className="adm-hint">You can select several files at once.</span>
              <input
                type="file"
                name="media"
                multiple
                accept={REEL_ACCEPT}
                onChange={onFiles}
                className="adm-sr-only"
                aria-labelledby="reel-media-label"
                aria-invalid={Boolean(errors.media) || undefined}
                aria-describedby={errors.media ? 'reel-media-error' : 'reel-media-hint'}
              />
            </label>
            {errors.media ? (
              <span id="reel-media-error" className="adm-field-error" role="alert">
                {errors.media}
              </span>
            ) : (
              <span id="reel-media-hint" className="adm-hint">
                {FILE_HINT}
              </span>
            )}
          </div>
        </div>
      </fieldset>
      <div className="adm-dialog__footer" style={{ margin: '20px -24px -20px' }}>
        <button type="button" className="adm-btn" onClick={onCancel} disabled={uploading}>
          Cancel
        </button>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={uploading} aria-busy={uploading}>
          {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : files.length > 1 ? `Upload ${files.length} files` : 'Upload'}
        </button>
      </div>
    </form>
  )
}

/** Edit: move to another category and/or replace the file. */
function EditReelForm({ row, onBusy, onSaved, onCancel }: { row: Reel; onBusy: (busy: boolean) => void; onSaved: (message: string) => void; onCancel: () => void }) {
  const [category, setCategory] = useState<ProductType | ''>(row.category ?? '')
  const [replacement, setReplacement] = useState<{ file: File; url: string; type: 'image' | 'video' } | null>(null)
  const [errors, setErrors] = useState<{ category?: string; media?: string }>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const objectUrls = useObjectUrls()

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = fileProblem(file)
    if (problem) {
      setErrors((er) => ({ ...er, media: problem }))
      return
    }
    if (replacement) objectUrls.revoke(replacement.url)
    setReplacement({ file, url: objectUrls.create(file), type: fileMediaType(file) ?? 'image' })
    setErrors((er) => ({ ...er, media: undefined }))
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    setSaveError(null)
    if (!category) {
      setErrors((er) => ({ ...er, category: 'Choose a category.' }))
      e.currentTarget.querySelector<HTMLElement>('[name="category"]')?.focus()
      return
    }
    setSaving(true)
    onBusy(true)
    try {
      await updateAdminReel(row.id, category, replacement?.file)
      onBusy(false)
      onSaved(`${REEL_CATEGORY_LABEL[category]} ${(replacement?.type ?? row.media.type) === 'video' ? 'video' : 'image'} updated.`)
    } catch (err) {
      onBusy(false)
      setSaveError(errorMessage(err))
      if (err instanceof ApiError) {
        const media = err.issues.find((x) => x.path === 'media' || x.file)
        const cat = err.issues.find((x) => x.path === 'category')
        setErrors({ media: media?.message, category: cat?.message })
      }
    } finally {
      setSaving(false)
    }
  }

  const previewType = replacement?.type ?? row.media.type
  const previewUrl = replacement?.url ?? row.media.url

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      {saveError && (
        <div className="adm-form-errors" role="alert" style={{ marginBottom: 16 }}>
          {saveError}
        </div>
      )}
      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="adm-form-grid">
          <CategorySelect
            value={category}
            error={errors.category}
            onChange={(v) => {
              setCategory(v)
              setErrors((er) => ({ ...er, category: undefined }))
            }}
          />
          <div className="adm-field adm-field--full">
            <span className="adm-label" id="reel-media-label">
              Image or video
            </span>
            <div className="adm-reel-preview">
              {previewType === 'video' ? (
                <video src={previewUrl} poster={replacement ? undefined : row.media.posterUrl} controls muted playsInline preload="metadata" />
              ) : (
                <img src={previewUrl} alt="Media preview" />
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="adm-btn adm-btn--sm">
                <Upload size={14} aria-hidden="true" /> Replace file
                <input
                  type="file"
                  name="media"
                  accept={REEL_ACCEPT}
                  onChange={onFile}
                  className="adm-sr-only"
                  aria-labelledby="reel-media-label"
                  aria-invalid={Boolean(errors.media) || undefined}
                  aria-describedby={errors.media ? 'reel-media-error' : undefined}
                />
              </label>
              {replacement && (
                <button
                  type="button"
                  className="adm-btn adm-btn--sm"
                  onClick={() => {
                    objectUrls.revoke(replacement.url)
                    setReplacement(null)
                  }}
                >
                  Keep current file
                </button>
              )}
            </div>
            {errors.media ? (
              <span id="reel-media-error" className="adm-field-error" role="alert">
                {errors.media}
              </span>
            ) : (
              <span className="adm-hint">{replacement ? `New file: ${replacement.file.name}. The current file is deleted from Cloudinary when you save.` : FILE_HINT}</span>
            )}
          </div>
        </div>
      </fieldset>
      <div className="adm-dialog__footer" style={{ margin: '20px -24px -20px' }}>
        <button type="button" className="adm-btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={saving} aria-busy={saving}>
          {saving ? (replacement?.type === 'video' ? 'Uploading video…' : 'Saving…') : 'Save'}
        </button>
      </div>
    </form>
  )
}
