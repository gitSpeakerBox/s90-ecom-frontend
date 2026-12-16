import React from 'react'
import { useLocale } from '../../context/LocaleContext'
import { shoesCollectionCards } from '../../../shared/data/collectionBanners'
import { getShoesPageHeroSlides } from '../../services/landingService'
import { CatalogHome } from './CatalogHome'
import './ShoesHome.css'

const shoeCards = () => shoesCollectionCards

/** /shoes: the shared catalog page for shoes. */
export const ShoesHome: React.FC = () => {
  const { t } = useLocale()
  return (
    <CatalogHome
      type="shoe"
      className="shoes-home-page"
      getHeroSlides={getShoesPageHeroSlides}
      getCollectionCards={shoeCards}
      collectionHeading={t('collectionSubBanner.shoesHeading', { defaultValue: 'Shop by Style' })}
    />
  )
}
