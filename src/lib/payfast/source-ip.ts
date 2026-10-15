import 'server-only'

import { promises as dns } from 'node:dns'
import {
  ipInRanges,
  normaliseIp,
  PAYFAST_ITN_HOSTS,
  PAYFAST_ITN_RANGES,
} from '@/lib/payfast/core'

const DNS_CACHE_MS = 10 * 60 * 1000
let cached: { ips: Set<string>; at: number } | null = null

async function resolvedPayfastIps(): Promise<Set<string>> {
  if (cached && Date.now() - cached.at < DNS_CACHE_MS) return cached.ips

  const results = await Promise.allSettled(PAYFAST_ITN_HOSTS.map((host) => dns.resolve4(host)))
  const ips = new Set<string>()
  for (const result of results) {
    if (result.status === 'fulfilled') result.value.forEach((ip) => ips.add(ip))
  }
  // An empty lookup is not cached, so a DNS hiccup is retried next time.
  if (ips.size > 0) cached = { ips, at: Date.now() }
  return ips
}

/**
 * The connecting IP. Netlify sets x-nf-client-connection-ip itself; the
 * forwarded headers are only a fallback for other hosts and local tunnels.
 */
export function requestIp(headers: Headers): string | null {
  const candidates = [
    headers.get('x-nf-client-connection-ip'),
    headers.get('x-forwarded-for')?.split(',')[0],
    headers.get('x-real-ip'),
  ]
  for (const candidate of candidates) {
    const ip = candidate ? normaliseIp(candidate) : null
    if (ip) return ip
  }
  return null
}

/**
 * PayFast's "valid domain" check: the request must come from a published
 * PayFast ITN range or from an address the documented PayFast hosts resolve to.
 */
export async function isPayfastSource(ip: string | null): Promise<boolean> {
  if (!ip) return false
  if (ipInRanges(ip, PAYFAST_ITN_RANGES)) return true
  return (await resolvedPayfastIps()).has(ip)
}
