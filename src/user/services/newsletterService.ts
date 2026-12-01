export interface NewsletterSubscriptionResult {
  success: boolean
  message: string
  messageKey?: string
}

/**
 * Newsletter subscription. Validates the email on the client; the actual
 * subscription will be sent to the backend once it is connected.
 */
export const subscribeToNewsletter = async (
  email: string
): Promise<NewsletterSubscriptionResult> => {
  const trimmed = email.trim()

  if (!trimmed) {
    return {
      success: false,
      message: 'Please enter your email address.',
      messageKey: 'footer.newsletterErrorEmpty',
    }
  }

  // Client-side email validation regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(trimmed)) {
    return {
      success: false,
      message: 'Please enter a valid email address.',
      messageKey: 'footer.newsletterErrorInvalid',
    }
  }

  // Integration point for the newsletter API. Nothing is connected yet, so the
  // subscription is not recorded and no success is reported.
  return {
    success: false,
    message: 'Newsletter sign-up is not available yet. Please try again later.',
    messageKey: 'footer.newsletterUnavailable',
  }
}

