import { createHmac, timingSafeEqual } from 'node:crypto'

const RECEIPT_PREFIX = 'biana-order-receipt:'

/** Signed `orderNumber.signature`. The key never leaves the server. */
export function signOrderReceipt(orderNumber: string, key: string): string {
  const signature = createHmac('sha256', key)
    .update(`${RECEIPT_PREFIX}${orderNumber}`)
    .digest('base64url')
  return `${orderNumber}.${signature}`
}

/**
 * Returns the order number only when the signature matches. A wrong key, a
 * swapped number, or a truncated value all fail closed.
 */
export function orderNumberFromReceipt(value: string | undefined, key: string): string | null {
  if (!value || !key) return null
  const dot = value.lastIndexOf('.')
  if (dot <= 0) return null
  const orderNumber = value.slice(0, dot)
  if (!/^[A-Za-z0-9]+$/.test(orderNumber)) return null
  const signature = value.slice(dot + 1)
  const expected = createHmac('sha256', key)
    .update(`${RECEIPT_PREFIX}${orderNumber}`)
    .digest('base64url')
  const left = Buffer.from(expected)
  const right = Buffer.from(signature)
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null
  return orderNumber
}

function headerMatchesSite(value: string | null, site: URL): boolean {
  const host = value?.split(',')[0]?.trim()
  if (!host) return false
  try {
    return new URL(`https://${host}`).host === site.host
  } catch {
    return false
  }
}

/**
 * Origin the shopper's browser is on. The public SITE_URL is used only when
 * this request's host is that host — a tunnel rewrites Host to localhost and
 * sends the public host in x-forwarded-host. Any other host stays on the
 * request URL, so the caller cannot pick an arbitrary return address.
 */
export function originForRequest(
  request: { url: string; headers: { get(name: string): string | null } },
  siteUrl: string | null
): string {
  const requestOrigin = new URL(request.url).origin
  if (!siteUrl) return requestOrigin
  let site: URL
  try {
    site = new URL(siteUrl)
  } catch {
    return requestOrigin
  }
  if (
    headerMatchesSite(request.headers.get('x-forwarded-host'), site) ||
    headerMatchesSite(request.headers.get('host'), site)
  ) {
    return site.origin
  }
  return requestOrigin
}
