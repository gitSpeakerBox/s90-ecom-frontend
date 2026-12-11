import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import {
  MAX_ZOOM,
  MIN_ZOOM,
  centredSubRect,
  clampCrop,
  cropRect,
  imageBoxStyle,
  initialCrop,
  outputSize,
  panCrop,
  zoomCrop,
  type CropState,
  type Rect,
  type Size,
} from './cropGeometry'
import './ImageCropper.css'

export interface CropPreview {
  label: string
  /** Width / height of the box this preview stands for. */
  aspect: number
  /** Show the storefront hero's dark text gradient over the preview. */
  heroOverlay?: 'desktop' | 'mobile'
}

export interface CropResult {
  file: File
  /** Object URL of `file` (the caller revokes it). */
  url: string
  state: CropState
}

interface Props {
  /** Image to crop: an object URL, or a saved https image (loaded with CORS). */
  src: string
  remote?: boolean
  /** Crop width / height. */
  aspect: number
  /** Crop to start from (e.g. the last applied one); centred and zoomed out otherwise. */
  initial?: CropState | null
  /** Output is at most this wide (smaller crops are kept at their own size). */
  outputMaxWidth: number
  /** Below this source width the crop is flagged as low resolution. */
  lowResolutionWidth?: number
  maxBytes: number
  fileBaseName: string
  /** A centred area to outline on the crop (e.g. what phones show). */
  guide?: { label: string; aspect: number }
  previews?: CropPreview[]
  onApply: (result: CropResult) => void
  onCancel: () => void
}

const KEY_STEP = 0.02
const ZOOM_STEP = 0.1
const QUALITIES = [0.9, 0.85, 0.8, 0.72, 0.65]
const BACKGROUND = '#111111' // the hero's own background behind transparent PNG areas

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/** Draws the crop and encodes it (WebP, else JPEG), lowering quality until it fits `maxBytes`. */
async function renderCrop(image: HTMLImageElement, rect: Rect, size: Size, maxBytes: number, baseName: string): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot crop images.')
  ctx.fillStyle = BACKGROUND
  ctx.fillRect(0, 0, size.width, size.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, size.width, size.height)

  for (const type of ['image/webp', 'image/jpeg']) {
    for (const quality of QUALITIES) {
      const blob = await canvasBlob(canvas, type, quality)
      // Browsers without WebP encoding return PNG instead: try JPEG.
      if (!blob || blob.type !== type) break
      if (blob.size <= maxBytes) {
        const ext = type === 'image/webp' ? 'webp' : 'jpg'
        return new File([blob], `${baseName}.${ext}`, { type })
      }
    }
  }
  throw new Error(`The cropped image is larger than ${Math.round(maxBytes / 1024 / 1024)} MB. Zoom in or use a smaller photo.`)
}

/** Shows `rect` of the image in a box of the rect's ratio. */
function CroppedView({ src, image, rect, remote }: { src: string; image: Size; rect: Rect; remote?: boolean }) {
  return (
    <img
      className="adm-cropper__img"
      src={src}
      alt=""
      draggable={false}
      crossOrigin={remote ? 'anonymous' : undefined}
      style={imageBoxStyle(image, rect)}
    />
  )
}

/**
 * Interactive crop editor: drag to move the image, zoom with the slider or the
 * buttons (keyboard: arrows move, + / − zoom, 0 resets), live previews, and
 * Reset / Cancel / Apply Crop. Applying renders the crop in the browser; the
 * resulting file is what gets uploaded.
 */
export function ImageCropper({
  src,
  remote,
  aspect,
  initial,
  outputMaxWidth,
  lowResolutionWidth,
  maxBytes,
  fileBaseName,
  guide,
  previews = [],
  onApply,
  onCancel,
}: Props) {
  const imageRef = useRef<HTMLImageElement | null>(null)
  // Only the starting point for the image being loaded (later changes are ignored).
  const initialRef = useRef(initial)
  const [loaded, setLoaded] = useState<{ src: string; size: Size } | null>(null)
  const [loadError, setLoadError] = useState<{ src: string } | null>(null)
  const [crop, setCrop] = useState<CropState | null>(null)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const drag = useRef<{ x: number; y: number; width: number; height: number; start: CropState } | null>(null)

  useEffect(() => {
    const img = new Image()
    if (remote) img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      imageRef.current = img
      const size = { width: img.naturalWidth, height: img.naturalHeight }
      setLoaded({ src, size })
      const start = initialRef.current
      setCrop(start ? clampCrop(size, aspect, start) : initialCrop(size))
    }
    img.onerror = () => setLoadError({ src })
    img.src = src
    return () => {
      img.onload = null
      img.onerror = null
    }
  }, [src, remote, aspect])

  const size = loaded?.src === src ? loaded.size : null
  const failed = loadError?.src === src
  const state = size && crop ? clampCrop(size, aspect, crop) : null
  const rect = size && state ? cropRect(size, aspect, state) : null
  const out = rect ? outputSize(rect, aspect, outputMaxWidth) : null
  const guideRect = rect && guide ? centredSubRect(rect, guide.aspect) : null

  const update = (next: (s: Size, c: CropState) => CropState) => {
    if (!size || !state) return
    setCrop(next(size, state))
    setApplyError(null)
  }
  const setZoom = (zoom: number) => update((s, c) => zoomCrop(s, aspect, c, zoom))
  const reset = () => update((s) => initialCrop(s))

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!state || e.button !== 0) return
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, width: box.width, height: box.height, start: state }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || !size) return
    setCrop(panCrop(size, aspect, d.start, (e.clientX - d.x) / d.width, (e.clientY - d.y) / d.height))
  }
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  const onFrameKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? KEY_STEP * 5 : KEY_STEP
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    if (moves[e.key]) {
      e.preventDefault()
      const [dx, dy] = moves[e.key]
      update((s, c) => panCrop(s, aspect, c, dx, dy))
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      if (state) setZoom(state.zoom + ZOOM_STEP)
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      if (state) setZoom(state.zoom - ZOOM_STEP)
    } else if (e.key === '0') {
      e.preventDefault()
      reset()
    }
  }

  const apply = async () => {
    const img = imageRef.current
    if (!img || !rect || !out || !state || applying) return
    setApplying(true)
    setApplyError(null)
    try {
      const file = await renderCrop(img, rect, out, maxBytes, fileBaseName)
      onApply({ file, url: URL.createObjectURL(file), state })
    } catch (err) {
      setApplyError(
        err instanceof DOMException && err.name === 'SecurityError'
          ? 'This saved image cannot be edited in the browser. Choose the file again to crop it.'
          : err instanceof Error
            ? err.message
            : 'The image could not be cropped.'
      )
    } finally {
      setApplying(false)
    }
  }

  const lowResolution = Boolean(rect && lowResolutionWidth && rect.width < lowResolutionWidth)

  return (
    <div
      className="adm-cropper"
      // Escape cancels the crop only (the dialog around it stays open).
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <div
        className={`adm-cropper__frame${state ? '' : ' is-empty'}`}
        style={{ aspectRatio: String(aspect) }}
        role="group"
        tabIndex={state ? 0 : -1}
        aria-label="Crop area. Drag the image or use the arrow keys to move it; plus and minus zoom; 0 resets."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onFrameKey}
      >
        {size && rect ? (
          <>
            <CroppedView src={src} image={size} rect={rect} remote={remote} />
            {guide && guideRect && (
              <span
                className="adm-cropper__guide"
                aria-hidden="true"
                style={{
                  left: `${((guideRect.x - rect.x) / rect.width) * 100}%`,
                  width: `${(guideRect.width / rect.width) * 100}%`,
                  top: `${((guideRect.y - rect.y) / rect.height) * 100}%`,
                  height: `${(guideRect.height / rect.height) * 100}%`,
                }}
              >
                <span className="adm-cropper__guide-label">{guide.label}</span>
              </span>
            )}
          </>
        ) : (
          <span className="adm-cropper__status" role={failed ? 'alert' : 'status'}>
            {failed
              ? remote
                ? 'The saved image could not be loaded for cropping. Choose the file again to crop it.'
                : 'This image could not be read. Choose another file.'
              : 'Loading image…'}
          </span>
        )}
      </div>

      <div className="adm-cropper__controls">
        <button type="button" className="adm-icon-btn" onClick={() => state && setZoom(state.zoom - ZOOM_STEP)} disabled={!state || state.zoom <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut size={16} />
        </button>
        <input
          type="range"
          className="adm-cropper__zoom"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={state?.zoom ?? MIN_ZOOM}
          onChange={(e) => setZoom(Number(e.target.value))}
          disabled={!state}
          aria-label="Zoom"
          aria-valuetext={state ? `${Math.round(state.zoom * 100)}%` : undefined}
        />
        <button type="button" className="adm-icon-btn" onClick={() => state && setZoom(state.zoom + ZOOM_STEP)} disabled={!state || state.zoom >= MAX_ZOOM} aria-label="Zoom in">
          <ZoomIn size={16} />
        </button>
        <span className="adm-cropper__meta">{out ? `${out.width} × ${out.height} px` : ''}</span>
      </div>

      {lowResolution && rect && (
        <p className="adm-hint adm-cropper__warning">
          This crop is only {Math.round(rect.width)} px wide and may look soft on large screens. Zoom out or use a larger photo.
        </p>
      )}

      {previews.length > 0 && size && rect && (
        <div className="adm-cropper__previews" aria-label="Preview">
          {previews.map((p) => {
            const view = centredSubRect(rect, p.aspect)
            return (
              <figure key={p.label} className="adm-cropper__preview">
                <div className="adm-cropper__preview-box" style={{ aspectRatio: String(p.aspect) }}>
                  <CroppedView src={src} image={size} rect={view} remote={remote} />
                  {p.heroOverlay && <span className={`adm-cropper__overlay adm-cropper__overlay--${p.heroOverlay}`} aria-hidden="true" />}
                </div>
                <figcaption>{p.label}</figcaption>
              </figure>
            )
          })}
        </div>
      )}

      {applyError && (
        <p className="adm-field-error" role="alert">
          {applyError}
        </p>
      )}

      <div className="adm-cropper__actions">
        <button type="button" className="adm-btn adm-btn--sm" onClick={reset} disabled={!state || applying}>
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
        <span className="adm-cropper__spacer" />
        <button type="button" className="adm-btn adm-btn--sm" onClick={onCancel} disabled={applying}>
          Cancel
        </button>
        <button type="button" className="adm-btn adm-btn--sm adm-btn--primary" onClick={() => void apply()} disabled={!state || applying} aria-busy={applying}>
          {applying ? 'Cropping…' : 'Apply Crop'}
        </button>
      </div>
    </div>
  )
}
