import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import type { FormMessage } from '../usePersonalInfoForm'

/** Title, short description and the section body (one per sidebar item). */
export const ProfileSection = ({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}) => (
  <section className="profile-section" aria-labelledby="profile-section-title">
    <header className="profile-section__header">
      <div className="profile-section__heading">
        <h2 id="profile-section-title" className="profile-section__title">
          {title}
        </h2>
        {description && <p className="profile-section__description">{description}</p>}
      </div>
      {actions && <div className="profile-section__actions">{actions}</div>}
    </header>
    {children}
  </section>
)

const NOTICE_ICONS = { success: CircleCheck, error: CircleAlert, info: Info }

/** Inline status line: success / error after a save, or information (e.g. a feature not available yet). */
export const ProfileNotice = ({ message }: { message: FormMessage }) => {
  const Icon = NOTICE_ICONS[message.type]
  return (
    <p className={`profile-notice profile-notice--${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
      <Icon size={16} strokeWidth={1.8} aria-hidden="true" className="profile-notice__icon" />
      <span>{message.text}</span>
    </p>
  )
}
