import { useMemo } from 'react'
import { HeroSlider } from '../../components/common/HeroSlider'
import type { HeroSlideItem } from '../../components/common/HeroSlider'
import { SubBannerRow } from '../../components/landing/SubBannerRow'
import { AboutSection } from '../../components/common/AboutSection'
import { LatestProducts } from '../../components/landing/LatestProducts'
import {
  getCombinedLandingHeroSlides,
  getJerseysSubBanners,
  getShoesSubBanners,
  getClothesSubBanners,
  heroTitleKey,
} from '../../services/landingService'
import { useLocale } from '../../context/LocaleContext'
import { usePageMeta } from '../../hooks/usePageMeta'
import { metaDescription } from '../../../shared/utils/pageMeta'
import { BRAND_NAME } from '../../../shared/constants/brand'
import { useBannersVersion } from '../../../shared/services/bannerService'
import { useCollectionsVersion } from '../../../shared/services/collectionAvailability'
import './Landing.css'

/**
 * Home page:
 *   1. ONE hero slider with the Jerseys, Shoes and Clothes slides (whole slide clickable;
 *      each slide opens its product type's page: /jerseys, /shoes or /clothes)
 *   2. #shoes:   shoes sub-banners, latest 4 shoes
 *   3. #clothes: clothes sub-banners, latest 4 clothes
 *   4. #jerseys: jersey sub-banners, latest 4 jerseys
 *   5. About
 * The section wrappers are always rendered (even while empty or loading) so the
 * anchors exist; their scroll-margin keeps headings clear of the fixed header.
 */
export const Landing = () => {
  const { t, language } = useLocale()
  // English keeps index.html's title; Arabic visitors get it from the Arabic menu labels.
  usePageMeta({
    title: language === 'ar' ? `${BRAND_NAME} | ${t('nav.jerseys')} · ${t('nav.shoes')} · ${t('nav.clothes')}` : undefined,
    description: metaDescription(t('footer.brandDescription')),
  })
  // Re-render when banners (and the categories they link to) arrive from the backend.
  const bannersVersion = useBannersVersion()
  const categoriesVersion = useCollectionsVersion()

  const heroSlides: HeroSlideItem[] = useMemo(() => {
    void bannersVersion
    void categoriesVersion
    return getCombinedLandingHeroSlides().map((slide) => ({
      image: slide.image,
      eyebrow: t(slide.eyebrowKey),
      title: t(heroTitleKey(slide)),
      text: t(slide.textKey),
      buttonLabel: t(slide.buttonLabelKey),
      to: slide.to,
      imageAlt: slide.imageAltKey ? t(slide.imageAltKey) : undefined,
    }))
  }, [t, bannersVersion, categoriesVersion])

  // Read on every render: the banner arrays are filled in place when banners load.
  void bannersVersion
  const jerseysSubBanners = getJerseysSubBanners()
  const shoesSubBanners = getShoesSubBanners()
  const clothesSubBanners = getClothesSubBanners()

  return (
    <div className="landing-page">
      {heroSlides.length > 0 && (
        <HeroSlider slides={heroSlides} ariaLabel={t('landing.heroAria')} wholeSlideLink />
      )}

      <section id="shoes" className="landing-section" aria-label={t('landing.shoesSection')}>
        <SubBannerRow
          heading={t('landing.ourShoesCollections')}
          items={shoesSubBanners}
          ariaLabel={t('subBanners.shoesCategoryAria')}
        />
        <LatestProducts type="shoe" heading={t('landing.latestShoes')} viewAllTo="/shoes" />
      </section>

      <section id="clothes" className="landing-section" aria-label={t('landing.clothesSection')}>
        <SubBannerRow
          heading={t('landing.ourClothesCollections')}
          items={clothesSubBanners}
          ariaLabel={t('subBanners.clothesCategoryAria')}
        />
        <LatestProducts type="clothes" heading={t('landing.latestClothes')} viewAllTo="/clothes" />
      </section>

      <section id="jerseys" className="landing-section" aria-label={t('landing.jerseysSection')}>
        <SubBannerRow
          heading={t('landing.ourJerseysCollections')}
          items={jerseysSubBanners}
          ariaLabel={t('subBanners.jerseysCategoryAria')}
        />
        <LatestProducts type="jersey" heading={t('landing.latestJerseys')} viewAllTo="/jerseys" />
      </section>

      <AboutSection />
    </div>
  )
}
