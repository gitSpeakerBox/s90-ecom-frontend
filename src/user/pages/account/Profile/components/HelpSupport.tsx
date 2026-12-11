import { ArrowUpRight, Mail } from 'lucide-react'
import { useLocale } from '../../../../context/LocaleContext'
import { WhatsAppIcon } from '../../../../components/common/WhatsAppIcon'
import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL, WHATSAPP_CHAT_URL, WHATSAPP_DISPLAY_NUMBER } from '../../../../constants/contact'
import { ProfileSection } from './ProfileSection'

/**
 * Help & Support: the store's existing contact channels (the same WhatsApp
 * number as the cart drawer and the footer's support email). There is no FAQ
 * page yet, so no FAQ link is shown.
 */
export const HelpSupport = () => {
  const { t } = useLocale()

  return (
    <ProfileSection
      title={t('profile.nav.support', { defaultValue: 'Help & Support' })}
      description={t('profile.support.description', { defaultValue: 'Questions about an order or your account? Our team is here to help.' })}
    >
      <div className="profile-support">
        <a
          href={WHATSAPP_CHAT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="profile-card profile-support__item"
          aria-label={t('profile.support.whatsappAria', { defaultValue: 'Chat with us on WhatsApp (opens in a new tab)' })}
        >
          <span className="profile-support__icon" aria-hidden="true">
            <WhatsAppIcon size={20} />
          </span>
          <span className="profile-support__text">
            <span className="profile-support__title">{t('profile.support.whatsapp', { defaultValue: 'WhatsApp' })}</span>
            <span className="profile-support__hint">{t('profile.support.whatsappHint', { defaultValue: 'Chat with our team' })}</span>
            <span className="profile-support__value" dir="ltr">
              {WHATSAPP_DISPLAY_NUMBER}
            </span>
          </span>
          <ArrowUpRight size={18} strokeWidth={1.6} aria-hidden="true" className="profile-support__arrow" />
        </a>

        <a href={SUPPORT_EMAIL_URL} className="profile-card profile-support__item">
          <span className="profile-support__icon" aria-hidden="true">
            <Mail size={20} strokeWidth={1.6} />
          </span>
          <span className="profile-support__text">
            <span className="profile-support__title">{t('profile.support.email', { defaultValue: 'Email' })}</span>
            <span className="profile-support__hint">{t('profile.support.emailHint', { defaultValue: 'Write to our support team' })}</span>
            <span className="profile-support__value" dir="ltr">
              {SUPPORT_EMAIL}
            </span>
          </span>
          <ArrowUpRight size={18} strokeWidth={1.6} aria-hidden="true" className="profile-support__arrow" />
        </a>
      </div>
    </ProfileSection>
  )
}
