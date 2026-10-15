import { recordAuditLog } from '@/lib/audit/log'
import { sendOrderEmails } from '@/lib/email/order-emails'
import { itnParamString, itnSignatureMatches, toCents, type PayfastField } from '@/lib/payfast/core'
import { getPayfastConfig } from '@/lib/payfast/config'
import { isPayfastSource, requestIp } from '@/lib/payfast/source-ip'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/types'

const VALIDATE_TIMEOUT_MS = 15_000

/** PayFast stops resending once it gets a 200; anything else is retried. */
const acknowledge = () => new Response(null, { status: 200 })
const refuse = (status: number) => new Response(null, { status })

async function rejected(reason: string, details: Record<string, Json>) {
  console.warn('[payfast] ITN rejected:', reason, details.order_number ?? '')
  await recordAuditLog({
    action: 'payfast.itn.rejected',
    entity: 'orders',
    entityId: typeof details.order_id === 'string' ? details.order_id : null,
    details: { reason, ...details },
  })
}

/**
 * PayFast Instant Transaction Notification (ITN) handler.
 *
 * An order is marked paid only when all of these hold, in this order:
 *  1. the MD5 signature matches the posted fields (plus the passphrase, only
 *     if one is configured);
 *  2. the request comes from a PayFast server;
 *  3. merchant_id is ours;
 *  4. PayFast's /eng/query/validate answers VALID for the same data;
 *  5. m_payment_id names an existing PayFast order;
 *  6. amount_gross equals the order total to the cent;
 *  7. payment_status is COMPLETE.
 *
 * Without a passphrase the signature only proves the fields were not altered
 * after hashing; anyone can compute it. Checks 2 and 4 are what establish that
 * PayFast sent the notification, so neither may be skipped.
 *
 * Duplicates are safe: the update only applies while payment_status is still
 * 'pending', so a repeated ITN changes nothing and sends no second email.
 */
export async function POST(request: Request) {
  const config = getPayfastConfig()
  if (!config) {
    console.error('[payfast] ITN received but PayFast is not configured')
    return refuse(503)
  }

  let posted: PayfastField[]
  try {
    posted = [...new URLSearchParams(await request.text())]
  } catch {
    return refuse(400)
  }
  const data = Object.fromEntries(posted) as Record<string, string | undefined>
  const orderNumber = data.m_payment_id?.trim() ?? ''
  const pfPaymentId = data.pf_payment_id?.trim() ?? ''

  if (!itnSignatureMatches(posted, config.passphrase)) {
    await rejected('signature_mismatch', { order_number: orderNumber, pf_payment_id: pfPaymentId })
    return refuse(400)
  }

  const ip = requestIp(request.headers)
  if (!(await isPayfastSource(ip))) {
    await rejected('untrusted_source', {
      order_number: orderNumber,
      pf_payment_id: pfPaymentId,
      source_ip: ip,
    })
    return refuse(403)
  }

  if (data.merchant_id?.trim() !== config.merchantId) {
    await rejected('merchant_mismatch', { order_number: orderNumber, pf_payment_id: pfPaymentId })
    return refuse(400)
  }

  let validation: string
  try {
    const response = await fetch(config.validateUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: itnParamString(posted),
      signal: AbortSignal.timeout(VALIDATE_TIMEOUT_MS),
      cache: 'no-store',
    })
    validation = (await response.text()).trim()
    if (!response.ok) throw new Error(`validate answered HTTP ${response.status}`)
  } catch (error) {
    // PayFast unreachable: answer non-200 so the ITN is retried later.
    console.error('[payfast] server validation failed:', (error as Error).message)
    return refuse(502)
  }

  if (validation !== 'VALID') {
    await rejected('server_validation_failed', {
      order_number: orderNumber,
      pf_payment_id: pfPaymentId,
      validation: validation.slice(0, 40),
    })
    return refuse(400)
  }

  // From here PayFast has confirmed the notification is genuine. Business
  // mismatches are acknowledged (resending would not fix them) and left in
  // audit_logs for someone to review; the order stays unpaid.
  const admin = createSupabaseAdminClient()
  const { data: order, error: loadError } = await admin
    .from('orders')
    .select(
      'id, order_number, customer_name, customer_email, customer_phone, customer_address, customer_city, customer_postal_code, items, subtotal, shipping, total, status, payment_method, payment_status'
    )
    .eq('order_number', orderNumber)
    .maybeSingle()

  if (loadError) {
    console.error('[payfast] order lookup failed:', loadError.code, loadError.message)
    return refuse(500)
  }

  const reference: Record<string, Json> = {
    order_number: orderNumber,
    pf_payment_id: pfPaymentId,
    payment_status: data.payment_status ?? null,
    amount_gross: data.amount_gross ?? null,
    payfast_mode: config.mode,
  }

  if (!order || order.payment_method !== 'payfast') {
    await rejected(order ? 'not_a_payfast_order' : 'unknown_order', {
      ...reference,
      order_id: order?.id ?? null,
    })
    return acknowledge()
  }

  const paid = toCents(data.amount_gross ?? '')
  if (paid === null || paid !== toCents(Number(order.total))) {
    await rejected('amount_mismatch', { ...reference, order_id: order.id, expected: order.total })
    return acknowledge()
  }

  if (data.payment_status !== 'COMPLETE') {
    await recordAuditLog({
      action: 'payfast.itn.not_complete',
      entity: 'orders',
      entityId: order.id,
      details: reference,
    })
    return acknowledge()
  }

  const { data: updated, error: updateError } = await admin
    .from('orders')
    .update(
      order.status === 'pending'
        ? { payment_status: 'completed', status: 'paid' }
        : { payment_status: 'completed' }
    )
    .eq('id', order.id)
    .eq('payment_status', 'pending')
    .select('id, status, payment_status')
    .maybeSingle()

  if (updateError) {
    console.error('[payfast] marking order paid failed:', updateError.code, updateError.message)
    return refuse(500)
  }

  if (!updated) {
    // Already completed: a resent ITN, or a second payment for the same order.
    const { data: earlier } = await admin
      .from('audit_logs')
      .select('details')
      .eq('action', 'payfast.payment.completed')
      .eq('entity_id', order.id)
    const known = (earlier ?? []).some((row) => row.details?.pf_payment_id === pfPaymentId)
    if (!known) {
      console.error('[payfast] order already paid; check for a double payment', orderNumber)
    }
    await recordAuditLog({
      action: known ? 'payfast.itn.duplicate' : 'payfast.payment.possible_double_charge',
      entity: 'orders',
      entityId: order.id,
      details: reference,
    })
    return acknowledge()
  }

  await recordAuditLog({
    action: 'payfast.payment.completed',
    entity: 'orders',
    entityId: order.id,
    details: {
      ...reference,
      amount_fee: data.amount_fee ?? null,
      amount_net: data.amount_net ?? null,
    },
  })

  // sendOrderEmails never throws; a mail outage must not undo the payment.
  await sendOrderEmails({ ...order, status: updated.status, payment_status: updated.payment_status })

  return acknowledge()
}
