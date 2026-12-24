import { useMemo } from 'react'
import { useLocale } from '../context/LocaleContext'
import { phoneDialCountries, useStorefrontCountries } from '../../shared/services/countryService'

/**
 * The dial codes a phone field offers: the admin-added storefront countries
 * (Admin › Settings › Shipping & Delivery), followed by every other country
 * when Admin › Settings › International Access is on. Once that list has loaded, a
 * selected dial code that is not offered moves to the first offered one, so
 * the select never shows a value the state does not hold.
 */
export function usePhoneDialCountries(dialCode: string, setDialCode: (dial: string) => void) {
  const { countries, countriesLoaded } = useLocale()
  const { internationalAccess } = useStorefrontCountries()
  const list = useMemo(() => phoneDialCountries(countries, internationalAccess), [countries, internationalAccess])
  if (countriesLoaded && list.length > 0 && !list.some((c) => c.dialCode === dialCode)) {
    setDialCode(list[0].dialCode)
  }
  return list
}
