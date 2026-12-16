import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { ProductCard } from '../../../../components/products/ProductCard'
import type { ProductPageController } from '../useProductPage'
import type { ProductType } from '../../../../../shared/types/product'

interface Props {
  related: ProductPageController['related']
  productType: ProductType | null
  catalogPath: string
}

/** "You may also like": related products from the API (hidden when there are none). */
export function RelatedProducts({ related, productType, catalogPath }: Props) {
  const { t } = useLocale()
  if (related.products.length === 0) return null
  return (
    <section
      className="you-may-also-like-section"
      aria-label={t('productDetail.youMayAlsoLike')}
      data-product-type={productType ?? undefined}
    >
      <div className="ymal-header">
        <h2 className="ymal-title">{t('productDetail.youMayAlsoLike')}</h2>
        <Link to={catalogPath} className="ymal-view-all">
          <span>{t('collections.viewAll').toUpperCase()}</span>
          <ArrowRight size={14} className="ymal-view-all-arrow" aria-hidden="true" />
        </Link>
      </div>
      <div className="ymal-products-grid">
        {related.products.map((p) => (
          <ProductCard
            key={p.id || p.slug}
            product={p}
            onNavigate={related.onNavigate}
          />
        ))}
      </div>
    </section>
  )
}
