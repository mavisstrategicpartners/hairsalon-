import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Framework-free PayFast helpers, following https://developers.payfast.co.za/docs.
 * Kept free of path aliases and other local imports so `node --test` can load
 * this file directly.
 */

export type PayfastField = readonly [name: string, value: string]

/**
 * PHP's urlencode(), which PayFast signatures are defined against: spaces
 * become "+", hex escapes are upper case, and only letters, digits and "-_."
 * stay literal. encodeURIComponent additionally leaves "!'()*~" alone.
 */
export function phpUrlencode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+')
}

const md5 = (value: string) => createHash('md5').update(value, 'utf8').digest('hex')

/**
 * Checkout signature: non-blank fields, trimmed, in the documented attribute
 * order, joined with "&". "&passphrase=..." is appended only when a passphrase
 * is configured on the PayFast account; without one it is left off entirely.
 */
export function checkoutSignature(fields: readonly PayfastField[], passphrase: string | null): string {
  let payload = fields
    .filter(([, value]) => value.trim() !== '')
    .map(([name, value]) => `${name}=${phpUrlencode(value.trim())}`)
    .join('&')
  if (passphrase !== null && passphrase.trim() !== '') {
    payload += `&passphrase=${phpUrlencode(passphrase.trim())}`
  }
  return md5(payload)
}

/**
 * ITN parameter string: every posted field in the order received, blanks
 * included, stopping at "signature". This exact string is both hashed for the
 * signature check and posted back to /eng/query/validate.
 */
export function itnParamString(posted: readonly PayfastField[]): string {
  const parts: string[] = []
  for (const [name, value] of posted) {
    if (name === 'signature') break
    parts.push(`${name}=${phpUrlencode(value)}`)
  }
  return parts.join('&')
}

export function itnSignatureMatches(posted: readonly PayfastField[], passphrase: string | null): boolean {
  const received = posted.find(([name]) => name === 'signature')?.[1]?.trim().toLowerCase()
  if (!received || !/^[0-9a-f]{32}$/.test(received)) return false

  let payload = itnParamString(posted)
  if (passphrase !== null && passphrase.trim() !== '') {
    payload += `&passphrase=${phpUrlencode(passphrase.trim())}`
  }
  return timingSafeEqual(Buffer.from(md5(payload)), Buffer.from(received))
}

/** Rand amounts compared in whole cents, so "1250.5" and "1250.50" agree. */
export function toCents(value: string | number): number | null {
  const text = typeof value === 'number' ? value.toFixed(2) : value.trim()
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.replace('-', '').split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return text.startsWith('-') ? -cents : cents
}

export function formatAmount(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2)
}

/** Published PayFast ITN source ranges (developers.payfast.co.za/docs#ports-ips). */
export const PAYFAST_ITN_RANGES = [
  '197.97.145.144/28',
  '41.74.179.192/27',
  '102.216.36.0/28',
  '102.216.36.128/28',
  '144.126.193.139/32',
] as const

/** Hosts whose DNS A records PayFast also documents as valid ITN sources. */
export const PAYFAST_ITN_HOSTS = [
  'www.payfast.co.za',
  'sandbox.payfast.co.za',
  'w1w.payfast.co.za',
  'w2w.payfast.co.za',
] as const

function ipv4ToNumber(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let result = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const octet = Number(part)
    if (octet > 255) return null
    result = result * 256 + octet
  }
  return result
}

/** Accepts plain IPv4 and the IPv4-mapped IPv6 form ("::ffff:1.2.3.4"). */
export function normaliseIp(ip: string): string | null {
  const trimmed = ip.trim().replace(/^::ffff:/i, '')
  return ipv4ToNumber(trimmed) === null ? null : trimmed
}

export function ipInRanges(ip: string, ranges: readonly string[]): boolean {
  const address = ipv4ToNumber(ip)
  if (address === null) return false
  return ranges.some((range) => {
    const [base, bitsText = '32'] = range.split('/')
    const start = ipv4ToNumber(base)
    const bits = Number(bitsText)
    if (start === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false
    const size = 2 ** (32 - bits)
    const networkStart = start - (start % size)
    return address >= networkStart && address < networkStart + size
  })
}
