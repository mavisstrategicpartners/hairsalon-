import 'server-only'

import { jsonError } from '@/lib/api/respond'
import { normaliseRequestedLines, priceOrder, PricingError } from '@/lib/commerce/pricing'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { OrderRow, PaymentMethod } from '@/lib/supabase/types'

function requireField(body: Record<string, unknown>, field: string, max = 200): string {
  const value = body[field]
  if (typeof value !== 'string' || !value.trim()) {
    throw new PricingError(`"${field}" is required.`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new PricingError(`"${field}" must be ${max} characters or fewer.`)
  }
  return trimmed
}

function optionalField(body: Record<string, unknown>, field: string, max = 200): string | null {
  const value = body[field]
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') {
    throw new PricingError(`"${field}" must be a string.`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new PricingError(`"${field}" must be ${max} characters or fewer.`)
  }
  return trimmed || null
}

export type PlacedOrderRow = Omit<OrderRow, 'updated_at'>

/**
 * Guest checkout. Open to the public, but the client only chooses *what* to buy:
 * quantities and slugs. Prices, subtotal, shipping and total are recalculated
 * from Supabase, and status/payment_status are forced to their initial values.
 *
 * Returns the stored order, or a ready-made error response when the insert is
 * refused.
 */
export async function placeOrder(
  body: Record<string, unknown>,
  paymentMethod: PaymentMethod
): Promise<{ order: PlacedOrderRow; itemCount: number } | { response: Response }> {
  const customerEmail = requireField(body, 'customer_email', 320)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) {
    throw new PricingError('"customer_email" must be a valid email address.')
  }

  const lines = normaliseRequestedLines(body.items)
  const priced = await priceOrder(lines)

  const admin = createSupabaseAdminClient()
  const { data, error } = await admin
    .from('orders')
    .insert({
      customer_name: requireField(body, 'customer_name'),
      customer_email: customerEmail,
      customer_phone: optionalField(body, 'customer_phone', 40),
      customer_address: optionalField(body, 'customer_address', 500),
      customer_city: optionalField(body, 'customer_city'),
      customer_postal_code: optionalField(body, 'customer_postal_code', 20),
      items: priced.items,
      subtotal: priced.subtotal,
      shipping: priced.shipping,
      total: priced.total,
      payment_method: paymentMethod,
      // status and payment_status intentionally omitted: the database
      // defaults them to 'pending' and clients may not set them.
    })
    .select(
      'id, order_number, customer_name, customer_email, customer_phone, customer_address, customer_city, customer_postal_code, items, subtotal, shipping, total, status, payment_method, payment_status, created_at'
    )
    .single()

  if (error) {
    // This endpoint is public, so the database message stays in the server
    // log rather than being echoed back with constraint and column names.
    console.error('[orders] insert failed', error.code, error.message)
    if (error.code === '23514' || error.code === '23502') {
      return {
        response: jsonError(
          'Order failed validation. Please check your details and try again.',
          422
        ),
      }
    }
    return { response: jsonError('Order could not be placed.', 502) }
  }

  return { order: data, itemCount: priced.items.length }
}
