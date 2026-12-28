/**
 * Cloudinary delivery URLs sized for where an image is shown. Display only:
 * stored URLs are never changed. Other URLs (local files, previews, URLs with a
 * transformation of their own) are returned as they are.
 */

/** Cloudinary image upload: [1] prefix, [2] the backend's own sizing (if any), [3] version / public ID. */
const CLOUDINARY_IMAGE = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(f_auto,q_auto,c_limit,w_\d+\/)?(.+)$/
const TRANSFORMATION_SEGMENT = /^[a-z]{1,3}_[^/]*\//

export function sizedImageUrl(url: string, width: number): string {
  const match = CLOUDINARY_IMAGE.exec(url)
  if (!match) return url
  const [, prefix, sized, rest] = match
  if (!sized && TRANSFORMATION_SEGMENT.test(rest)) return url
  return `${prefix}f_auto,q_auto,c_limit,w_${width}/${rest}`
}

/** `srcSet` of several widths; undefined when the URL cannot be sized. */
export function imageSrcSet(url: string, widths: readonly number[]): string | undefined {
  if (sizedImageUrl(url, 1) === url) return undefined
  return widths.map((width) => `${sizedImageUrl(url, width)} ${width}w`).join(', ')
}

/** `src`, `srcSet` and `sizes` of a plain <img>. */
export function responsiveImage(url: string, widths: readonly number[], sizes: string) {
  const srcSet = imageSrcSet(url, widths)
  return srcSet ? { src: sizedImageUrl(url, widths[widths.length - 1]), srcSet, sizes } : { src: url }
}
