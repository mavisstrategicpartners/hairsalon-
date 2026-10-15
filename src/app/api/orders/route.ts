import { recordAuditLog } from '@/lib/audit/log'
import { jsonErrorFrom, jsonOk, readJsonBody } from '@/lib/api/respond'
import { placeOrder } from '@/lib/commerce/place-order'
import { PricingError } from '@/lib/commerce/pricing'
import { sendOrderEmails } from '@/lib/email/order-emails'

/**
 * EFT guest checkout. Card and instant-EFT payments go through
 * POST /api/payfast/checkout instead, which shares the same order logic.
 */
export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request)

    const paymentMethod = (body.payment_method ?? 'eft') as unknown
    if (paymentMethod !== 'eft') {
      throw new PricingError('Only EFT payment is supported.')
    }

    const placed = await placeOrder(body, 'eft')
    if ('response' in placed) return placed.response
    const { order: data, itemCount } = placed

    await recordAuditLog({
      action: 'order.created',
      entity: 'orders',
      entityId: data.id,
      details: {
        order_number: data.order_number,
        total: data.total,
        line_count: itemCount,
      },
    })

    // The order is already committed. sendOrderEmails never throws, so a mail
    // outage degrades to a logged warning instead of losing the order.
    const emails = await sendOrderEmails(data)

    // Returned to the customer who just placed the order: their own delivery
    // details plus the server-calculated money. No other order is readable.
    return jsonOk(
      {
        id: data.id,
        order_number: data.order_number,
        customer_name: data.customer_name,
        customer_address: data.customer_address,
        customer_city: data.customer_city,
        customer_postal_code: data.customer_postal_code,
        items: data.items,
        subtotal: data.subtotal,
        shipping: data.shipping,
        total: data.total,
        status: data.status,
        payment_method: data.payment_method,
        payment_status: data.payment_status,
        created_at: data.created_at,
        confirmation_email: emails.customer,
      },
      201
    )
  } catch (error) {
    return jsonErrorFrom(error, 'Order could not be placed.')
  }
}

// Order listing lives at GET /api/admin/orders so there is a single admin
// surface. This route is public and only accepts order creation.
