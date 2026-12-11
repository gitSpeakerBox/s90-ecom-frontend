import { Check, Info, Sparkles } from 'lucide-react'
import { useLocale } from '../../../context/LocaleContext'
import { formatPrice } from '../../../../shared/utils/formatters'
import type { ProductSelection } from './useProductSelection'

// Styles: the option classes (option-section, style-toggle-btn, personalise-box,
// add-shorts-box…) are global rules in ProductPage.css, part of the main bundle.

interface StyleProps {
  style: ProductSelection['style']
  /** Opens the Stadium vs Authentic comparison; without it no Info button is shown. */
  onOpenComparison?: () => void
}

/** Stadium / Authentic choice: only the versions the Admin enabled. */
export function ProductStyleOptions({ style, onOpenComparison }: StyleProps) {
  const { t } = useLocale()
  if (!style.stadiumAvailable && !style.authenticAvailable) return null
  return (
    <div className="option-section">
      <div className="option-label-row">
        <span className="option-label">{t('productDetail.selectStyle')}</span>
      </div>
      <div className="style-buttons-row">
        {style.stadiumAvailable && (
          <button
            type="button"
            className={`style-toggle-btn ${style.effective === 'stadium' ? 'is-active' : ''}`}
            aria-pressed={style.effective === 'stadium'}
            onClick={() => style.select('stadium')}
          >
            {t('productDetail.stadium')}
          </button>
        )}
        {style.authenticAvailable && (
          <>
            <button
              type="button"
              className={`style-toggle-btn ${style.effective === 'authentic' ? 'is-active' : ''}`}
              aria-pressed={style.effective === 'authentic'}
              onClick={() => style.select('authentic')}
            >
              {t('productDetail.playerAuthentic', { amount: style.formattedAuthenticExtra })}
            </button>
            {onOpenComparison && (
              <button
                type="button"
                className="style-info-btn"
                aria-label="Stadium vs Authentic comparison"
                title="Stadium vs Authentic comparison"
                onClick={onOpenComparison}
              >
                <Info size={14} />
                <span>{t('productDetail.info')}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Name & number printing (only when the Admin allows it). */
export function ProductPersonalisation({ personalisation: p }: { personalisation: ProductSelection['personalisation'] }) {
  const { t } = useLocale()
  if (!p.available) return null
  return (
    <div className="personalise-box">
      <label className="personalise-box-header shorts-checkbox-label">
        <input
          type="checkbox"
          checked={p.wanted}
          onChange={(e) => p.setWanted(e.target.checked)}
          className="shorts-native-checkbox"
        />
        <div className="shorts-custom-check">
          {p.wanted && <Check size={12} />}
        </div>
        <Sparkles size={14} className="personalise-sparkle" />
        <span className="personalise-heading">{t('productDetail.personaliseJersey')}</span>
      </label>
      <p className="personalise-subtext">
        {t('productDetail.nameAndNumber', { amount: p.formattedExtra })}
      </p>
      {p.wanted && (
      <div className="personalise-inputs-row">
        <div className="personalise-input-col name-col">
          <label className="input-field-label">NAME</label>
          <input
            type="text"
            maxLength={14}
            placeholder={t('productDetail.namePlaceholder')}
            value={p.name}
            onChange={(e) => p.setName(e.target.value)}
            className="custom-field-input"
          />
        </div>
        <div className="personalise-input-col number-col">
          <label className="input-field-label">NUMBER</label>
          <input
            type="text"
            maxLength={2}
            placeholder={t('productDetail.numberPlaceholder')}
            value={p.number}
            onChange={(e) => p.setNumber(e.target.value)}
            className="custom-field-input"
          />
        </div>
      </div>
      )}
      {p.error && (
        <p className="size-error-notice">{t('productDetail.nameNumberRequired', { defaultValue: 'Enter a name or a number, or untick personalisation.' })}</p>
      )}
    </div>
  )
}

/** Shorts / Track add-ons (only those the Admin enabled; one per item). */
export function ProductAddOns({ addOns }: { addOns: ProductSelection['addOns'] }) {
  const { t, language, currency } = useLocale()
  return (
    <>
      {addOns.options.map((option) => {
        const checked = addOns.selected === option.id
        return (
          <div className="add-shorts-box" key={option.id}>
            <label className="shorts-checkbox-label">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => addOns.setChecked(option.id, e.target.checked)}
                className="shorts-native-checkbox"
              />
              <div className="shorts-custom-check">
                {checked && <Check size={12} />}
              </div>
              <div className="shorts-text-wrap">
                <div className="shorts-title-row">
                  <span className="shorts-main-text">
                    {t(option.id === 'shorts' ? 'productDetail.addMatchingShorts' : 'productDetail.addMatchingTrack')}
                  </span>
                  <span className="shorts-cost">+ {formatPrice(option.price, language, currency)}</span>
                </div>
                <span className="shorts-subtext">{t('productDetail.completeYourKit')}</span>
              </div>
            </label>
          </div>
        )
      })}
    </>
  )
}
