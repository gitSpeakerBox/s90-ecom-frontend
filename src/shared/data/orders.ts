import type { Order } from '../types/order'

/**
 * Orders the Admin keeps in memory for its new-order notifications: every
 * Processing order since the notification starting point (see
 * admin/services/orderNotificationService), plus orders just created in
 * Admin › Manual Order. Admin › Orders, the Dashboard and Sales Reports load
 * their own pages from the server; empty until loaded. The storefront's own
 * Orders page loads the customer's orders separately (user/services/orderService).
 */
export const LOADED_ORDERS: Order[] = []
