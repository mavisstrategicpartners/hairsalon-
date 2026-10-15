import { Suspense } from 'react'
import { getBankDetails } from '@/lib/commerce/bank'
import { readReceiptOrder } from '@/lib/commerce/order-receipt'
import { OrderConfirmation } from './OrderConfirmation'

/** Per request, so the banking details and receipt cookie are read live. */
export const dynamic = 'force-dynamic'

export default async function OrderConfirmationPage({
  searchParams,
}: PageProps<'/order-confirmation'>) {
  const { order } = await searchParams
  const orderNumber = Array.isArray(order) ? order[0] : order
  const rememberedOrder = await readReceiptOrder(orderNumber)

  return (
    <Suspense
      fallback={
        <p className="bg-white px-6 py-16 text-muted-foreground">Loading order details...</p>
      }
    >
      <OrderConfirmation bank={getBankDetails()} rememberedOrder={rememberedOrder} />
    </Suspense>
  )
}
