import type { Order } from '../types/order'

/**
 * Orders loaded from the backend for the Admin (GET /api/admin/orders, plus
 * orders just created in Admin › Manual Order). Read by the Admin's Orders,
 * analytics and sales report pages; empty until loaded. The storefront's own
 * Orders page loads the customer's orders separately (user/services/orderService).
 */
export const LOADED_ORDERS: Order[] = []
