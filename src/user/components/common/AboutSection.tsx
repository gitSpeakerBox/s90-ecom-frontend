import React, { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useLocale } from '../../context/LocaleContext'
import { BrandText } from '../../../shared/components/BrandName/BrandName'
import './AboutSection.css'

export const AboutSection: React.FC = () => {
  const { t } = useLocale()
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <section className="about-section" aria-labelledby="about-section-title">
      <div className="about-container">
        <div className="about-col-left">
          <p className="about-label">
            <BrandText text={t('about.label')} />
          </p>
          <div className="about-heading-row">
            <h2 id="about-section-title" className="about-title">
              {t('about.title')}
            </h2>
            {/* The About text is hidden until this button is pressed (desktop and mobile). */}
            <button
              type="button"
              className="about-toggle-btn"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-controls="about-collapsible-content"
              aria-label={isExpanded ? t('about.readLess') : t('about.readMore')}
            >
              <ChevronDown
                size={22}
                strokeWidth={1.5}
                className={`about-toggle-icon ${isExpanded ? 'is-expanded' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div
          id="about-collapsible-content"
          className={`about-col-right about-collapsible ${isExpanded ? 'is-expanded' : ''}`}
          aria-hidden={!isExpanded}
          inert={!isExpanded}
        >
          <div className="about-collapsible-inner">
            <p className="about-p">{t('about.p1')}</p>
            <p className="about-p">{t('about.p2')}</p>
            <p className="about-closing">{t('about.closing')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
