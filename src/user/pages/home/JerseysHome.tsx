import React from 'react'
import { useLocale } from '../../context/LocaleContext'
import { jerseyCollectionCards } from '../../../shared/data/collectionBanners'
import { getJerseysPageHeroSlides } from '../../services/landingService'
import { CatalogHome } from './CatalogHome'
import './JerseysHome.css'

const jerseyCards = () => jerseyCollectionCards

/** /jerseys: the shared catalog page for jerseys. */
export const JerseysHome: React.FC = () => {
  const { t } = useLocale()
  return (
    <CatalogHome
      type="jersey"
      className="jerseys-home-page"
      getHeroSlides={getJerseysPageHeroSlides}
      getCollectionCards={jerseyCards}
      collectionHeading={t('collectionSubBanner.jerseysHeading', { defaultValue: 'Shop By Collections' })}
    />
  )
}
