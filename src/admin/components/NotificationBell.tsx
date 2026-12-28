import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useAdminData } from '../context/AdminDataContext'
import { useNewOrders } from '../hooks/useNewOrders'
import { markOrdersRead } from '../services/orderNotificationService'
import { listNewOrders } from '../services/orderAdminService'
import { adminPath } from '../routes/navConfig'
import type { Order } from '../../shared/types/order'
import { OrderStatusBadge } from './StatusBadge'
import './NotificationBell.css'

/** Newest orders listed in the panel; the rest are reached through Orders. */
const PANEL_LIMIT = 10

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

function orderDate(o: Order): string {
  const date = o.createdAt ? new Date(o.createdAt) : null
  return date && !Number.isNaN(date.getTime()) ? dateFmt.format(date) : o.date
}

/**
 * Top bar bell: the same new orders and read state as the sidebar badge and the
 * Orders page (orderNotificationService); it loads nothing itself.
 */
export function NotificationBell() {
  const { commit, ordersError, ordersLoading, ordersLoaded, refreshOrders } = useAdminData()
  const navigate = useNavigate()
  const { key: locationKey } = useLocation()
  // Open only for the page it was opened on: any navigation closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  const open = openedOn === locationKey
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const unread = useNewOrders()
  const unreadIds = new Set(unread.map((o) => o.id))
  const recent = listNewOrders().slice(0, PANEL_LIMIT)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenedOn(null)
      buttonRef.current?.focus()
    }
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenedOn(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const markRead = (ids: string[]) =>
    commit(() => {
      markOrdersRead(ids)
    })

  const openOrder = (id: string) => {
    markRead([id])
    setOpenedOn(null)
    navigate(`${adminPath('orders')}?order=${encodeURIComponent(id)}`)
  }

  return (
    <div className="adm-notify" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="adm-icon-btn adm-icon-btn--bordered adm-notify__button"
        onClick={() => setOpenedOn(open ? null : locationKey)}
        aria-label={unread.length > 0 ? `Order notifications, ${unread.length} unread` : 'Order notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={18} aria-hidden="true" />
        {unread.length > 0 && (
          <span className="adm-notify__count adm-num" aria-hidden="true">
            {unread.length > 99 ? '99+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="adm-notify__panel" role="dialog" aria-label="Order notifications">
          <div className="adm-notify__head">
            <strong>New orders</strong>
            {unread.length > 0 && (
              <button type="button" className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => markRead(unread.map((o) => o.id))}>
                Mark all as read
              </button>
            )}
          </div>

          {ordersError && (
            <div className="adm-notify__error" role="alert">
              <span>Could not check for new orders. {ordersError}</span>
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => void refreshOrders()} disabled={ordersLoading}>
                Retry
              </button>
            </div>
          )}

          {recent.length === 0 ? (
            !ordersError && <p className="adm-notify__empty">{ordersLoaded ? 'No new orders.' : 'Loading orders…'}</p>
          ) : (
            <ul className="adm-notify__list">
              {recent.map((o) => (
                <li key={o.id}>
                  <button type="button" className={`adm-notify__item${unreadIds.has(o.id) ? ' is-unread' : ''}`} onClick={() => openOrder(o.id)}>
                    <span className="adm-notify__row">
                      <span className="adm-notify__id adm-num">
                        {o.id}
                        {unreadIds.has(o.id) && <span className="adm-notify__dot" role="img" aria-label="Unread" />}
                      </span>
                      <OrderStatusBadge status={o.status} />
                    </span>
                    <span className="adm-notify__date adm-num">{orderDate(o)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            className="adm-notify__all"
            onClick={() => {
              setOpenedOn(null)
              navigate(adminPath('orders'))
            }}
          >
            View all orders
          </button>
        </div>
      )}
    </div>
  )
}
