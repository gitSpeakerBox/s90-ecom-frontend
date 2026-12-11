import { Link } from 'react-router-dom'
import { useLocale } from '../../../../context/LocaleContext'

/** Loading notice while the product is requested. */
export function ProductLoading() {
  const { t, language } = useLocale()
  return (
    <div className="product-placeholder-not-found" role="status" aria-live="polite">
      <p>
        {language === 'ar'
          ? t('common.loadingProduct', { defaultValue: 'جاري تحميل المنتج...' })
          : t('common.loadingProduct', { defaultValue: 'Loading product…' })}
      </p>
    </div>
  )
}

/** The product request failed: the reason and a retry button. */
export function ProductLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t, language } = useLocale()
  return (
    <div className="product-placeholder-not-found" role="alert">
      <h1>
        {language === 'ar'
          ? t('common.errorLoadingProduct', { defaultValue: 'تعذر تحميل المنتج' })
          : t('common.errorLoadingProduct', { defaultValue: 'Unable to load product' })}
      </h1>
      <p>{message}</p>
      <button
        type="button"
        className="product-placeholder-back-btn"
        onClick={onRetry}
      >
        {language === 'ar'
          ? t('common.retry', { defaultValue: 'إعادة المحاولة' })
          : t('common.retry', { defaultValue: 'Try again' })}
      </button>
    </div>
  )
}

/** No product with this slug (or it is not available in the store). */
export function ProductNotFound() {
  const { t } = useLocale()
  return (
    <div className="product-placeholder-not-found">
      <h1>{t('common.productNotFound')}</h1>
      <p>{t('common.productNotFoundDesc')}</p>
      <Link to="/jerseys" className="product-placeholder-back-btn">
        {t('common.exploreJerseys')}
      </Link>
    </div>
  )
}
