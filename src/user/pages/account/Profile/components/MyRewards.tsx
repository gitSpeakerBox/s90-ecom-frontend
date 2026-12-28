import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Gift, RotateCw } from 'lucide-react'
import { useAuth } from '../../../../context/AuthContext'
import { useLocale } from '../../../../context/LocaleContext'
import { refreshRewards, rewardIndicator, useRewards, type ApiReward, type ApiRewards, type RewardStatus } from '../../../../services/rewardsService'
import { formatPrice } from '../../../../../shared/utils/formatters'
import { formatMemberSince as formatDate } from '../profile.model'
import { ProfileNotice, ProfileSection } from './ProfileSection'
import './MyRewards.css'

const STATUS_LABELS: Record<RewardStatus, string> = {
  available: 'Available',
  reserved: 'Applied to an unpaid order',
  redeemed: 'Redeemed',
  expired: 'Expired',
  unavailable: 'On hold',
}

/** "6th", "12th", "42nd" in English; other languages use the plain number. */
function ordinal(n: number, language: string): string {
  if (language !== 'en') return String(n)
  const suffix = { one: 'st', two: 'nd', few: 'rd' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n) as 'one'] ?? 'th'
  return `${n}${suffix}`
}

/** The voucher code with its copy button. */
const VoucherCode = ({ code, usable, label }: { code: string; usable: boolean; label: string }) => {
  const { t } = useLocale()
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const codeRef = useRef<HTMLElement>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = async () => {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(code)
      setCopied('yes')
      timer.current = window.setTimeout(() => setCopied(null), 3000)
    } catch {
      // Clipboard blocked or missing: the code is selected, ready to copy by hand.
      if (codeRef.current) window.getSelection()?.selectAllChildren(codeRef.current)
      setCopied('failed')
    }
  }

  return (
    <>
      <div className="rewards-code">
        <code ref={codeRef} className="rewards-code__value" dir="ltr">
          {code}
        </code>
        {usable && (
          <button type="button" className="profile-button profile-button--secondary" onClick={() => void copy()}>
            {copied === 'yes' ? <Check size={15} strokeWidth={1.8} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.8} aria-hidden="true" />}
            {label}
          </button>
        )}
      </div>
      {copied === 'yes' && <ProfileNotice message={{ type: 'success', text: t('profile.rewards.copied', { defaultValue: 'Code copied.' }) }} />}
      {copied === 'failed' && (
        <ProfileNotice message={{ type: 'error', text: t('profile.rewards.copyFailed', { defaultValue: 'Could not copy. Select the code and copy it.' }) }} />
      )}
    </>
  )
}

const VoucherMeta = ({ reward }: { reward: ApiReward }) => {
  const { t, language } = useLocale()
  return (
    <p className="rewards-meta">
      <span>{t('profile.rewards.milestone', { defaultValue: 'Earned with your {{order}} order', order: ordinal(reward.milestone, language) })}</span>
      <span>{t('profile.rewards.earnedOn', { defaultValue: 'Earned on {{date}}', date: formatDate(reward.earnedAt, language) })}</span>
    </p>
  )
}

/** The newest usable voucher. `justUnlocked`: its milestone is the current order count, so it is celebrated. */
const Unlocked = ({ reward, justUnlocked }: { reward: ApiReward; justUnlocked: boolean }) => {
  const { t, language, currency } = useLocale()
  return (
    <div className={`rewards-unlocked${justUnlocked ? ' is-new' : ''}`}>
      <span className="rewards-unlocked__icon" aria-hidden="true">
        <Gift size={22} strokeWidth={1.6} />
      </span>
      <p className="rewards-unlocked__eyebrow">{t('profile.rewards.congratulations', { defaultValue: 'Congratulations!' })}</p>
      <p className="rewards-unlocked__title">{t('profile.rewards.unlocked', { defaultValue: "You've unlocked your reward." })}</p>
      <p className="rewards-unlocked__amount">{t('profile.rewards.off', { defaultValue: '{{amount}} OFF', amount: formatPrice(reward.value, language, currency) })}</p>
      <p className="rewards-unlocked__ready">{t('profile.rewards.ready', { defaultValue: 'Your voucher is ready to use.' })}</p>
      <VoucherCode code={reward.code} usable label={t('profile.rewards.copyVoucher', { defaultValue: 'Copy Voucher Code' })} />
      <VoucherMeta reward={reward} />
    </div>
  )
}

const HistoryItem = ({ reward }: { reward: ApiReward }) => {
  const { t, language, currency } = useLocale()
  return (
    <li className={`profile-card rewards-voucher rewards-voucher--${reward.status}`}>
      <div className="rewards-voucher__top">
        <p className="rewards-voucher__amount">
          {t('profile.rewards.discount', { defaultValue: '{{amount}} discount', amount: formatPrice(reward.value, language, currency) })}
        </p>
        <span className="rewards-voucher__status">{t(`profile.rewards.status.${reward.status}`, { defaultValue: STATUS_LABELS[reward.status] })}</span>
      </div>
      <VoucherCode
        code={reward.code}
        usable={reward.status === 'available' || reward.status === 'reserved'}
        label={t('profile.rewards.copy', { defaultValue: 'Copy Code' })}
      />
      <VoucherMeta reward={reward} />
    </li>
  )
}

const Progress = ({ data }: { data: ApiRewards }) => {
  const { t, language, currency } = useLocale()
  const { done, total, available } = rewardIndicator(data)
  const amount = formatPrice(data.rewardValue, language, currency)
  const atMilestone = done === 0 && data.qualifyingOrders > 0
  const percent = new Intl.NumberFormat(language === 'ar' ? 'ar-QA-u-nu-latn' : 'en-GB', { style: 'percent', maximumFractionDigits: 2 }).format(done / total)
  const counted = t('profile.rewards.completed', { defaultValue: '{{done}} of {{total}} orders completed', done, total })

  // The bar starts empty and moves to the server's figure (and to a new one when it changes).
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(done / total))
    return () => cancelAnimationFrame(frame)
  }, [done, total])

  return (
    <div className="profile-card rewards-progress">
      {atMilestone && (
        <p className="rewards-progress__reached">
          <Check size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>
            {t('profile.rewards.reached', {
              defaultValue: 'Milestone reached: {{orders}} orders completed. Your next cycle towards order {{next}} has started.',
              orders: data.qualifyingOrders,
              next: data.nextMilestone,
            })}
          </span>
        </p>
      )}
      <div className="rewards-progress__head">
        <p className="rewards-progress__count">{counted}</p>
        <span className="rewards-progress__percent">{percent}</span>
      </div>
      <div className="rewards-bar" role="progressbar" aria-label={counted} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="rewards-bar__fill" style={{ width: `${shown * 100}%` }} />
      </div>
      <p className="rewards-progress__message">
        {t('profile.rewards.remaining', { defaultValue: '{{count}} more orders to unlock your {{amount}} reward!', count: data.ordersRemaining, amount })}
      </p>
      <dl className="rewards-progress__facts">
        <div>
          <dt>{t('profile.rewards.totalOrders', { defaultValue: 'Qualifying orders' })}</dt>
          <dd>{data.qualifyingOrders}</dd>
        </div>
        <div>
          <dt>{t('profile.rewards.ordersRemaining', { defaultValue: 'Orders remaining' })}</dt>
          <dd>{data.ordersRemaining}</dd>
        </div>
        <div>
          <dt>{t('profile.rewards.nextReward', { defaultValue: 'Next reward' })}</dt>
          <dd>{amount}</dd>
        </div>
        <div>
          <dt>{t('profile.rewards.availableVouchers', { defaultValue: 'Available vouchers' })}</dt>
          <dd>{available}</dd>
        </div>
      </dl>
    </div>
  )
}

/** My Rewards: loyalty progress and the customer's own vouchers, all from the server. */
export const MyRewards = () => {
  const { t } = useLocale()
  const userId = useAuth().user?.id
  const { data, failed } = useRewards()

  // Opening the page always asks for the latest figures.
  useEffect(() => {
    if (userId) refreshRewards(userId, true)
  }, [userId])

  const spotlight = data?.rewards.find((reward) => reward.status === 'available')
  const history = data?.rewards.filter((reward) => reward !== spotlight) ?? []

  return (
    <ProfileSection
      title={t('profile.nav.rewards', { defaultValue: 'My Rewards' })}
      description={
        data
          ? t('profile.rewards.description', { defaultValue: 'Complete {{total}} qualifying orders and unlock your next reward.', total: data.ordersPerReward })
          : undefined
      }
    >
      {!data && failed ? (
        <div className="profile-card profile-error" role="alert">
          <p className="profile-error__title">{t('profile.rewards.loadError', { defaultValue: 'We could not load your rewards.' })}</p>
          <button type="button" className="profile-button profile-button--secondary" onClick={() => userId && refreshRewards(userId, true)}>
            <RotateCw size={15} strokeWidth={1.8} aria-hidden="true" />
            {t('profile.retry', { defaultValue: 'Try again' })}
          </button>
        </div>
      ) : !data ? (
        <div className="profile-card profile-loading" aria-busy="true">
          <span className="profile-sr-only">{t('profile.rewards.loading', { defaultValue: 'Loading your rewards…' })}</span>
          <span className="profile-skeleton profile-skeleton--title" />
          <span className="profile-skeleton profile-skeleton--line" />
        </div>
      ) : (
        <>
          {spotlight && <Unlocked key={spotlight.code} reward={spotlight} justUnlocked={spotlight.milestone === data.qualifyingOrders} />}
          <Progress data={data} />
          <p className="rewards-note">
            {t('profile.rewards.rules', {
              defaultValue: 'Paid orders placed on the website count; cancelled, unpaid and refunded orders do not. Enter a voucher code at checkout. One code per order.',
            })}
          </p>
          {history.length > 0 && (
            <>
              <h3 className="profile-card__title rewards-list__title">{t('profile.rewards.history', { defaultValue: 'Voucher history' })}</h3>
              <ul className="rewards-list">
                {history.map((reward) => (
                  <HistoryItem key={reward.code} reward={reward} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </ProfileSection>
  )
}
