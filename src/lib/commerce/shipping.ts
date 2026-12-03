/** Every shipped order has a delivery charge. */
export const POSTNET_FEE = 120

export const DELIVERY_LABEL = 'PEP and Shoprite'

export function shippingFor(subtotal: number): number {
  return subtotal > 0 ? POSTNET_FEE : 0
}
