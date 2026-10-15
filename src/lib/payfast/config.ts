import 'server-only'

import { originForRequest } from '@/lib/commerce/confirmation-access'

export type PayfastMode = 'sandbox' | 'live'

export type PayfastConfig = {
  merchantId: string
  merchantKey: string
  /** Null when the PayFast account has no Security Passphrase set. */
  passphrase: string | null
  mode: PayfastMode
  processUrl: string
  validateUrl: string
}

const HOSTS: Record<PayfastMode, string> = {
  sandbox: 'sandbox.payfast.co.za',
  live: 'www.payfast.co.za',
}

function readOptional(name: string): string | null {
  const value = process.env[name]?.trim()
  return value ? value : null
}

/**
 * PayFast credentials from server environment variables. Returns null (and the
 * PayFast option stays hidden) unless the merchant ID and key are both set and
 * PAYFAST_MODE is "sandbox", "live" or unset. Unset means sandbox, so a fresh
 * deploy can never take real money by accident.
 *
 * PAYFAST_PASSPHRASE is optional: it must match the Security Passphrase on the
 * PayFast account exactly, so it is only set when the account has one.
 */
export function getPayfastConfig(): PayfastConfig | null {
  const merchantId = readOptional('PAYFAST_MERCHANT_ID')
  const merchantKey = readOptional('PAYFAST_MERCHANT_KEY')
  const modeValue = (readOptional('PAYFAST_MODE') ?? 'sandbox').toLowerCase()

  if (!merchantId || !merchantKey) return null
  if (modeValue !== 'sandbox' && modeValue !== 'live') {
    console.error('[payfast] PAYFAST_MODE must be "sandbox" or "live"; PayFast is disabled')
    return null
  }

  const mode: PayfastMode = modeValue
  const host = HOSTS[mode]
  return {
    merchantId,
    merchantKey,
    passphrase: readOptional('PAYFAST_PASSPHRASE'),
    mode,
    processUrl: `https://${host}/eng/process`,
    validateUrl: `https://${host}/eng/query/validate`,
  }
}

/**
 * Absolute base for server-to-server URLs such as the PayFast notify URL.
 * SITE_URL pins it to the public domain (needed behind a tunnel when testing
 * locally); otherwise the origin the customer used is reused.
 */
export function siteBaseUrl(request: Request): string {
  const configured = readOptional('SITE_URL')
  return (configured ?? new URL(request.url).origin).replace(/\/+$/, '')
}

/**
 * Origin to send the shopper back to. This is the origin that stored the order
 * in the browser. It is not always SITE_URL: that public host is only used
 * when the shopper is already on it.
 */
export function browserOrigin(request: Request): string {
  return originForRequest(request, readOptional('SITE_URL'))
}
