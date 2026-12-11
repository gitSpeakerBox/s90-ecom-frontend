import { useState, type ImgHTMLAttributes } from 'react'
import { Image as ImageIcon, type LucideIcon } from 'lucide-react'
import './ProductImage.css'

export interface ProductImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  /** The product's own image URL (from the backend); empty when it has none. */
  src: string | null | undefined
  /** Classes of the placeholder; defaults to `className`, so it takes the image's box. */
  placeholderClassName?: string
  iconSize?: number
  icon?: LucideIcon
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

  return <img {...imgProps} src={url} alt={alt} className={className} onError={() => setFailedUrl(url)} />
}
