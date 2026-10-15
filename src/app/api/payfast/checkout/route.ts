import { cookies } from 'next/headers'
import { recordAuditLog } from '@/lib/audit/log'
import { jsonError, jsonErrorFrom, jsonOk, readJsonBody } from '@/lib/api/respond'
import {
  ORDER_RECEIPT_COOKIE,
  ORDER_RECEIPT_MAX_AGE,
  orderReceiptValue,
} from '@/lib/commerce/order-receipt'
import { placeOrder } from '@/lib/commerce/place-order'
import { checkoutSignature, formatAmount, type PayfastField } from '@/lib/payfast/core'
import { browserOrigin, getPayfastConfig, siteBaseUrl } from '@/lib/payfast/config'

const clip = (value: string, max: number) => value.trim().slice(0, max).trim()

/**
 * PayFast hosted checkout. Stores the order exactly like EFT checkout (prices,
 * shipping and total recalculated from Supabase, payment_status 'pending'),
 * then returns the signed form the browser posts to PayFast.
 *
 * Nothing here marks an order paid. That only happens in /api/payfast/notify
 * after PayFast's ITN passes every check; the return URL carries no authority.
 * Order emails are sent from there too, once the payment is confirmed.
 */
export async function POST(request: Request) {
  try {
    const config = getPayfastConfig()
    if (!config) {
      return jsonError('PayFast payments are not available right now. Please choose EFT.', 503)
    }

    const body = await readJsonBody(request)
    const placed = await placeOrder(body, 'payfast')
    if ('response' in placed) return placed.response
    const { order, itemCount } = placed

    await recordAuditLog({
      action: 'order.created',
      entity: 'orders',
      entityId: order.id,
      details: {
        order_number: order.order_number,
        total: order.total,
        line_count: itemCount,
        payment_method: 'payfast',
        payfast_mode: config.mode,
      },
    })

    const base = siteBaseUrl(request)
    // Return and cancel stay on the origin that wrote sessionStorage. The
    // notify URL stays on the public site so PayFast can reach it.
    const origin = browserOrigin(request)
    const orderParam = encodeURIComponent(order.order_number)
    const [firstName, ...rest] = order.customer_name.trim().split(/\s+/)
    const email = order.customer_email.trim()

    // Attribute order matters for the signature: this is the order of the
    // PayFast "Custom Integration" field list. Blank fields are dropped.
    const fields: PayfastField[] = (
      [
        ['merchant_id', config.merchantId],
        ['merchant_key', config.merchantKey],
        ['return_url', `${origin}/order-confirmation?order=${orderParam}&payment=payfast`],
        ['cancel_url', `${origin}/checkout?payment=cancelled&order=${orderParam}`],
        ['notify_url', `${base}/api/payfast/notify`],
        ['name_first', clip(firstName ?? '', 100)],
        ['name_last', clip(rest.join(' '), 100)],
        ['email_address', email.length <= 100 ? email : ''],
        ['m_payment_id', order.order_number],
        ['amount', formatAmount(order.total)],
        ['item_name', clip(`Biana HAIR order ${order.order_number}`, 100)],
      ] as PayfastField[]
    ).filter(([, value]) => value.trim() !== '')

    const signature = checkoutSignature(fields, config.passphrase)
    const receipt = orderReceiptValue(order.order_number)
    if (receipt) {
      try {
        const jar = await cookies()
        const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
        jar.set(ORDER_RECEIPT_COOKIE, receipt, {
          httpOnly: true,
          sameSite: 'lax',
          secure: forwardedProto === 'https' || new URL(request.url).protocol === 'https:',
          path: '/',
          maxAge: ORDER_RECEIPT_MAX_AGE,
        })
      } catch {
        // The signed form still works. The confirmation page can load the
        // order with the checkout email when the receipt cookie is missing.
        console.error('[payfast] order receipt cookie was not set')
      }
    }

    return jsonOk(
      {
        order: {
          id: order.id,
          order_number: order.order_number,
          customer_name: order.customer_name,
          customer_email: order.customer_email,
          customer_address: order.customer_address,
          customer_city: order.customer_city,
          customer_postal_code: order.customer_postal_code,
          items: order.items,
          subtotal: order.subtotal,
          shipping: order.shipping,
          total: order.total,
          status: order.status,
          payment_method: order.payment_method,
          payment_status: order.payment_status,
          created_at: order.created_at,
        },
        payfast: {
          action: config.processUrl,
          fields: [...fields, ['signature', signature]],
        },
      },
      201
    )
  } catch (error) {
    return jsonErrorFrom(error, 'Order could not be placed.')
  }
}
