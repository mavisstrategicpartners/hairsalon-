import 'server-only'

import { cookies } from 'next/headers'
import { orderNumberFromReceipt, signOrderReceipt } from '@/lib/commerce/confirmation-access'
import type { PlacedOrder } from '@/lib/commerce/eft'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { supabaseServiceRoleKey } from '@/lib/supabase/env'
import type { OrderItemSnapshot } from '@/lib/supabase/types'

/** httpOnly receipt set when checkout starts. Not a payment proof. */
export const ORDER_RECEIPT_COOKIE = 'biana_order_receipt'

/** Long enough for a hosted PayFast payment, short enough to expire after. */
export const ORDER_RECEIPT_MAX_AGE = 60 * 60 * 2

export function orderReceiptValue(orderNumber: string): string | null {
  try {
    return signOrderReceipt(orderNumber, supabaseServiceRoleKey())
  } catch {
    return null
  }
}

/**
 * The order named in the confirmation URL, but only when this browser just
 * checked it out. The cookie is the order number plus a server signature, so
 * knowing a sequential order number is not enough.
 */
export async function readReceiptOrder(
  orderNumber: string | null | undefined
): Promise<PlacedOrder | null> {
  if (!orderNumber) return null
  try {
    const jar = await cookies()
    const receiptOrder = orderNumberFromReceipt(
      jar.get(ORDER_RECEIPT_COOKIE)?.value,
      supabaseServiceRoleKey()
    )
    if (receiptOrder !== orderNumber) return null

    const admin = createSupabaseAdminClient()
    const { data, error } = await admin
      .from('orders')
      .select(
        'order_number, customer_name, customer_email, customer_address, customer_city, customer_postal_code, items, subtotal, shipping, total, status, payment_method, payment_status, created_at'
      )
      .eq('order_number', orderNumber)
      .maybeSingle()

    if (error || !data) return null

    const items = (data.items ?? []) as OrderItemSnapshot[]
    return {
      id: data.order_number,
      order_number: data.order_number,
      customer_name: data.customer_name,
      customer_email: data.customer_email,
      customer_address: data.customer_address,
      customer_city: data.customer_city,
      customer_postal_code: data.customer_postal_code,
      items,
      subtotal: data.subtotal,
      shipping: data.shipping,
      total: data.total,
      status: data.status,
      payment_method: data.payment_method,
      payment_status: data.payment_status,
      created_at: data.created_at,
    }
  } catch {
    console.error('[orders] receipt lookup failed')
    return null
  }
}
