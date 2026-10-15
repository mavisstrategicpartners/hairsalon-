import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  orderNumberFromReceipt,
  originForRequest,
  signOrderReceipt,
} from '../src/lib/commerce/confirmation-access.ts'

const key = 'test-receipt-key'

test('receipt round-trips the order number', () => {
  const value = signOrderReceipt('BH000013', key)
  assert.equal(orderNumberFromReceipt(value, key), 'BH000013')
})

test('receipt rejects a swapped order number, a wrong key, and a blank value', () => {
  const value = signOrderReceipt('BH000013', key)
  const swapped = `BH000014.${value.slice(value.indexOf('.') + 1)}`
  assert.equal(orderNumberFromReceipt(swapped, key), null)
  assert.equal(orderNumberFromReceipt(value, 'other-key'), null)
  assert.equal(orderNumberFromReceipt(undefined, key), null)
  assert.equal(orderNumberFromReceipt(value, ''), null)
})

test('return origin stays on localhost when SITE_URL is the tunnel', () => {
  const origin = originForRequest(
    {
      url: 'http://localhost:3000/api/payfast/checkout',
      headers: { get: () => null },
    },
    'https://gradient-prologue-parting.ngrok-free.dev'
  )
  assert.equal(origin, 'http://localhost:3000')
})

test('return origin follows the tunnel only when the request host is that tunnel', () => {
  const site = 'https://gradient-prologue-parting.ngrok-free.dev'
  const headers = new Map([
    ['x-forwarded-host', 'gradient-prologue-parting.ngrok-free.dev'],
    ['host', 'localhost:3000'],
  ])
  assert.equal(
    originForRequest(
      {
        url: 'http://localhost:3000/api/payfast/checkout',
        headers: { get: (name) => headers.get(name) ?? null },
      },
      site
    ),
    'https://gradient-prologue-parting.ngrok-free.dev'
  )

  const evil = new Map([['x-forwarded-host', 'evil.example']])
  assert.equal(
    originForRequest(
      {
        url: 'http://localhost:3000/api/payfast/checkout',
        headers: { get: (name) => evil.get(name) ?? null },
      },
      site
    ),
    'http://localhost:3000'
  )
})
