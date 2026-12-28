import { useState, type ImgHTMLAttributes } from 'react'
import { Image as ImageIcon, type LucideIcon } from 'lucide-react'
import { imageSrcSet, sizedImageUrl } from '../../utils/imageUrl'
import './ProductImage.css'

export interface ProductImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  /** The product's own image URL (from the backend); empty when it has none. */
  src: string | null | undefined
  /** Classes of the placeholder; defaults to `className`, so it takes the image's box. */
  placeholderClassName?: string
  iconSize?: number
  icon?: LucideIcon
  /** Width to request from Cloudinary (about twice the displayed CSS width). */
  requestWidth?: number
  /** Widths offered to the browser (with `sizes`), for images whose size follows the layout. */
  requestWidths?: readonly number[]
}

/**
 * A product photo, or one neutral placeholder (an icon on a plain background)
 * when the product has no image or its URL fails to load. Another product's
 * photo is never shown in its place.
 *
 * The URL that failed is remembered, so the error handler runs once per URL
 * and the placeholder can never trigger it again; a different URL is tried.
 */
export function ProductImage({
  src,
  alt = '',
  className,
  placeholderClassName,
  iconSize = 24,
  icon: Icon = ImageIcon,
  requestWidth,
  requestWidths,
  ...imgProps
}: ProductImageProps) {
  const url = typeof src === 'string' ? src.trim() : ''
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (!url || failedUrl === url) {
    const classes = ['product-image-placeholder', placeholderClassName ?? className].filter(Boolean).join(' ')
    return (
      <span
        className={classes}
        data-product-image-placeholder=""
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      >
        <Icon size={iconSize} strokeWidth={1} aria-hidden="true" focusable="false" />
      </span>
    )
  }

  const srcSet = requestWidths ? imageSrcSet(url, requestWidths) : undefined
  const sizedWidth = requestWidth ?? requestWidths?.[requestWidths.length - 1]
  // `srcSet` comes before `src`, so the browser does not fetch `src` first.
  return <img {...imgProps} srcSet={srcSet} src={sizedWidth ? sizedImageUrl(url, sizedWidth) : url} alt={alt} className={className} onError={() => setFailedUrl(url)} />
}
