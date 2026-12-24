import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { fetchCategoryReels } from '../../../../services/reelService'
import type { ProductType } from '../../../../../shared/types/product'
import type { Reel } from '../../../../../shared/types/reel'
import './ProductReels.css'

/**
 * Product page media row (Admin › Reels Management): up to six active images
 * and videos uploaded for this product's category (its product type), in one
 * row on desktop and scrolled sideways on smaller screens. A card opens the
 * media full screen. Hidden when the category has none.
 */
export function ProductReels({ category }: { category: ProductType | null }) {
  const { t } = useLocale()
  const [loaded, setLoaded] = useState<{ category: ProductType; reels: Reel[] } | null>(null)
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!category) return
    const controller = new AbortController()
    fetchCategoryReels(category, controller.signal)
      .then((reels) => {
        if (!controller.signal.aborted) setLoaded({ category, reels })
      })
      .catch(() => {
        // The row is optional: on an error the page simply shows without it.
      })
    return () => controller.abort()
  }, [category])

  const close = useCallback(() => {
    setOpenIndex(null)
    // Back to the card that opened the viewer.
    openerRef.current?.focus()
  }, [])

  // Only the media of the category on screen (never a previous product's).
  const reels = loaded && loaded.category === category ? loaded.reels : []
  if (reels.length === 0) return null
  const count = reels.length

  return (
    <section className="product-reels-section" aria-labelledby="product-reels-title">
      <div className="product-reels-header">
        <h2 id="product-reels-title" className="product-reels-title">
          {t('productDetail.reels.title', { defaultValue: 'Watch & Shop' })}
        </h2>
      </div>
      <ul className="product-reels-row">
        {reels.map((reel, index) => (
          <li key={reel.id} className="product-reels-item">
            <ReelCard
              reel={reel}
              label={t(reel.media.type === 'video' ? 'productDetail.reels.openVideo' : 'productDetail.reels.openPhoto', { index: index + 1, count })}
              onOpen={(button) => {
                openerRef.current = button
                setOpenIndex(index)
              }}
            />
          </li>
        ))}
      </ul>
      {openIndex !== null && reels[openIndex] && <ReelViewer reels={reels} index={openIndex} onIndexChange={setOpenIndex} onClose={close} />}
    </section>
  )
}

function ReelCard({ reel, label, onOpen }: { reel: Reel; label: string; onOpen: (button: HTMLButtonElement) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const isVideo = reel.media.type === 'video'
  const cover = isVideo ? reel.media.posterUrl : reel.media.url

  // Desktop hover preview of videos (muted, from the start); touch screens open the viewer instead.
  const preview = (play: boolean) => {
    const video = videoRef.current
    if (!video || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (play) {
      void video.play().catch(() => {})
    } else {
      video.pause()
      video.currentTime = 0
    }
  }

  return (
    <button
      type="button"
      className="product-reel-card"
      onClick={(e) => onOpen(e.currentTarget)}
      onMouseEnter={() => isVideo && preview(true)}
      onMouseLeave={() => isVideo && preview(false)}
      aria-label={label}
    >
      {cover && <img className="product-reel-media" src={cover} alt="" loading="lazy" decoding="async" />}
      {isVideo && (
        <video ref={videoRef} className="product-reel-media product-reel-preview" src={reel.media.url} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />
      )}
      {isVideo && (
        <>
          <span className="product-reel-shade" aria-hidden="true" />
          <span className="product-reel-play" aria-hidden="true">
            <Play size={18} fill="currentColor" strokeWidth={0} />
          </span>
        </>
      )}
    </button>
  )
}

function ReelViewer({ reels, index, onIndexChange, onClose }: { reels: Reel[]; index: number; onIndexChange: (index: number) => void; onClose: () => void }) {
  const { t, language } = useLocale()
  const reel = reels[index]
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const count = reels.length
  const go = useCallback((step: number) => onIndexChange((index + step + count) % count), [index, count, onIndexChange])
  const isRtl = language === 'ar'

  // Focus the dialog and lock the page scroll while it is open.
  useEffect(() => {
    closeRef.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  // Close / step with the keyboard; keep focus inside the viewer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (count > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault()
        const forward = e.key === 'ArrowRight' ? !isRtl : isRtl
        go(forward ? 1 : -1)
      } else if (e.key === 'Tab' && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>('button, video[controls]')
        const first = items[0]
        const last = items[items.length - 1]
        if (!first || !last) return
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [count, go, isRtl, onClose])

  if (!reel) return null
  const position = t('productDetail.reels.position', { index: index + 1, count })

  return (
    <div className="product-reel-viewer" role="dialog" aria-modal="true" aria-label={t('productDetail.reels.title', { defaultValue: 'Watch & Shop' })} ref={dialogRef}>
      <div className="product-reel-viewer-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="product-reel-viewer-stage">
        {reel.media.type === 'video' ? (
          <video key={reel.id} className="product-reel-viewer-media" src={reel.media.url} poster={reel.media.posterUrl} controls autoPlay playsInline aria-label={position} />
        ) : (
          <img key={reel.id} className="product-reel-viewer-media" src={reel.media.url} alt={position} />
        )}
        <button ref={closeRef} type="button" className="product-reel-viewer-close" onClick={onClose} aria-label={t('productDetail.reels.close', { defaultValue: 'Close' })}>
          <X size={20} aria-hidden="true" />
        </button>
        {count > 1 && (
          <>
            <button type="button" className="product-reel-viewer-nav is-prev" onClick={() => go(-1)} aria-label={t('productDetail.reels.previous', { defaultValue: 'Previous' })}>
              {isRtl ? <ChevronRight size={22} aria-hidden="true" /> : <ChevronLeft size={22} aria-hidden="true" />}
            </button>
            <button type="button" className="product-reel-viewer-nav is-next" onClick={() => go(1)} aria-label={t('productDetail.reels.next', { defaultValue: 'Next' })}>
              {isRtl ? <ChevronLeft size={22} aria-hidden="true" /> : <ChevronRight size={22} aria-hidden="true" />}
            </button>
            <span className="product-reel-viewer-count" aria-live="polite">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
