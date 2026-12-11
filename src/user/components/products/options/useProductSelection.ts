import { useMemo, useState } from 'react'
import { useLocale } from '../../../context/LocaleContext'
import { formatPrice } from '../../../../shared/utils/formatters'
import { selectableBadgesFor } from '../../../../shared/services/badgeService'
import type { JerseyAddOn, JerseyVersion } from '../../../../shared/constants/jerseyOptions'
import type { Product } from '../../../../shared/types/product'
import {
  addOnOptionsFor,
  allowsNameNumber,
  authenticOptionFor,
  nameNumberPriceFor,
  stadiumOffered,
} from '../../../../shared/services/productOptions'
import {
  effectiveStyleFor,
  personalisationMissing,
  productTotalPrice,
  type BagSelection,
} from './productSelection.model'

/**
 * Option choices for one product (version, badges, name & number, Shorts /
 * Track) and the price shown for them. Only the options the Admin enabled for
 * this product are offered (Admin › Products, stored in MongoDB). Size is kept
 * by the caller: the product page and Quick Add show sizes differently.
 */
export function useProductSelection(product: Product | null | undefined) {
  const { language, currency } = useLocale()

  const [selectedStyle, setSelectedStyle] = useState<JerseyVersion>('stadium')
  const [selectedBadges, setSelectedBadges] = useState<string[]>([])
  const [customName, setCustomName] = useState('')
  const [customNumber, setCustomNumber] = useState('')
  // Name & number printing chosen by the customer (adds the saved price).
  const [wantsPersonalisation, setWantsPersonalisation] = useState(false)
  const [personalisationError, setPersonalisationError] = useState(false)
  // Shorts or Track (one add-on per item), only among the options the Admin enabled.
  const [selectedAddOn, setSelectedAddOn] = useState<JerseyAddOn | null>(null)

  const isJersey = product?.productType === 'jersey'

  // Per-product options set in Admin › Products (stored in MongoDB).
  const canPersonalise = product ? allowsNameNumber(product) : false
  const effectivePersonalExtra = product ? nameNumberPriceFor(product) : 0
  const stadiumAvailable = product ? stadiumOffered(product) : false
  const authenticOption = product ? authenticOptionFor(product) : null
  const authenticExtra = authenticOption?.price ?? 0
  const effectiveStyle = effectiveStyleFor(selectedStyle, stadiumAvailable, Boolean(authenticOption))
  const addOnOptions = useMemo(() => (product ? addOnOptionsFor(product) : []), [product])
  const chosenAddOn = addOnOptions.find((o) => o.id === selectedAddOn) ?? null

  // Selected = the price is added; a name or a number is then required to add to the bag.
  const hasPersonalisation = canPersonalise && wantsPersonalisation

  // Badges the customer can add (Admin › Badges records assigned to this jersey, with their saved prices).
  const selectableBadges = useMemo(() => selectableBadgesFor(product), [product])
  const chosenBadges = selectableBadges.filter((b) => selectedBadges.includes(b.id))
  const chosenBadgesTotal = chosenBadges.reduce((s, b) => s + b.price, 0)

  const totalPrice = useMemo(
    () =>
      productTotalPrice({
        basePrice: product?.price || 0,
        isJersey,
        style: effectiveStyle,
        authenticExtra,
        badgesTotal: chosenBadgesTotal,
        personalised: hasPersonalisation,
        personalisationExtra: effectivePersonalExtra,
        addOn: chosenAddOn,
      }),
    [product, isJersey, effectiveStyle, authenticExtra, chosenBadgesTotal, hasPersonalisation, effectivePersonalExtra, chosenAddOn]
  )

  const toggleBadgeSelection = (badgeId: string) => {
    setSelectedBadges((prev) =>
      prev.includes(badgeId) ? prev.filter((b) => b !== badgeId) : [...prev, badgeId]
    )
  }

  /** False (and the notice shown) when name & number is ticked but both are empty. */
  const checkPersonalisation = (): boolean => {
    if (personalisationMissing({ personalised: hasPersonalisation, name: customName, number: customNumber })) {
      setPersonalisationError(true)
      return false
    }
    setPersonalisationError(false)
    return true
  }

  /** The current choices with the given size, for the cart line. */
  const selectionWithSize = (size: string | number | null): BagSelection => ({
    size,
    style: effectiveStyle,
    badges: chosenBadges,
    personalised: hasPersonalisation,
    name: customName,
    number: customNumber,
    addOn: chosenAddOn,
  })

  /** Back to the defaults (Stadium, nothing added). */
  const reset = () => {
    setSelectedStyle('stadium')
    setSelectedBadges([])
    setCustomName('')
    setCustomNumber('')
    setWantsPersonalisation(false)
    setPersonalisationError(false)
    setSelectedAddOn(null)
  }

  return {
    isJersey,
    style: {
      stadiumAvailable,
      authenticAvailable: Boolean(authenticOption),
      effective: effectiveStyle,
      select: setSelectedStyle,
      formattedAuthenticExtra: formatPrice(authenticExtra, language, currency),
    },
    badges: { selectable: selectableBadges, selectedIds: selectedBadges, toggle: toggleBadgeSelection },
    personalisation: {
      available: canPersonalise,
      wanted: wantsPersonalisation,
      name: customName,
      number: customNumber,
      error: personalisationError,
      formattedExtra: formatPrice(effectivePersonalExtra, language, currency),
      setWanted: (checked: boolean) => {
        setWantsPersonalisation(checked)
        setPersonalisationError(false)
      },
      setName: (value: string) => {
        setCustomName(value.toUpperCase())
        setPersonalisationError(false)
      },
      setNumber: (value: string) => {
        setCustomNumber(value.replace(/[^0-9]/g, ''))
        setPersonalisationError(false)
      },
    },
    addOns: {
      options: addOnOptions,
      selected: selectedAddOn,
      setChecked: (id: JerseyAddOn, checked: boolean) => setSelectedAddOn(checked ? id : null),
    },
    totalPrice,
    formattedTotalPrice: formatPrice(totalPrice, language, currency),
    checkPersonalisation,
    selectionWithSize,
    reset,
  }
}

export type ProductSelection = ReturnType<typeof useProductSelection>
