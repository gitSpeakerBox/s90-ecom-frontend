import { AlertCircle } from 'lucide-react'

/** A field's (or the order's) error message under it; nothing when there is none. */
export function CheckoutFieldError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div className="checkout-field-error" role="alert">
      <AlertCircle size={13} />
      <span>{message}</span>
    </div>
  )
}
