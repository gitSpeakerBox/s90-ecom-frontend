import { sizedImageUrl } from '../../shared/utils/imageUrl'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Ban, CircleAlert, CircleCheck, ExternalLink, Eye, ImageOff, LoaderCircle, Package, Pencil, Plus, Star, Trash } from 'lucide-react'
import { PRODUCT_TYPES } from '../../shared/types/product'
import type { Product, ProductType } from '../../shared/types/product'
import { errorMessage } from '../../shared/api/client'
import { PageHeader } from '../components/PageHeader'
import { Card } from '../components/Card'
import { Dialog } from '../components/Dialog'
import { ResultCount, SearchInput, SelectFilter } from '../components/Filters'
import { DataTable } from '../components/DataTable'
import { sortRows, stop } from '../utils/table'
import type { Column } from '../utils/table'
import { newestFirst } from '../../shared/utils/createdAt'
import { Pagination } from '../components/Pagination'
import { EmptyState } from '../components/EmptyState'
import { Badge, ProductStatusBadge } from '../components/StatusBadge'
import { Toggle } from '../components/Toggle'
import { ProductFormModal } from './ProductFormModal'
import { useAdminData } from '../context/AdminDataContext'
import { usePagination } from '../hooks/usePagination'
import {
  categoriesFor,
  deleteAdminProduct,
  isBlocked,
  listProducts,
  productTypeLabel,
  setAdminProductStatus,
} from '../services/productAdminService'
import { collectionProducts, getCollection } from '../services/collectionAdminService'
import { includesText, money, num } from '../utils/format'
import './ProductsPage.css'

export function ProductsPage() {
  const { productsLoading, productsError, refreshProducts, notify } = useAdminData()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [viewing, setViewing] = useState<Product | null>(null)
  const [editing, setEditing] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set())

  // No Collection dropdown; ?collection=<slug> still comes from the Categories page's product-count links.
  const collectionSlug = params.get('collection') ?? 'all'
  const collection = collectionSlug !== 'all' ? getCollection(collectionSlug) : undefined

  const all = listProducts()

  const categoryOptions = useMemo(() => {
    const cats =
      type === 'all'
        ? Array.from(new Set(PRODUCT_TYPES.flatMap((t) => categoriesFor(t)))).sort()
        : PRODUCT_TYPES.includes(type as ProductType)
          ? categoriesFor(type as ProductType)
          : []
    return [{ value: 'all', label: 'All categories' }, ...cats.map((c) => ({ value: c, label: c }))]
  }, [type])

  const columns: Column<Product>[] = [
    {
      key: 'name',
      card: 'title',
      header: 'Product',
      render: (p) => (
        <div className="adm-cell-media">
          {p.images[0] ? (
            <img src={sizedImageUrl(p.images[0], 120)} alt="" className="adm-thumb" loading="lazy" />
          ) : (
            <span className="adm-thumb adm-thumb--placeholder" aria-hidden="true">
              <ImageOff size={16} />
            </span>
          )}
          <div>
            <div className="adm-cell-primary">
              {p.name}
              {(p.isFeatured || p.featured) && (
                <Star size={12} fill="currentColor" style={{ marginLeft: 6, color: '#c98500', verticalAlign: '-1px' }} aria-label="Featured" />
              )}
            </div>
            <div className="adm-cell-secondary adm-mono">{p.sku}</div>
          </div>
        </div>
      ),
      sortValue: (p) => p.name,
    },
    {
      key: 'type',
      header: 'Type',
      render: (p) => <Badge tone="neutral">{productTypeLabel(p)}</Badge>,
      sortValue: (p) => p.productType,
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => (
        <div>
          <div>{p.category || '—'}</div>
          {p.brandOrTeam && <div className="adm-cell-secondary">{p.brandOrTeam}</div>}
        </div>
      ),
      sortValue: (p) => p.category,
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      nowrap: true,
      render: (p) => (
        <div>
          <div className="adm-num adm-cell-primary">{money(p.price)}</div>
          {p.originalPrice && p.originalPrice > p.price && (
            <div className="adm-cell-secondary adm-num" style={{ textDecoration: 'line-through' }}>
              {money(p.originalPrice)}
            </div>
          )}
        </div>
      ),
      sortValue: (p) => p.price,
    },
    {
      key: 'status',
      card: 'badge',
      header: 'Status',
      render: (p) => {
        const busy = busyIds.has(p.id)
        const blocked = isBlocked(p)
        const isActive = !blocked && p.status !== 'draft'
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Toggle
              checked={isActive}
              disabled={busy}
              onChange={(active) => void toggleBlocked(p, !active)}
              label={blocked ? `Unblock ${p.name}` : `Block ${p.name}`}
              hideLabel
              title={blocked ? 'Blocked — click to unblock' : p.status === 'draft' ? 'Draft — click to publish' : 'Active — click to block'}
            />
            <ProductStatusBadge blocked={blocked} status={p.status} />
          </div>
        )
      },
      sortValue: (p) => (isBlocked(p) ? 2 : p.status === 'draft' ? 1 : 0),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      align: 'right',
      render: (p) => (
        <span className="adm-row-actions">
          <button
            type="button"
            className="adm-icon-btn"
            aria-label={`View ${p.name}`}
            title="View"
            onClick={(e) => {
              stop(e)
              setViewing(p)
            }}
          >
            <Eye size={16} />
          </button>
          <button
            type="button"
            className="adm-icon-btn"
            aria-label={`Edit ${p.name}`}
            title="Edit"
            onClick={(e) => {
              stop(e)
              setEditing(p)
              setFormOpen(true)
            }}
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="adm-icon-btn adm-btn--danger"
            aria-label={`Delete ${p.name}`}
            title="Delete"
            onClick={(e) => {
              stop(e)
              setDeleteError(null)
              setConfirmDelete(p)
            }}
          >
            <Trash size={16} />
          </button>
        </span>
      ),
    },
  ]

  const filtered = (() => {
    const members = collection ? new Set(collectionProducts(collection).map((p) => p.id)) : null
    const rows = all.filter((p) => {
      if (type !== 'all' && p.productType !== type) return false
      if (category !== 'all' && p.category !== category && !(p.categories as string[]).includes(category)) return false
      if (status === 'active' && (isBlocked(p) || p.status === 'draft')) return false
      if (status === 'blocked' && !isBlocked(p)) return false
      if (status === 'draft' && p.status !== 'draft') return false
      if (members && !members.has(p.id)) return false
      return includesText([p.name, p.nameAr, p.sku, p.slug, p.brandOrTeam, p.team, p.category], query)
    })
    // Newest first (creation date) unless a column sort is chosen; sorted before paging.
    return sort ? sortRows(rows, columns, sort) : newestFirst(rows, (p) => p.createdAt)
  })()

  const pagination = usePagination(filtered, JSON.stringify([query, type, category, status, collectionSlug]))

  const blockedCount = all.filter(isBlocked).length
  const draftCount = all.filter((p) => p.status === 'draft').length
  const activeCount = all.length - blockedCount - draftCount

  async function toggleBlocked(p: Product, block: boolean) {
    if (busyIds.has(p.id)) return
    setBusyIds((prev) => new Set(prev).add(p.id))
    try {
      const updated = await setAdminProductStatus(p, block ? 'blocked' : 'active')
      await refreshProducts()
      setViewing((current) => (current?.id === p.id ? updated : current))
      notify(
        block
          ? `“${p.name}” blocked — hidden from the storefront and cannot be purchased.`
          : `“${p.name}” unblocked — visible and purchasable again.`,
        'success'
      )
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(p.id)
        return next
      })
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete || deleting) return
    setDeleting(true)
    setDeleteError(null)
    const target = confirmDelete
    try {
      await deleteAdminProduct(target)
      await refreshProducts()
      setConfirmDelete(null)
      setViewing((current) => (current?.id === target.id ? null : current))
      notify(`Product “${target.name}” deleted.`, 'success')
    } catch (err) {
      setDeleteError(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const setCollection = (slug: string) => {
    const next = new URLSearchParams(params)
    if (slug === 'all') next.delete('collection')
    else next.set('collection', slug)
    setParams(next, { replace: true })
  }

  const hasFilters = query || type !== 'all' || category !== 'all' || status !== 'all' || collection

  const subtitleParts = [`${num(all.length)} products`, `${num(activeCount)} active`, `${num(blockedCount)} blocked`]
  if (draftCount > 0) subtitleParts.push(`${num(draftCount)} draft`)

  return (
    <div className="adm-stack">
      <PageHeader
        title="Products"
        subtitle={productsLoading && all.length === 0 ? 'Loading products from database…' : subtitleParts.join(' · ')}
        actions={
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus size={16} aria-hidden="true" /> Add product
          </button>
        }
      />

      {productsError && (
        <div className="adm-form-errors" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CircleAlert size={16} aria-hidden="true" />
            {productsError}
          </span>
          <button
            type="button"
            className="adm-btn adm-btn--sm"
            onClick={() => void refreshProducts().catch(() => {})}
            disabled={productsLoading}
          >
            Retry
          </button>
        </div>
      )}

      <Card flush>
        <div className="adm-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, SKU, team or brand…" label="Search products" />
          <SelectFilter
            label="Product type"
            value={type}
            onChange={(v) => {
              setType(v)
              setCategory('all')
            }}
            options={[
              { value: 'all', label: 'All types' },
              { value: 'jersey', label: 'Jerseys' },
              { value: 'shoe', label: 'Shoes' },
              { value: 'clothes', label: 'Clothes' },
            ]}
          />
          <SelectFilter label="Category" value={category} onChange={setCategory} options={categoryOptions} />
          <SelectFilter
            label="Product status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Any status' },
              { value: 'active', label: `Active · ${activeCount}` },
              { value: 'blocked', label: `Blocked · ${blockedCount}` },
              ...(draftCount > 0 ? [{ value: 'draft', label: `Draft · ${draftCount}` }] : []),
            ]}
          />
          {hasFilters && (
            <button
              type="button"
              className="adm-btn adm-btn--sm adm-btn--ghost"
              onClick={() => {
                setQuery('')
                setType('all')
                setCategory('all')
                setStatus('all')
                setCollection('all')
              }}
            >
              Clear filters
            </button>
          )}
          <span className="adm-toolbar__spacer" />
          <ResultCount shown={filtered.length} total={all.length} noun="products" />
        </div>
        <DataTable
          caption="Products"
          columns={columns}
          rows={pagination.pageItems}
          rowKey={(p) => p.id}
          onRowClick={setViewing}
          sortState={sort}
          onSortChange={setSort}
          empty={
            productsLoading ? (
              <EmptyState icon={LoaderCircle} title="Loading products…" text="Fetching the live catalog from MongoDB." />
            ) : (
              <EmptyState
                icon={Package}
                title={all.length === 0 ? 'No products yet' : 'No products match these filters'}
                text={all.length === 0 ? 'Click “Add product” to create your first product.' : undefined}
              />
            )
          }
        />
        <Pagination state={pagination} noun="products" />
      </Card>

      <ProductDetailDrawer
        product={viewing}
        busy={viewing ? busyIds.has(viewing.id) : false}
        onClose={() => setViewing(null)}
        onToggleBlocked={(p, block) => void toggleBlocked(p, block)}
        onEdit={(p) => {
          setViewing(null)
          setEditing(p)
          setFormOpen(true)
        }}
        onDelete={(p) => {
          setViewing(null)
          setDeleteError(null)
          setConfirmDelete(p)
        }}
      />

      <ProductFormModal open={formOpen} product={editing} onClose={() => setFormOpen(false)} />

      <Dialog
        open={Boolean(confirmDelete)}
        onClose={() => {
          if (!deleting) setConfirmDelete(null)
        }}
        size="sm"
        title="Delete product?"
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setConfirmDelete(null)} disabled={deleting}>
              Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" /> Deleting…
                </>
              ) : (
                <>
                  <Trash size={15} aria-hidden="true" /> Delete
                </>
              )}
            </button>
          </>
        }
      >
        {confirmDelete && (
          <div style={{ display: 'grid', gap: 12 }}>
            {deleteError && (
              <div className="adm-form-errors" role="alert">
                {deleteError}
              </div>
            )}
            <p style={{ fontSize: 14, color: 'var(--adm-text-2)' }}>
              Delete <strong style={{ color: 'var(--adm-text)' }}>“{confirmDelete.name}”</strong>? It will be permanently
              removed from MongoDB, customer wishlists, and Cloudinary.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  )
}

function ProductDetailDrawer({
  product,
  busy,
  onClose,
  onEdit,
  onToggleBlocked,
  onDelete,
}: {
  product: Product | null
  busy: boolean
  onClose: () => void
  onEdit: (p: Product) => void
  onToggleBlocked: (p: Product, block: boolean) => void
  onDelete: (p: Product) => void
}) {
  const blocked = product ? isBlocked(product) : false
  const isDraft = product?.status === 'draft'
  return (
    <Dialog
      open={Boolean(product)}
      onClose={onClose}
      variant="drawer"
      title={product?.name ?? ''}
      subtitle={product ? `${productTypeLabel(product)} · ${product.sku}` : undefined}
      footer={
        product && (
          <>
            <button
              type="button"
              className="adm-btn adm-btn--danger"
              disabled={busy}
              onClick={() => onDelete(product)}
            >
              <Trash size={15} aria-hidden="true" /> Delete
            </button>
            {blocked || isDraft ? (
              <button
                type="button"
                className="adm-btn"
                disabled={busy}
                onClick={() => onToggleBlocked(product, false)}
              >
                <CircleCheck size={15} aria-hidden="true" /> {isDraft ? 'Publish product' : 'Unblock product'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="adm-btn adm-btn--danger"
                  disabled={busy}
                  onClick={() => onToggleBlocked(product, true)}
                >
                  <Ban size={15} aria-hidden="true" /> Block product
                </button>
                <Link to={`/product/${product.slug}`} className="adm-btn">
                  <ExternalLink size={15} aria-hidden="true" /> Open on storefront
                </Link>
              </>
            )}
            <button type="button" className="adm-btn adm-btn--primary" disabled={busy} onClick={() => onEdit(product)}>
              <Pencil size={15} aria-hidden="true" /> Edit
            </button>
          </>
        )
      }
    >
      {product && (
        <>
          <div className="adm-dialog-section">
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto' }}>
              {product.images.map((img) => (
                <img key={img} src={img} alt="" className="adm-image-preview adm-image-preview--square" style={{ maxWidth: 160 }} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
              <ProductStatusBadge blocked={blocked} status={product.status} />
              {product.badges.map((b) => (
                <Badge key={b} tone="neutral">
                  {b}
                </Badge>
              ))}
              {(product.isFeatured || product.featured) && <Badge tone="warning">Featured</Badge>}
            </div>
            {blocked && (
              <p className="adm-hint" style={{ marginTop: 10 }}>
                Hidden from the storefront: listings, collections, search, related products and its product URL.
                It cannot be added to carts; existing cart and wishlist entries are hidden until it is unblocked.
              </p>
            )}
          </div>
          <div className="adm-dialog-section">
            <h3 className="adm-dialog-section__title">Details</h3>
            <dl className="adm-detail-list">
              <dt>Price</dt>
              <dd className="adm-num">
                {money(product.price)}
                {product.originalPrice ? <span className="adm-muted"> · was {money(product.originalPrice)}</span> : null}
              </dd>
              <dt>Category</dt>
              <dd>{(product.categories as string[]).join(', ') || '—'}</dd>
              <dt>{product.productType === 'jersey' ? 'Team' : 'Brand' /* shoes and clothes have a brand */}</dt>
              <dd>{product.brandOrTeam || '—'}</dd>
              <dt>Colour</dt>
              <dd>{product.color || '—'}</dd>
              <dt>Fit</dt>
              <dd>{product.fit || '—'}</dd>
              <dt>Material</dt>
              <dd>
                {(product.productType === 'jersey'
                  ? product.material
                  : product.productType === 'shoe'
                    ? product.construction.upperMaterial
                    : product.material) || '—'}
              </dd>
              <dt>Rating</dt>
              <dd className="adm-num">
                {product.reviewCount ? `${product.rating.toFixed(2)} (${num(product.reviewCount)} reviews)` : 'No reviews'}
              </dd>
              <dt>Slug</dt>
              <dd className="adm-mono">{product.slug}</dd>
            </dl>
          </div>
          <div className="adm-dialog-section">
            <h3 className="adm-dialog-section__title">Sizes</h3>
            <div className="adm-checkbox-row">
              {product.variants.map((v) => (
                <Badge key={v.id} tone={v.inStock ? 'neutral' : 'danger'}>
                  {v.size}
                  {v.inStock ? '' : ' (unavailable)'}
                </Badge>
              ))}
            </div>
          </div>
          <div className="adm-dialog-section">
            <h3 className="adm-dialog-section__title">Description</h3>
            <p style={{ color: 'var(--adm-text-2)', fontSize: 13.5 }}>{product.description || '—'}</p>
          </div>
        </>
      )}
    </Dialog>
  )
}
