import { getBankDetails } from '@/lib/commerce/bank'
import { getPayfastConfig } from '@/lib/payfast/config'
import { CheckoutForm } from './CheckoutForm'

/**
 * Rendered per request so the banking details come from the live environment.
 * Prerendering would freeze them at build time, and the form below is a client
 * component anyway, so there is nothing to cache.
 */
export const dynamic = 'force-dynamic'

export default async function CheckoutPage({ searchParams }: PageProps<'/checkout'>) {
  const { payment } = await searchParams
  return (
    <CheckoutForm
      bank={getBankDetails()}
      payfastEnabled={getPayfastConfig() !== null}
      payfastCancelled={payment === 'cancelled'}
    />
  )
}
