import React from 'react'
import { useLocale } from '../../context/LocaleContext'
import { ALL_COLLECTION_CONFIGS } from '../../../shared/data/collections'
import { NEUTRAL_CARD_BG, clothesCollectionCards, type CollectionBannerCard } from '../../../shared/data/collectionBanners'
import { getClothesPageHeroSlides } from '../../services/landingService'
import { CatalogHome } from './CatalogHome'
import './ClothesHome.css'

/**
 * Fallback while no "Clothes page" sub banner exists yet: the Clothes categories
 * from Admin › Categories that are shown in the menu and have their own image
 * (no placeholder cards).
 */
const clothesCategoryCards = (): CollectionBannerCard[] =>
  ALL_COLLECTION_CONFIGS.filter((c) => c.type === 'clothes' && c.showInMenu !== false && Boolean(c.image))
    .slice()
    .sort((a, b) => (a.menuOrder ?? 0) - (b.menuOrder ?? 0))
    .map((c) => ({
      id: c.id ?? c.slug,
      title: '',
      titleKey: c.titleKey,
      description: '',
      descriptionKey: '',
      image: c.image ?? '',
      imageAlt: '',
      to: `/collection/${c.slug}`,
      bgGradient: NEUTRAL_CARD_BG,
      bgCardClass: 'card--neutral',
      categoryValue: c.slug,
      categorySlug: c.slug,
    }))

/**
 * /clothes cards: the sub banners of Admin › Sub Banners › "Clothes page"
 * (clothes-page-cards), like the Jerseys and Shoes pages; until the first one
 * is added, the Clothes category cards above.
 */
const clothesCards = (): CollectionBannerCard[] => (clothesCollectionCards.length > 0 ? clothesCollectionCards : clothesCategoryCards())

/** /clothes: the shared catalog page for clothes. */
export const ClothesHome: React.FC = () => {
  const { t } = useLocale()
  return (
    <CatalogHome
      type="clothes"
      className="clothes-home-page"
      getHeroSlides={getClothesPageHeroSlides}
      getCollectionCards={clothesCards}
      collectionHeading={t('collectionSubBanner.clothesHeading')}
    />
  )
}
