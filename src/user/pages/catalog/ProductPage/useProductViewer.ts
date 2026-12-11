import { useCallback, useEffect, useState } from 'react'
import { wrapImageIndex } from './productPage.model'

/**
 * Gallery and dialogs of the product page: the selected image, the full-screen
 * viewer, the size guide, the Stadium vs Authentic comparison and its enlarged
 * photo. While any of them is open the page behind is locked, Escape closes the
 * top-most one, and the arrow keys move through the images in the full-screen viewer.
 */
export function useProductViewer(galleryImages: string[]) {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [isZoomOpen, setIsZoomOpen] = useState(false)
  const [isSizeGuideModalOpen, setIsSizeGuideModalOpen] = useState(false)
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false)
  const [comparisonZoomImage, setComparisonZoomImage] = useState<string | null>(null)

  const activeMainImage = galleryImages[selectedImageIndex] || galleryImages[0]

  // Viewer image navigation
  const handlePrevImage = useCallback(() => {
    if (galleryImages.length <= 1) return
    setSelectedImageIndex((prev) => wrapImageIndex(prev, -1, galleryImages.length))
  }, [galleryImages.length])

  const handleNextImage = useCallback(() => {
    if (galleryImages.length <= 1) return
    setSelectedImageIndex((prev) => wrapImageIndex(prev, 1, galleryImages.length))
  }, [galleryImages.length])

  // Prevent background scrolling and support keyboard navigation (Escape, Left Arrow, Right Arrow)
  useEffect(() => {
    const isAnyModalOpen = isZoomOpen || isSizeGuideModalOpen || isComparisonModalOpen || Boolean(comparisonZoomImage)
    if (!isAnyModalOpen) return

    // Lock the page behind the modal (body and the root scroller), restored on close.
    // The scrollbar's width is padded so hiding it does not reflow (and shift) the page.
    const originalOverflow = document.body.style.overflow
    const originalRootOverflow = document.documentElement.style.overflow
    const originalPaddingRight = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (comparisonZoomImage) {
          setComparisonZoomImage(null)
        } else if (isComparisonModalOpen) {
          setIsComparisonModalOpen(false)
        } else if (isSizeGuideModalOpen) {
          setIsSizeGuideModalOpen(false)
        } else if (isZoomOpen) {
          setIsZoomOpen(false)
        }
      } else if (isZoomOpen) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          handlePrevImage()
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          handleNextImage()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = originalOverflow
      document.documentElement.style.overflow = originalRootOverflow
      document.body.style.paddingRight = originalPaddingRight
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isZoomOpen, isSizeGuideModalOpen, isComparisonModalOpen, comparisonZoomImage, handlePrevImage, handleNextImage])

  /** Back to the first image with every dialog closed. */
  const reset = () => {
    setSelectedImageIndex(0)
    setIsZoomOpen(false)
    setIsSizeGuideModalOpen(false)
    setIsComparisonModalOpen(false)
    setComparisonZoomImage(null)
  }

  return {
    gallery: {
      images: galleryImages,
      selectedIndex: selectedImageIndex,
      activeImage: activeMainImage,
      select: setSelectedImageIndex,
      prev: handlePrevImage,
      next: handleNextImage,
      /** Opens the full-screen viewer, only when there is an image to show. */
      openZoom: () => {
        if (activeMainImage) setIsZoomOpen(true)
      },
      isZoomOpen,
      closeZoom: () => setIsZoomOpen(false),
    },
    sizeGuide: {
      isOpen: isSizeGuideModalOpen,
      open: () => setIsSizeGuideModalOpen(true),
      close: () => setIsSizeGuideModalOpen(false),
    },
    comparisonDialog: {
      isOpen: isComparisonModalOpen,
      open: () => setIsComparisonModalOpen(true),
      close: () => setIsComparisonModalOpen(false),
      zoomImage: comparisonZoomImage,
      /** Enlarges a comparison photo; a missing photo (placeholder) opens nothing. */
      zoom: (src: string) => {
        if (src) setComparisonZoomImage(src)
      },
      closeZoom: () => setComparisonZoomImage(null),
    },
    reset,
  }
}
