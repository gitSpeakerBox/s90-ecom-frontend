import type { ReactNode } from 'react'
import {
  Banknote,
  CreditCard,
  Link2,
  Smartphone,
  Ban,
  CircleCheck,
  Clock,
  Eye,
  EyeOff,
  Package,
  Truck,
  MapPin,
  Hourglass,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { OrderStatus } from '../../shared/types/order'
import type { PaymentStatus, Tone } from '../types/admin'
import { ORDER_STATUS_META } from '../utils/status'
import './StatusBadge.css'

interface BadgeProps {
  tone?: Tone
  icon?: LucideIcon
  dotColor?: string
  title?: string
  className?: string
  children: ReactNode
}

/** Generic badge. Meaning is always carried by text (+ icon), never colour alone. */
export function Badge({ tone = 'neutral', icon: Icon, dotColor, title, className, children }: BadgeProps) {
  return (
    <span className={`adm-badge adm-badge--${tone}${className ? ` ${className}` : ''}`} title={title}>
      {Icon ? (
        <Icon size={13} strokeWidth={2} aria-hidden="true" />
      ) : dotColor ? (
        <span className="adm-badge__dot" style={{ background: dotColor }} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  )
}

const ORDER_ICONS: Record<OrderStatus, LucideIcon> = {
  Processing: Clock,
  Packed: Package,
  Shipped: Truck,
  'Out for delivery': MapPin,
  Delivered: CircleCheck,
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status]
  return (
    <Badge tone={meta.tone} icon={ORDER_ICONS[status]}>
      {meta.label}
    </Badge>
  )
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  if (status === 'Awaiting payment') {
    return (
      <Badge tone="info" icon={Clock} title="Online payment not confirmed yet (e.g. payment link sent)">
        Awaiting payment
      </Badge>
    )
  }
  return status === 'Paid' ? (
    <Badge tone="success" icon={Wallet} title="Payment recorded or derived from the payment method">
      Paid
    </Badge>
  ) : (
    <Badge tone="warning" icon={Hourglass} title="Cash on delivery — collected on delivery">
      Unpaid · COD
    </Badge>
  )
}

/** Product-level storefront availability. */
export function ProductStatusBadge({
  blocked,
  status,
}: {
  blocked: boolean
  status?: 'draft' | 'active' | 'blocked'
}) {
  if (status === 'blocked' || blocked) {
    return (
      <Badge tone="danger" icon={Ban}>
        Blocked
      </Badge>
    )
  }
  if (status === 'draft') {
    return (
      <Badge tone="neutral" icon={EyeOff}>
        Draft
      </Badge>
    )
  }
  return (
    <Badge tone="success" icon={CircleCheck}>
      Active
    </Badge>
  )
}

export function VisibilityBadge({ visible, hiddenLabel = 'Hidden' }: { visible: boolean; hiddenLabel?: string }) {
  return visible ? (
    <Badge tone="success" icon={Eye}>
      Visible
    </Badge>
  ) : (
    <Badge tone="neutral" icon={EyeOff}>
      {hiddenLabel}
    </Badge>
  )
}

/**
 * Payment method of an order as a small badge (Orders list). Shows only the
 * method, never the payment status. Each method has its own subtle colour.
 */
const PAYMENT_METHOD_STYLES: { test: RegExp; label: (raw: string) => string; tone: Tone; icon: LucideIcon }[] = [
  { test: /apple\s*pay/i, label: () => 'Apple Pay', tone: 'neutral', icon: Smartphone },
  { test: /link/i, label: () => 'Link Payment', tone: 'violet', icon: Link2 },
  { test: /cash on delivery|^cod$/i, label: () => 'Cash on Delivery', tone: 'success', icon: Banknote },
  {
    test: /card/i,
    // "Credit Card (Visa)" keeps its card brand.
    label: (raw) => {
      const brand = /\(([^)]+)\)/.exec(raw)?.[1]
      return brand ? `Card · ${brand}` : 'Card Payment'
    },
    tone: 'info',
    icon: CreditCard,
  },
]

export function PaymentMethodBadge({ method }: { method: string }) {
  const style = PAYMENT_METHOD_STYLES.find((m) => m.test.test(method))
  if (!style) {
    return (
      <Badge tone="neutral" icon={CreditCard} title={method} className="adm-badge--method">
        <span className="adm-badge__text">{method || '—'}</span>
      </Badge>
    )
  }
  return (
    <Badge tone={style.tone} icon={style.icon} title={style.label(method)} className="adm-badge--method">
      <span className="adm-badge__text">{style.label(method)}</span>
    </Badge>
  )
}
