/**
 * Page metadata in <head>: title, description, canonical URL, robots,
 * Open Graph / Twitter tags and one JSON-LD block.
 *
 * The defaults are the tags written in index.html (read once, when this module
 * loads), so a page that sets nothing — or the next page after it — shows
 * exactly what index.html declares. The canonical URL is built from the address
 * the site is served on (window.location.origin): no domain is hard-coded.
 */

export interface PageMetaInput {
  /** Full document title. Leave out to keep the index.html title. */
  title?: string
  /** Leave out to keep the index.html description. */
  description?: string
  /** Path (and optional query) of the canonical URL, e.g. "/product/x". Leave out for no canonical tag. */
  canonicalPath?: string
  /** Keeps the page out of search results (robots noindex). Also removes the canonical tag. */
  noindex?: boolean
  /** Absolute https image URL for link previews. */
  image?: string
  /** Open Graph type ("website" unless given). */
  type?: 'website' | 'product'
  /** Structured data (schema.org) written as application/ld+json. */
  jsonLd?: Record<string, unknown> | null
}

const JSON_LD_ID = 'page-jsonld'

type MetaKey = { attr: 'name' | 'property'; key: string }
const DESCRIPTION: MetaKey = { attr: 'name', key: 'description' }
const ROBOTS: MetaKey = { attr: 'name', key: 'robots' }
const OG_TITLE: MetaKey = { attr: 'property', key: 'og:title' }
const OG_DESCRIPTION: MetaKey = { attr: 'property', key: 'og:description' }
const OG_TYPE: MetaKey = { attr: 'property', key: 'og:type' }
const OG_URL: MetaKey = { attr: 'property', key: 'og:url' }
const OG_IMAGE: MetaKey = { attr: 'property', key: 'og:image' }
const TW_CARD: MetaKey = { attr: 'name', key: 'twitter:card' }
const TW_TITLE: MetaKey = { attr: 'name', key: 'twitter:title' }
const TW_DESCRIPTION: MetaKey = { attr: 'name', key: 'twitter:description' }
const TW_IMAGE: MetaKey = { attr: 'name', key: 'twitter:image' }

const hasDom = typeof document !== 'undefined'
const findMeta = ({ attr, key }: MetaKey) =>
  hasDom ? document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`) : null

/** index.html values (null = the tag is not in index.html). */
const DEFAULTS = {
  title: hasDom ? document.title : '',
  description: findMeta(DESCRIPTION)?.content ?? null,
  ogTitle: findMeta(OG_TITLE)?.content ?? null,
  ogDescription: findMeta(OG_DESCRIPTION)?.content ?? null,
  ogType: findMeta(OG_TYPE)?.content ?? null,
}

/** Sets a meta tag's content, creating it when missing; `null` removes the tag. */
function setMeta(meta: MetaKey, content: string | null): void {
  if (!hasDom) return
  let el = findMeta(meta)
  if (content === null) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(meta.attr, meta.key)
    document.head.appendChild(el)
  }
  el.content = content
}

function setCanonical(href: string | null): void {
  if (!hasDom) return
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (href === null) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

function setJsonLd(data: Record<string, unknown> | null): void {
  if (!hasDom) return
  let el = document.getElementById(JSON_LD_ID) as HTMLScriptElement | null
  if (!data) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('script')
    el.id = JSON_LD_ID
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  // "<" escaped so text in product data can never close the script element.
  el.textContent = JSON.stringify(data).replace(/</g, '\\u003c')
}

/** Absolute URL on the current origin. */
export function absoluteUrl(path: string): string {
  return hasDom ? new URL(path, window.location.origin).href : path
}

/** Shortens text for a meta description: whitespace collapsed, at most `max` characters, cut at a word. */
export function metaDescription(text: string | undefined | null, max = 160): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`
}

/** Writes the page's metadata (anything not given falls back to index.html). */
export function applyPageMeta(input: PageMetaInput): void {
  if (!hasDom) return
  const title = input.title ?? DEFAULTS.title
  const description = input.description ?? DEFAULTS.description
  const canonical = !input.noindex && input.canonicalPath ? absoluteUrl(input.canonicalPath) : null
  const image = input.image && /^https:\/\//i.test(input.image) ? input.image : null

  document.title = title
  setMeta(DESCRIPTION, description)
  setMeta(ROBOTS, input.noindex ? 'noindex' : null)
  setCanonical(canonical)

  setMeta(OG_TITLE, input.title ?? DEFAULTS.ogTitle)
  setMeta(OG_DESCRIPTION, input.description ?? DEFAULTS.ogDescription)
  setMeta(OG_TYPE, input.type ?? DEFAULTS.ogType)
  setMeta(OG_URL, canonical)
  setMeta(OG_IMAGE, image)

  setMeta(TW_CARD, image ? 'summary_large_image' : 'summary')
  setMeta(TW_TITLE, title)
  setMeta(TW_DESCRIPTION, description)
  setMeta(TW_IMAGE, image)

  setJsonLd(input.noindex ? null : input.jsonLd ?? null)
}

/** Back to exactly what index.html declares. */
export function resetPageMeta(): void {
  applyPageMeta({})
}
