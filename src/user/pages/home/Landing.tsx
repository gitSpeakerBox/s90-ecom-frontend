import { useMemo } from 'react'
import { HeroSlider } from '../../components/common/HeroSlider'
import type { HeroSlideItem } from '../../components/common/HeroSlider'
import { SubBannerRow } from '../../components/landing/SubBannerRow'
import { AboutSection } from '../../components/common/AboutSection'
import { LatestProducts } from '../../components/landing/LatestProducts'
import {
  getLandingHeroSlides,
  getLandingShoesHeroSlides,
  getJerseysSubBanners,
  getShoesSubBanners,
  heroTitleKey,
} from '../../services/landingService'
import { useLocale } from '../../context/LocaleContext'
import { useBannersVersion } from '../../../shared/services/bannerService'
import { useCollectionsVersion } from '../../../shared/services/collectionAvailability'
import './Landing.css'

export const Landing = () => {
  const { t } = useLocale()
  // Re-render when banners (and the categories they link to) arrive from the backend.
  const bannersVersion = useBannersVersion()
  const categoriesVersion = useCollectionsVersion()
  const jerseysSlidesData = getLandingHeroSlides()
  const shoesSlidesData = getLandingShoesHeroSlides()
  const jerseysSubBanners = getJerseysSubBanners()
  const shoesSubBanners = getShoesSubBanners()

  const jerseysHeroSlides: HeroSlideItem[] = useMemo(() => {
    void bannersVersion
    void categoriesVersion
    return jerseysSlidesData.map((slide) => ({
      image: slide.image,
      eyebrow: t(slide.eyebrowKey),
      title: t(heroTitleKey(slide)),
      text: t(slide.textKey),
      buttonLabel: t(slide.buttonLabelKey),
      to: slide.to,
      imageAlt: slide.imageAltKey ? t(slide.imageAltKey) : undefined,
    }))
  }, [jerseysSlidesData, t, bannersVersion, categoriesVersion])

  const shoesHeroSlides: HeroSlideItem[] = useMemo(() => {
    void bannersVersion
    void categoriesVersion
    return shoesSlidesData.map((slide) => ({
      image: slide.image,
      eyebrow: t(slide.eyebrowKey),
      title: t(heroTitleKey(slide)),
      text: t(slide.textKey),
      buttonLabel: t(slide.buttonLabelKey),
      to: slide.to,
      imageAlt: slide.imageAltKey ? t(slide.imageAltKey) : undefined,
    }))
  }, [shoesSlidesData, t, bannersVersion, categoriesVersion])

  return (
    <div className="landing-page">
      {jerseysHeroSlides.length > 0 && (
        <HeroSlider slides={jerseysHeroSlides} ariaLabel={t('landing.jerseysSection')} />
      )}
      <SubBannerRow
        heading={t('landing.ourJerseysCollections', { defaultValue: 'OUR JERSEY COLLECTIONS' })}
        items={jerseysSubBanners}
        ariaLabel={t('subBanners.jerseysCategoryAria')}
      />
      <LatestProducts
        type="jersey"
        heading={t('landing.latestJerseys', { defaultValue: 'Latest Jerseys' })}
        viewAllTo="/jerseys"
      />
      {shoesHeroSlides.length > 0 && (
        <HeroSlider slides={shoesHeroSlides} ariaLabel={t('landing.shoesSection')} />
      )}
      <SubBannerRow
        heading={t('landing.ourShoesCollections', { defaultValue: 'OUR SHOES COLLECTIONS' })}
        items={shoesSubBanners}
        ariaLabel={t('subBanners.shoesCategoryAria')}
      />
      <LatestProducts
        type="shoe"
        heading={t('landing.latestShoes', { defaultValue: 'Latest Shoes' })}
        viewAllTo="/shoes"
      />
      <AboutSection />
    </div>
  )
}
