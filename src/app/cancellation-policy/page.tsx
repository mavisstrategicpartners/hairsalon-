import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Cancellation Policy | Biana Hair Salon',
}

export default function CancellationPolicyPage() {
  return (
    <article lang="en-ZA" className="mx-auto max-w-3xl px-6 py-12 sm:px-10 sm:py-16">
      <header>
        <p className="font-mono text-xs tracking-wide">{"BIANA HAIR SALON  |  CUSTOMER POLICIES"}</p>
        <h1 className="mt-4 text-balance font-display text-5xl italic leading-none tracking-tight sm:text-7xl">Cancellation Policy</h1>
        <p className="mt-5 text-base leading-relaxed">This policy explains how customers can cancel product orders and cancel or reschedule salon appointments with Biana Hair Salon. It applies alongside our Terms and Conditions and Returns, Refunds and Exchanges Policy.</p>
      </header>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">1. Cancelling an order before dispatch</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">Customers may request cancellation of an order before it has been dispatched. Please contact us as soon as possible with your order details so that we can confirm the status of the order and arrange any refund due. A cancellation request should be made before the parcel is handed to the delivery provider.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">2. Cancelling an order after dispatch</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">If an order has already been dispatched, contact us to discuss the cancellation and return arrangements. A cancellation or delivery-related fee may apply only where permitted by law. Any applicable charge will be explained to the customer. No charge will be imposed where the customer has a statutory right to cancel without that charge. Returned goods will be handled in accordance with our Returns, Refunds and Exchanges Policy.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">3. Customised hair orders</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">Customers wishing to cancel a customised hair order should contact us directly by telephone or email. We will review the request in light of the work already carried out and the circumstances of the order. Any applicable charges or refund arrangements must comply with consumer protection requirements. Customisation does not remove statutory rights relating to defective or incorrectly supplied goods.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">4. Cancelling or rescheduling salon appointments</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">No deposit is required for salon appointments. Customers who wish to cancel or reschedule should contact the salon at least two hours before the scheduled appointment. Please provide your name and appointment details so that we can arrange a suitable alternative time if required.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">5. Missed appointments</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">If a customer misses an appointment, no penalty is charged. The customer may contact the salon to arrange a new appointment, subject to availability.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">6. Deposits and refunds</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">Where a deposit has been paid towards goods or an order that is not delivered, the deposit will be refunded. Any other refund due following a cancellation will be handled in accordance with applicable law and our Returns, Refunds and Exchanges Policy. Approved refunds are normally processed within one to ten working days, subject to any applicable statutory deadline.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">7. How to request a cancellation</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">Contact us by telephone or email. For product orders, provide your name, order number or proof of purchase and the details of the order you wish to cancel. For appointments, provide your name and scheduled appointment time. We will confirm the applicable cancellation or rescheduling arrangements.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">8. Consumer rights</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">Nothing in this policy limits rights available under South African consumer protection legislation, including the Consumer Protection Act and the Electronic Communications and Transactions Act, where applicable. Any statutory cooling-off rights, refund entitlements and mandatory remedies take priority over this policy.</p>
      </section>

      <section className="mt-8 space-y-4 border-t border-border pt-6">
        <h2 className="text-balance font-display text-3xl font-semibold leading-tight">9. Contact information</h2>
        <p className="text-base leading-relaxed [overflow-wrap:anywhere]">SHYENAS B AND N BEAUTY SALON PTY LTD<br />Registration number: 2026/636423/07<br />46 Plein Street, corner Hoek Street, Johannesburg, 2000<br />Telephone: 083 670 2112, 076 532 9843 or 079 222 8318<br />Email: bmavuie@yahoo.com</p>
      </section>

      <p className="mt-8 border-t border-border pt-5 text-sm">{"Biana Hair Salon  •  Cancellation Policy"}</p>
    </article>
  )
}
