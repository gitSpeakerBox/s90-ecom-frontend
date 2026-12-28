import { SUPPORT_EMAIL_URL, WHATSAPP_CHAT_URL } from '../../constants/contact'

export interface FooterLinkItem {
  id: string
  label: string
  labelKey?: string
  href: string
  isExternal?: boolean
  hasInstagramIcon?: boolean
}

export interface FooterSocialItem {
  platform: 'Instagram' | 'WhatsApp' | 'TikTok'
  label: string
  labelKey?: string
  href: string
}

export interface FooterSection {
  title: string
  titleKey?: string
  links: FooterLinkItem[]
}

export const FOOTER_SOCIAL_LINKS: FooterSocialItem[] = [
  {
    platform: 'Instagram',
    label: 'Instagram',
    labelKey: 'footer.social.instagram',
    href: 'https://instagram.com/s90stores',
  },
  {
    platform: 'WhatsApp',
    label: 'WhatsApp',
    labelKey: 'footer.social.whatsapp',
    href: WHATSAPP_CHAT_URL,
  },
  {
    platform: 'TikTok',
    label: 'TikTok',
    labelKey: 'footer.social.tiktok',
    href: 'https://tiktok.com/@s90sport',
  },
]

export const FOOTER_BRAND_INFO = {
  description:
    'The premier destination for football heritage. From the terraces to the pitch, we curate the finest collection of retro, classic, and new season kits for the discerning fan.',
  descriptionKey: 'footer.brandDescription',
}

/*
 * Only links with a real destination are listed. Entries whose page does not
 * exist (Retro Archive, Modern Classics, New Season Drop, Match Worn,
 * Shipping & Delivery, Returns & Exchange, Authenticity Guarantee, Privacy
 * Policy, Terms & Conditions) were removed; add them back with the page they
 * open once it exists. A section without links is not shown.
 */
export const FOOTER_COLLECTIONS: FooterSection = {
  title: 'COLLECTIONS',
  titleKey: 'footer.collectionsTitle',
  links: [],
}

export const FOOTER_SERVICE: FooterSection = {
  title: 'SERVICE',
  titleKey: 'footer.serviceTitle',
  links: [
    {
      id: 'track-order',
      label: 'Track Order',
      labelKey: 'footer.service.trackOrder',
      href: '/track-order',
    },
    {
      id: 'email-us',
      label: 'Email Us',
      labelKey: 'footer.service.emailUs',
      href: SUPPORT_EMAIL_URL,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      labelKey: 'footer.service.whatsapp',
      href: WHATSAPP_CHAT_URL,
      isExternal: true,
    },
    {
      id: 'tiktok-service',
      label: 'TikTok (@s90sport)',
      labelKey: 'footer.service.tiktok',
      href: 'https://tiktok.com/@s90sport',
      isExternal: true,
    },
    {
      id: 'instagram-service',
      label: 'Instagram (@s90stores)',
      labelKey: 'footer.service.instagram',
      href: 'https://instagram.com/s90stores',
      isExternal: true,
      hasInstagramIcon: true,
    },
  ],
}

export const FOOTER_BOTTOM_DATA = {
  copyright: '© 2024 S90 Stores. EST. DOHA.',
  copyrightKey: 'footer.copyright',
  legalLinks: [] as FooterLinkItem[],
}

