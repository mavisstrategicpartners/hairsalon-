'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useCartStore } from '@/lib/store'
import { storeOrder, type BankDetails, type PlacedOrder } from '@/lib/commerce/eft'
import { DELIVERY_LABEL, shippingFor } from '@/lib/commerce/shipping'
import { formatMoney, formatZar } from '@/data/catalog'
import { PageHeader } from '@/components/site/PageHeader'
import { ActionButton, buttonClass } from '@/components/site/Button'

type PayfastRedirect = { action: string; fields: [string, string][] }

/** PayFast's hosted page only accepts a top-level form POST, not fetch. */
function postToPayfast({ action, fields }: PayfastRedirect) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = action
  for (const [name, value] of fields) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}

export function CheckoutForm({
  bank,
  payfastEnabled,
  payfastCancelled,
}: {
  bank: BankDetails
  payfastEnabled: boolean
  payfastCancelled: boolean
}) {
  const router = useRouter()
  const { items, getTotalPrice, clearCart } = useCartStore()
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(
    payfastCancelled
      ? 'Your PayFast payment was cancelled and nothing was charged. Your bag is unchanged, so you can try again or pay by EFT.'
      : null
  )
  const [paymentMethod, setPaymentMethod] = useState<'eft' | 'payfast'>('eft')
  const usePayfast = payfastEnabled && paymentMethod === 'payfast'

  // Coming back from PayFast with the browser's Back button restores this page
  // from the back/forward cache, still showing "Redirecting".
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsProcessing(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    country: 'South Africa',
  })

  const shippingCost = shippingFor(getTotalPrice())
  const total = getTotalPrice() + shippingCost

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsProcessing(true)
    setError(null)

    try {
      const response = await fetch(usePayfast ? '/api/payfast/checkout' : '/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          customer_name: `${formData.firstName} ${formData.lastName}`.trim(),
          customer_email: formData.email,
          customer_phone: formData.phone,
          customer_address: formData.address,
          customer_city: formData.city,
          customer_postal_code: formData.postalCode,
          payment_method: usePayfast ? 'payfast' : 'eft',
          // Only what the customer chose. Prices, subtotal, shipping and total
          // are recalculated from Supabase, so none are sent from here.
          items: items.map((item) => ({
            slug: item.slug ?? item.id,
            length: item.length ?? null,
            quantity: item.quantity,
          })),
        }),
      })

      if (usePayfast) {
        const body = (await response.json().catch(() => null)) as
          | { data?: { order: PlacedOrder; payfast: PayfastRedirect }; error?: { message?: string } }
          | null

        if (!response.ok || !body?.data) {
          setError(body?.error?.message ?? 'We could not start your PayFast payment. Please try again.')
          setIsProcessing(false)
          return
        }

        // The bag is kept until the customer comes back from PayFast, so a
        // cancelled payment does not lose it.
        storeOrder(body.data.order)
        postToPayfast(body.data.payfast)
        return
      }

      const body = (await response.json().catch(() => null)) as
        | { data?: PlacedOrder; error?: { message?: string } }
        | null

      if (!response.ok || !body?.data) {
        setError(body?.error?.message ?? 'We could not place your order. Please try again.')
        setIsProcessing(false)
        return
      }

      storeOrder(body.data)
      clearCart()
      router.push(`/order-confirmation?order=${encodeURIComponent(body.data.order_number)}`)
    } catch {
      setError('We could not reach the order service. Please check your connection and try again.')
      setIsProcessing(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  if (items.length === 0) {
    return (
      <div className="bg-white">
        <PageHeader eyebrow="Checkout" title="Your bag is empty" />
        <div className="mx-auto max-w-[1400px] px-6 py-16">
          <Link href="/shop" className={buttonClass('solid')}>
            Shop the edit
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white">
      <PageHeader eyebrow="Checkout" title="Complete your order" />

      <form
        onSubmit={handleSubmit}
        className="mx-auto grid max-w-[1400px] gap-12 px-6 py-14 lg:grid-cols-12"
      >
        <div className="lg:col-span-7">
          <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
            <p className="eyebrow">Delivery via PEP and Shoprite</p>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {(
                [
                  ['firstName', 'First name'],
                  ['lastName', 'Last name'],
                  ['email', 'Email'],
                  ['phone', 'Phone'],
                ] as const
              ).map(([name, label]) => (
                <div key={name}>
                  <label className="label-mono text-faint">{label}</label>
                  <input
                    required
                    type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
                    name={name}
                    value={formData[name]}
                    onChange={handleChange}
                    className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707]"
                  />
                </div>
              ))}
            </div>
            <div className="mt-6">
              <label className="label-mono text-faint">Address</label>
              <input
                required
                name="address"
                value={formData.address}
                onChange={handleChange}
                className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707]"
              />
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <label className="label-mono text-faint">City</label>
                <input
                  required
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707]"
                />
              </div>
              <div>
                <label className="label-mono text-faint">Postal code</label>
                <input
                  required
                  name="postalCode"
                  value={formData.postalCode}
                  onChange={handleChange}
                  className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707]"
                />
              </div>
            </div>
            <div className="mt-6">
              <label className="label-mono text-faint">Country</label>
              <input
                name="country"
                value={formData.country}
                disabled
                className="mt-2 w-full border border-[#c9a84c]/40 bg-white px-4 py-3 text-sm text-[#070707] opacity-60"
              />
            </div>

            {payfastEnabled ? (
              <fieldset className="mt-8 space-y-3">
                <legend className="label-mono text-faint">Payment method</legend>
                <label
                  className={`mt-2 flex cursor-pointer gap-3 border p-4 ${paymentMethod === 'eft' ? 'border-[#c9a84c]' : 'border-border'}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="eft"
                    checked={paymentMethod === 'eft'}
                    onChange={() => setPaymentMethod('eft')}
                    className="mt-1 accent-[#7a2334]"
                  />
                  <span>
                    <span className="label-mono text-primary">EFT / bank transfer</span>
                    <span className="mt-3 block text-sm text-black/60">
                      Place your order to receive your order number, then pay by EFT using it as
                      your reference.
                    </span>
                    {bank.configured ? (
                      <span className="mt-3 block font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                        {bank.fields.map((field) => field.value).join(' · ')}
                      </span>
                    ) : null}
                  </span>
                </label>
                <label
                  className={`flex cursor-pointer gap-3 border p-4 ${paymentMethod === 'payfast' ? 'border-[#c9a84c]' : 'border-border'}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="payfast"
                    checked={paymentMethod === 'payfast'}
                    onChange={() => setPaymentMethod('payfast')}
                    className="mt-1 accent-[#7a2334]"
                  />
                  <span>
                    <span className="label-mono text-primary">PayFast</span>
                    <span className="mt-3 block text-sm text-black/60">
                      Pay securely on PayFast&apos;s page by card, instant EFT or another PayFast
                      method. You&apos;ll return here once the payment is done.
                    </span>
                  </span>
                </label>
              </fieldset>
            ) : (
              <div className="mt-8 border border-border p-4">
                <p className="label-mono text-primary">EFT / bank transfer</p>
                <p className="mt-3 text-sm text-black/60">
                  Place your order to receive your order number, then pay by EFT using it as your
                  reference.
                </p>
                {bank.configured ? (
                  <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                    {bank.fields.map((field) => field.value).join(' · ')}
                  </p>
                ) : null}
              </div>
            )}

            {error ? (
              <p className="mt-6 border border-[#a6402f]/40 bg-[#a6402f]/5 p-4 text-sm text-[#a6402f]">
                {error}
              </p>
            ) : null}

            <ActionButton type="submit" className="mt-8 w-full" disabled={isProcessing}>
              {isProcessing
                ? usePayfast
                  ? 'Redirecting to PayFast…'
                  : 'Processing…'
                : usePayfast
                  ? `Pay with PayFast — ${formatZar(total)}`
                  : `Place order — ${formatZar(total)}`}
            </ActionButton>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="border border-[#c9a84c]/40 bg-white p-8 text-[#070707]">
            <p className="eyebrow">Summary</p>
            <div className="mt-6 space-y-3 font-mono text-sm">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4">
                  <span className="text-black/55">
                    {item.name} × {item.quantity}
                  </span>
                  <span>{formatMoney(item.price * item.quantity, item.currency)}</span>
                </div>
              ))}
            </div>
            <dl className="mt-6 space-y-3 border-t border-border pt-4 font-mono text-sm">
              <div className="flex justify-between">
                <dt className="text-black/55">Subtotal</dt>
                <dd>{formatZar(getTotalPrice())}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-black/55">{DELIVERY_LABEL}</dt>
                <dd>{formatZar(shippingCost)}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-3 text-base">
                <dt>Total</dt>
                <dd>{formatZar(total)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </form>
    </div>
  )
}
