/**
 * Crop geometry (pure functions, no DOM): which part of the source image is
 * kept, in source-image pixels. The crop always has the requested aspect ratio
 * and always lies inside the image (no empty borders, no stretching).
 *
 * State: `zoom` (1 = the largest crop of that ratio that fits the image; 4 =
 * a crop a quarter of that size) and the crop's centre (`cx`, `cy`).
 */

export interface Size {
  width: number
  height: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface CropState {
  zoom: number
  cx: number
  cy: number
}

export const MIN_ZOOM = 1
export const MAX_ZOOM = 4

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Largest rectangle of `aspect` (width / height) that fits inside `size`. */
export function fitAspect(size: Size, aspect: number): Size {
  return size.width / size.height > aspect
    ? { width: size.height * aspect, height: size.height }
    : { width: size.width, height: size.width / aspect }
}

/** Centred, fully zoomed-out crop. */
export function initialCrop(image: Size): CropState {
  return { zoom: MIN_ZOOM, cx: image.width / 2, cy: image.height / 2 }
}

/** Keeps the zoom in range and the crop inside the image. */
export function clampCrop(image: Size, aspect: number, state: CropState): CropState {
  const zoom = clamp(state.zoom, MIN_ZOOM, MAX_ZOOM)
  const base = fitAspect(image, aspect)
  const halfW = base.width / zoom / 2
  const halfH = base.height / zoom / 2
  return {
    zoom,
    cx: clamp(state.cx, halfW, image.width - halfW),
    cy: clamp(state.cy, halfH, image.height - halfH),
  }
}

/** The kept area, in source pixels. */
export function cropRect(image: Size, aspect: number, state: CropState): Rect {
  const s = clampCrop(image, aspect, state)
  const base = fitAspect(image, aspect)
  const width = base.width / s.zoom
  const height = base.height / s.zoom
  return { x: s.cx - width / 2, y: s.cy - height / 2, width, height }
}

/**
 * Moves the crop as if the image were dragged by a fraction of the frame
 * (dragging right shows more of the image's left side).
 */
export function panCrop(image: Size, aspect: number, state: CropState, dxFraction: number, dyFraction: number): CropState {
  const rect = cropRect(image, aspect, state)
  return clampCrop(image, aspect, {
    ...state,
    cx: state.cx - dxFraction * rect.width,
    cy: state.cy - dyFraction * rect.height,
  })
}

/** Zooms around the crop's centre. */
export function zoomCrop(image: Size, aspect: number, state: CropState, zoom: number): CropState {
  return clampCrop(image, aspect, { ...state, zoom })
}

/**
 * The part of `rect` a box of another ratio shows when the image is fitted with
 * `object-fit: cover` and centred (e.g. what a phone shows of a desktop crop).
 */
export function centredSubRect(rect: Rect, aspect: number): Rect {
  const size = fitAspect(rect, aspect)
  return {
    x: rect.x + (rect.width - size.width) / 2,
    y: rect.y + (rect.height - size.height) / 2,
    width: size.width,
    height: size.height,
  }
}

/**
 * Position of the whole image inside a box that shows exactly `rect`
 * (percentages of the box, so it works at any box size).
 */
export function imageBoxStyle(image: Size, rect: Rect): { left: string; top: string; width: string; height: string } {
  return {
    left: `${(-rect.x / rect.width) * 100}%`,
    top: `${(-rect.y / rect.height) * 100}%`,
    width: `${(image.width / rect.width) * 100}%`,
    height: `${(image.height / rect.height) * 100}%`,
  }
}

/** Output size: the crop's own resolution, at most `maxWidth` wide (never enlarged). */
export function outputSize(rect: Rect, aspect: number, maxWidth: number): Size {
  const width = Math.max(1, Math.round(Math.min(maxWidth, rect.width)))
  return { width, height: Math.max(1, Math.round(width / aspect)) }
}
