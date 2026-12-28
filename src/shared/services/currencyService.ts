/**
 * Currency conversion service for S90 Ecommerce.
 *
 * Provides pure, deterministic currency conversion functions between
 * base product catalog currency (QAR) and target display currencies.
 */

import {
  BASE_CURRENCY,
  CURRENCY_CONFIG,
  DEFAULT_FALLBACK_RATE,
  type SupportedCurrency,
} from '../constants/currency'

/** Rate from QAR, symbol and decimals of one currency. */
export interface CurrencyInfo {
  code: string
  symbol: string
  rateFromBase: number
  decimals: number
}

/**
 * Currencies of the delivery countries configured in Admin › Settings ›
 * Shipping & Delivery (GET /api/settings/shipping/countries). They take
 * precedence over the built-in table, which only covers currencies no
 * configured country uses (e.g. Admin reports in USD / GBP).
 */
const configured = new Map<string, CurrencyInfo>()

/** Replaces the configured currencies with the server's (called when the country list loads). */
export function registerCurrencies(list: CurrencyInfo[]): void {
  configured.clear()
  for (const c of list) {
    if (c.code && c.rateFromBase > 0) configured.set(c.code.toUpperCase(), c)
  }
}

/** Rate, symbol and decimals for a currency: configured first, then the built-in table. */
export function currencyInfo(code: string): CurrencyInfo | undefined {
  const key = String(code || '').toUpperCase()
  const found = configured.get(key)
  if (found) return found
  const builtIn = CURRENCY_CONFIG[key as SupportedCurrency]
  return builtIn ? { code: builtIn.code, symbol: builtIn.symbol, rateFromBase: builtIn.rateFromBase, decimals: builtIn.decimals } : undefined
}

/** Decimal places a currency is shown with (2 when unknown). */
export function currencyDecimals(code: string): number {
  return currencyInfo(code)?.decimals ?? 2
}

/**
 * True when both currencies have a known rate (or are the same), so an
 * amount can really be converted between them.
 */
export function canConvertCurrency(targetCurrency: string, baseCurrency: string = BASE_CURRENCY): boolean {
  if (String(targetCurrency).toUpperCase() === String(baseCurrency).toUpperCase()) return true
  const target = currencyInfo(targetCurrency)
  const base = currencyInfo(baseCurrency)
  return !!target && !!base && target.rateFromBase > 0 && base.rateFromBase > 0
}

/**
 * Returns the exchange rate from base currency (QAR) to the target currency.
 * When either currency has no known rate this is DEFAULT_FALLBACK_RATE (1):
 * check canConvertCurrency() before showing the result under the target currency.
 */
export function getExchangeRate(
  targetCurrency: string,
  baseCurrency: string = BASE_CURRENCY
): number {
  if (targetCurrency === baseCurrency) return 1.0

  const targetConfig = currencyInfo(targetCurrency)
  const baseConfig = currencyInfo(baseCurrency)

  const rateTarget = targetConfig ? targetConfig.rateFromBase : DEFAULT_FALLBACK_RATE
  const rateBase = baseConfig ? baseConfig.rateFromBase : DEFAULT_FALLBACK_RATE

  if (rateBase <= 0) return DEFAULT_FALLBACK_RATE

  return rateTarget / rateBase
}

/**
 * Converts a numerical amount from a base currency (default QAR) to target currency.
 * Avoids double conversion by assuming inputs represent base currency unless specified.
 */
export function convertCurrency(
  amount: number,
  targetCurrency: string,
  baseCurrency: string = BASE_CURRENCY
): number {
  if (!amount || isNaN(amount)) return 0
  if (targetCurrency === baseCurrency) return amount

  const rate = getExchangeRate(targetCurrency, baseCurrency)
  const converted = amount * rate

  // Determine decimal precision (e.g. OMR uses 3 decimals, others use 2)
  const decimals = currencyDecimals(targetCurrency)
  const factor = 10 ** decimals

  return Math.round(converted * factor) / factor
}

