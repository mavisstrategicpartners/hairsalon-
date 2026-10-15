'use client'

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useCartStore } from '@/lib/store'
import {
  parseStoredOrder,
  readStoredOrderJson,
  storedOrderEmail,
  storeOrder,
  type BankDetails,
  type PlacedOrder,
} from '@/lib/commerce/eft'
import { DELIVERY_LABEL } from '@/lib/commerce/shipping'
import { formatZar } from '@/data/catalog'
import { PageHeader } from '@/components/site/PageHeader'
import { ActionButton, buttonClass } from '@/components/site/Button'

/** The stored order never changes while the page is open. */
const subscribe = () => () => {}
/** `undefined` on the server marks "not hydrated yet", distinct from "missing". */
const getServerSnapshot = () => undefined

/** About two minutes of checking for PayFast's confirmation. */
const POLL_INTERVAL_MS = 4000
const POLL_ATTEMPTS = 30

type LookupOrder = {
  order_number: string
  customer_name: string
  customer_address?: string | null
  customer_city?: string | null
  customer_postal_code?: string | null
  items: PlacedOrder['items']
  subtotal: number
  shipping: number
  total: number
  status: string
  payment_method: string
  payment_status: string
  created_at: string
}

function toPlacedOrder(email: string, data: LookupOrder): PlacedOrder {
  return {
    id: data.order_number,
    order_number: data.order_number,
    customer_name: data.customer_name,
    customer_email: email,
    customer_address: data.customer_address ?? null,
    customer_city: data.customer_city ?? null,
    customer_postal_code: data.customer_postal_code ?? null,
    items: (data.items ?? []).map((item) => ({
      product_id: item.product_id ?? null,
      kind: item.kind === 'service' ? 'service' : 'product',
      slug: item.slug,
      name: item.name,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.line_total,
      length: item.length ?? null,
    })),
    subtotal: data.subtotal,
    shipping: data.shipping,
    total: data.total,
    status: data.status,
    payment_method: data.payment_method,
    payment_status: data.payment_status,
    created_at: data.created_at,
  }
}

async function fetchPlacedOrder(
  orderNumber: string,
  email: string
): Promise<{ ok: true; order: PlacedOrder } | { ok: false; message: string }> {
  try {
    const response = await fetch(
      `/api/orders/${encodeURIComponent(orderNumber)}?email=${encodeURIComponent(email)}`,
      { cache: 'no-store' }
    )
    const body = (await response.json().catch(() => null)) as { data?: LookupOrder } | null
    if (!response.ok || !body?.data?.order_number) {
      return { ok: false, message: 'We could not find an order with that email.' }
    }
    return { ok: true, order: toPlacedOrder(email, body.data) }
  } catch {
    return { ok: false, message: 'We could not load this order. Please try again.' }
  }
}

export function OrderConfirmation({
  bank,
  rememberedOrder = null,
}: {
  bank: BankDetails
  rememberedOrder?: PlacedOrder | null
}) {
  const searchParams = useSearchParams()
  const orderNumber = searchParams.get('order')
  const raw = useSyncExternalStore(subscribe, readStoredOrderJson, getServerSnapshot)
  const stored = useMemo(() => parseStoredOrder(raw, orderNumber), [raw, orderNumber])
  const remembered =
    raw !== undefined &&
    rememberedOrder &&
    (!orderNumber || rememberedOrder.order_number === orderNumber)
      ? rememberedOrder
      : null
  const [fetched, setFetched] = useState<PlacedOrder | null>(null)
  const [emailInput, setEmailInput] = useState('')
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const order = stored ?? remembered ?? fetched
  const savedEmail = storedOrderEmail(raw)
  const clearCart = useCartStore((state) => state.clearCart)
  const isPayfast = order?.payment_method === 'payfast'
  const [confirmedStatus, setConfirmedStatus] = useState<string | null>(null)
  const [stoppedPolling, setStoppedPolling] = useState(false)
  const paymentStatus = confirmedStatus ?? order?.payment_status

  // A saved order from this browser can name a different order number after a
  // return to another origin. Its email is still the right key for this one.
  useEffect(() => {
    if (raw === undefined || stored || remembered || fetched || !orderNumber || !savedEmail) return
    let cancelled = false
    void fetchPlacedOrder(orderNumber, savedEmail).then((result) => {
      if (cancelled) return
      if (result.ok) {
        storeOrder(result.order)
        setFetched(result.order)
        return
      }
      setEmailInput(savedEmail)
      setLookupError(result.message)
    })
    return () => {
      cancelled = true
    }
  }, [raw, stored, remembered, fetched, orderNumber, savedEmail])

  // PayFast only sends customers to the return URL after a successful payment,
  // so the bag can go. Whether the order is paid is still decided by the ITN.
  const returnedFromPayfast = isPayfast && searchParams.get('payment') === 'payfast'
  useEffect(() => {
    if (returnedFromPayfast) clearCart()
  }, [returnedFromPayfast, clearCart])

  const pollEmail = isPayfast && order?.payment_status !== 'completed' ? order?.customer_email : null
  useEffect(() => {
    if (!pollEmail || !order) return
    let attempts = 0
    const url = `/api/orders/${encodeURIComponent(order.order_number)}?email=${encodeURIComponent(pollEmail)}`
    const timer = window.setInterval(async () => {
      attempts += 1
      try {
        const response = await fetch(url, { cache: 'no-store' })
        const body = (await response.json().catch(() => null)) as
          | { data?: { payment_status?: string } }
          | null
        if (body?.data?.payment_status === 'completed') {
          setConfirmedStatus('completed')
          window.clearInterval(timer)
          return
        }
      } catch {
        // Keep trying until the attempts run out.
      }
      if (attempts >= POLL_ATTEMPTS) {
        setStoppedPolling(true)
        window.clearInterval(timer)
      }
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [pollEmail, order])

  if (!order && (raw === undefined || (Boolean(orderNumber && savedEmail) && !lookupError))) {
    return <p className="bg-white px-6 py-16 text-muted-foreground">Loading order details...</p>
  }

  if (!order && orderNumber) {
    const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      setSubmitting(true)
      setLookupError(null)
      const result = await fetchPlacedOrder(orderNumber, emailInput.trim())
      if (!result.ok) {
        setLookupError(result.message)
        setSubmitting(false)
        return
      }
      storeOrder(result.order)
      setFetched(result.order)
      setSubmitting(false)
    }

    return (
      <div className="bg-white">
        <PageHeader
          eyebrow="Order"
          title="View your order"
          intro={`Enter the email address you used at checkout to view order ${orderNumber}.`}
        />
        <form onSubmit={onSubmit} className="mx-auto max-w-[900px] space-y-6 px-6 py-14">
          <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
            <label className="label-mono text-faint" htmlFor="order-email">
              Email
            </label>
            <input
              id="order-email"
              required
              type="email"
              autoComplete="email"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707]"
            />
            {lookupError ? <p className="mt-4 text-sm text-black/60">{lookupError}</p> : null}
          </div>
          <ActionButton type="submit" disabled={submitting}>
            {submitting ? 'Loading order...' : 'View order'}
          </ActionButton>
        </form>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="bg-white">
        <PageHeader eyebrow="Order" title="Order not found" />
        <div className="mx-auto max-w-[1400px] px-6 py-16">
          <Link href="/shop" className={buttonClass('solid')}>
            Continue shopping
          </Link>
        </div>
      </div>
    )
  }

  const reference =
    bank.referenceInstructions ?? `Use ${order.order_number} as your payment reference.`

  return (
    <div className="bg-white">
      <PageHeader
        eyebrow="Confirmed"
        title="Order placed"
        intro={
          isPayfast
            ? `Order ${order.order_number}. Your PayFast payment status is shown below.`
            : `Order ${order.order_number}. Payment details are below — use the order number as your reference.`
        }
      />

      <section className="mx-auto max-w-[900px] space-y-8 px-6 py-14">
        <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
          <p className="eyebrow">Details</p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 font-mono text-sm">
            <div>
              <p className="label-mono text-faint">Date</p>
              <p className="mt-1">{new Date(order.created_at).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="label-mono text-faint">Payment</p>
              <p className="mt-1">
                {paymentStatus === 'completed'
                  ? 'Paid'
                  : isPayfast
                    ? 'Awaiting PayFast confirmation'
                    : 'Pending EFT'}
              </p>
            </div>
          </div>
          <p className="mt-6 text-sm text-black/60">
            {order.customer_name}
            <br />
            {order.customer_address}
            <br />
            {order.customer_city}, {order.customer_postal_code}
          </p>
          <div className="mt-6 space-y-2 font-mono text-sm">
            {order.items.map((item, index) => (
              <div key={index} className="flex justify-between">
                <span className="text-black/55">
                  {item.name} × {item.quantity}
                  {item.length ? ` (${item.length})` : ''}
                </span>
                <span>{formatZar(item.line_total)}</span>
              </div>
            ))}
          </div>
          <dl className="mt-4 space-y-3 border-t border-border pt-4 font-mono text-sm">
            <div className="flex justify-between">
              <dt className="text-black/55">Subtotal</dt>
              <dd>{formatZar(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-black/55">{DELIVERY_LABEL}</dt>
              <dd>{formatZar(order.shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 text-base">
              <dt>Total</dt>
              <dd>{formatZar(order.total)}</dd>
            </div>
          </dl>
        </div>

        {isPayfast && paymentStatus !== 'completed' && (
          <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
            <p className="eyebrow">Confirming payment</p>
            <p className="mt-6 text-sm text-black/60">
              {stoppedPolling
                ? 'PayFast has not confirmed this payment yet. You will receive an email as soon as it does. If you were charged and hear nothing within an hour, contact info@bianahairsalon.com with your order number.'
                : 'We are waiting for PayFast to confirm your payment. This usually takes a few seconds, and your confirmation email follows straight after.'}
            </p>
          </div>
        )}

        {!isPayfast && paymentStatus !== 'completed' && (
          <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
            <p className="eyebrow">Payment required</p>
            <dl className="mt-6 space-y-3 font-mono text-sm">
              {bank.fields.map((field) => (
                <div key={field.label} className="flex justify-between gap-4">
                  <dt className="text-black/55">{field.label}</dt>
                  <dd>{field.value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4">
                <dt className="text-black/55">Payment reference</dt>
                <dd>{order.order_number}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-border pt-3 text-base">
                <dt>Amount due</dt>
                <dd>{formatZar(order.total)}</dd>
              </div>
            </dl>
            <p className="mt-6 text-sm text-black/60">
              {bank.configured
                ? reference
                : `Your banking details are on their way by email. ${reference}`}
            </p>
            <p className="mt-3 text-sm text-black/60">
              Send your proof of payment to info@bianahairsalon.com. Payment is confirmed in the
              studio, and your order is updated from there.
            </p>
          </div>
        )}

        {paymentStatus === 'completed' && (
          <p className="text-[15px] text-muted-foreground">
            Payment confirmed. A shipping note will follow by email.
          </p>
        )}

        <Link href="/shop" className={buttonClass('outline')}>
          Continue shopping
        </Link>
      </section>
    </div>
  )
}
