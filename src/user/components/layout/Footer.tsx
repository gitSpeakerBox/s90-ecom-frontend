import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLocale } from '../../context/LocaleContext'
import { Logo } from '../../../shared/components/Logo/Logo'
import { WhatsAppIcon } from '../common/WhatsAppIcon'
import { subscribeToNewsletter } from '../../services/newsletterService'
import {
  FOOTER_SOCIAL_LINKS,
  FOOTER_BRAND_INFO,
  FOOTER_COLLECTIONS,
  FOOTER_SERVICE,
  FOOTER_BOTTOM_DATA,
  type FooterLinkItem,
} from './footerData'
import { BrandText } from '../../../shared/components/BrandName/BrandName'
import './Footer.css'

const InstagramIcon = ({ size = 18, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
)

const TikTokIcon = ({ size = 18, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
  </svg>
)

export const Footer = () => {
  const { t } = useLocale()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [messageKey, setMessageKey] = useState<string | null>(null)

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault()
    const result = await subscribeToNewsletter(email)
    if (result.success) {
      setStatus('success')
      setMessage(result.message)
      setMessageKey(result.messageKey || null)
      setEmail('')
    } else {
      setStatus('error')
      setMessage(result.message)
      setMessageKey(result.messageKey || null)
    }
  }

  const renderSocialIcon = (platform: 'Instagram' | 'WhatsApp' | 'TikTok') => {
    switch (platform) {
      case 'Instagram':
        return <InstagramIcon size={18} />
      case 'WhatsApp':
        return <WhatsAppIcon size={18} />
      case 'TikTok':
        return <TikTokIcon size={18} />
    }
  }

  const handleHashLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('#')) {
      const targetId = href.slice(1)
      const element = targetId ? document.getElementById(targetId) : null
      if (element) {
        e.preventDefault()
        element.scrollIntoView({ behavior: 'smooth' })
      } else {
        // Prevent unresolved placeholder hash links from causing unwanted jump/scrolling
        e.preventDefault()
      }
    }
  }

  const renderFooterLink = (item: FooterLinkItem) => {
    const isInternal = item.href.startsWith('/') && !item.href.startsWith('//')
    const label = item.labelKey
      ? t(item.labelKey, { defaultValue: item.label })
      : item.label
    const content = (
      <>
        {item.hasInstagramIcon && (
          <InstagramIcon size={14} className="footer-service-ig-icon" />
        )}
        <span>{label}</span>
      </>
    )

    if (isInternal) {
      return (
        <Link to={item.href} className="footer-link">
          {content}
        </Link>
      )
    }

    return (
      <a
        href={item.href}
        className="footer-link"
        onClick={(e) => handleHashLinkClick(e, item.href)}
        {...(item.isExternal
          ? { target: '_blank', rel: 'noopener noreferrer' }
          : {})}
      >
        {content}
      </a>
    )
  }

  // Columns with at least one link (a section without links is not shown).
  const navSections = [FOOTER_COLLECTIONS, FOOTER_SERVICE].filter((section) => section.links.length > 0)

  return (
    <footer
      className="site-footer-container"
      aria-label={t('footer.siteFooterAria', { defaultValue: 'Site Footer' })}
    >
      <div className="footer-content-inner">
        {/* ROW 1: Newsletter & Follow Us */}
        <div className="footer-row-newsletter">
          <div className="footer-newsletter-block">
            <h2 className="footer-heading">
              {t('footer.newsletterTitle', {
                defaultValue: 'SUBSCRIBE TO OUR NEWSLETTER',
              })}
            </h2>
            <form
              className="footer-newsletter-form"
              onSubmit={handleSubscribe}
              noValidate
            >
              <label htmlFor="footer-newsletter-email" className="visually-hidden">
                {t('footer.newsletterPlaceholder', {
                  defaultValue: 'Enter your email address here',
                })}
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                name="email"
                className="footer-newsletter-input"
                placeholder={t('footer.newsletterPlaceholder', {
                  defaultValue: 'Enter your email address here',
                })}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (status !== 'idle') {
                    setStatus('idle')
                    setMessage('')
                    setMessageKey(null)
                  }
                }}
                autoComplete="email"
                required
                aria-describedby={
                  status !== 'idle' ? 'footer-newsletter-message' : undefined
                }
              />
              <button type="submit" className="footer-newsletter-btn">
                {t('footer.newsletterButton', { defaultValue: 'SUBSCRIBE' })}
              </button>
            </form>
            {status !== 'idle' && (
              <p
                id="footer-newsletter-message"
                className={`footer-newsletter-message is-${status}`}
                role={status === 'error' ? 'alert' : 'status'}
                aria-live="polite"
              >
                {messageKey ? t(messageKey, { defaultValue: message }) : message}
              </p>
            )}
          </div>

          <div className="footer-follow-block">
            <h2 className="footer-heading">
              {t('footer.followUs', { defaultValue: 'FOLLOW US' })}
            </h2>
            <div className="footer-social-icons">
              {FOOTER_SOCIAL_LINKS.map((item) => (
                <a
                  key={item.platform}
                  href={item.href}
                  className="footer-social-icon-link"
                  aria-label={
                    item.labelKey
                      ? t(item.labelKey, { defaultValue: item.label })
                      : item.label
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {renderSocialIcon(item.platform)}
                </a>
              ))}
            </div>
          </div>
        </div>

        <hr className="footer-divider" />

        {/* ROW 2: 3 Columns (Brand, Collections, Service) */}
        <div className={`footer-row-main${navSections.length < 2 ? ' footer-row-main--two-col' : ''}`}>
          {/* Column 1 */}
          <div className="footer-col-brand">
            <Logo className="footer-logo" />
            <p className="footer-brand-desc">
              {FOOTER_BRAND_INFO.descriptionKey
                ? t(FOOTER_BRAND_INFO.descriptionKey, {
                    defaultValue: FOOTER_BRAND_INFO.description,
                  })
                : FOOTER_BRAND_INFO.description}
            </p>
          </div>

          {/* Columns 2–3: Collections, Service (each only when it has links) */}
          {navSections.map((section) => (
            <div key={section.title} className="footer-col-nav">
              <h2 className="footer-heading">
                {section.titleKey
                  ? t(section.titleKey, {
                      defaultValue: section.title,
                    })
                  : section.title}
              </h2>
              <ul className="footer-link-list">
                {section.links.map((link) => (
                  <li key={link.id} className="footer-link-item">
                    {renderFooterLink(link)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <hr className="footer-divider" />

        {/* ROW 3: Bottom Bar */}
        <div className="footer-row-bottom">
          <p className="footer-bottom-copyright">
            <BrandText
              text={
                FOOTER_BOTTOM_DATA.copyrightKey
                  ? t(FOOTER_BOTTOM_DATA.copyrightKey, {
                      defaultValue: FOOTER_BOTTOM_DATA.copyright,
                    })
                  : FOOTER_BOTTOM_DATA.copyright
              }
            />
          </p>
          {FOOTER_BOTTOM_DATA.legalLinks.length > 0 && (
          <ul className="footer-bottom-legal">
            {FOOTER_BOTTOM_DATA.legalLinks.map((link) => (
              <li key={link.id} className="footer-bottom-legal-item">
                <a
                  href={link.href}
                  className="footer-bottom-legal-link"
                  onClick={(e) => handleHashLinkClick(e, link.href)}
                >
                  {link.labelKey
                    ? t(link.labelKey, { defaultValue: link.label })
                    : link.label}
                </a>
              </li>
            ))}
          </ul>
          )}
        </div>
      </div>
    </footer>
  )
}
