import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import {
  checkoutSignature,
  formatAmount,
  ipInRanges,
  itnParamString,
  itnSignatureMatches,
  normaliseIp,
  PAYFAST_ITN_RANGES,
  phpUrlencode,
  toCents,
} from '../src/lib/payfast/core.ts'

const md5 = (value) => createHash('md5').update(value, 'utf8').digest('hex')

test('phpUrlencode matches PHP urlencode', () => {
  assert.equal(phpUrlencode('Biana HAIR order BH000123'), 'Biana+HAIR+order+BH000123')
  assert.equal(
    phpUrlencode('https://biana.co.za/checkout?payment=cancelled&order=BH1'),
    'https%3A%2F%2Fbiana.co.za%2Fcheckout%3Fpayment%3Dcancelled%26order%3DBH1'
  )
  assert.equal(phpUrlencode("O'Neil (Jo)!*~"), 'O%27Neil+%28Jo%29%21%2A%7E')
  assert.equal(phpUrlencode('a-b_c.d'), 'a-b_c.d')
  assert.equal(phpUrlencode('Zoë'), 'Zo%C3%AB')
})

test('checkout signature without a passphrase hashes the fields only', () => {
  const fields = [
    ['merchant_id', '10000100'],
    ['merchant_key', '46f0cd694581a'],
    ['return_url', 'https://example.com/ok'],
    ['name_first', ' Jane '],
    ['name_last', ''],
    ['email_address', 'jane@example.com'],
    ['m_payment_id', 'BH000123'],
    ['amount', '1250.00'],
    ['item_name', 'Biana HAIR order BH000123'],
  ]
  const expected = md5(
    'merchant_id=10000100&merchant_key=46f0cd694581a&return_url=https%3A%2F%2Fexample.com%2Fok' +
      '&name_first=Jane&email_address=jane%40example.com&m_payment_id=BH000123&amount=1250.00' +
      '&item_name=Biana+HAIR+order+BH000123'
  )
  assert.equal(checkoutSignature(fields, null), expected)
  assert.equal(checkoutSignature(fields, ''), expected, 'blank passphrase is treated as none')
  assert.equal(checkoutSignature(fields, '   '), expected)
})

test('checkout signature appends the passphrase only when configured', () => {
  const fields = [
    ['merchant_id', '10000100'],
    ['amount', '10.00'],
    ['item_name', 'Order#123'],
  ]
  assert.equal(
    checkoutSignature(fields, 'jt7NOE43FZPn'),
    md5('merchant_id=10000100&amount=10.00&item_name=Order%23123&passphrase=jt7NOE43FZPn')
  )
  assert.notEqual(checkoutSignature(fields, 'jt7NOE43FZPn'), checkoutSignature(fields, null))
})

// The documented ITN example: posted order, blanks included, decoded values.
const docItn = [
  ['m_payment_id', 'SuperUnique1'],
  ['pf_payment_id', '1089250'],
  ['payment_status', 'COMPLETE'],
  ['item_name', 'test product'],
  ['item_description', ''],
  ['amount_gross', '200.00'],
  ['amount_fee', '-4.60'],
  ['amount_net', '195.40'],
  ['custom_str1', ''],
  ['custom_str2', ''],
  ['custom_str3', ''],
  ['custom_str4', ''],
  ['custom_str5', ''],
  ['custom_int1', ''],
  ['custom_int2', ''],
  ['custom_int3', ''],
  ['custom_int4', ''],
  ['custom_int5', ''],
  ['name_first', ''],
  ['name_last', ''],
  ['email_address', ''],
  ['merchant_id', '10012577'],
]

test('ITN parameter string keeps blanks and stops at signature', () => {
  const posted = [...docItn, ['signature', 'x'.repeat(32)], ['after', 'ignored']]
  const value = itnParamString(posted)
  assert.ok(value.startsWith('m_payment_id=SuperUnique1&pf_payment_id=1089250&payment_status=COMPLETE'))
  assert.ok(value.includes('&item_name=test+product&item_description=&amount_gross=200.00'))
  assert.ok(value.endsWith('&merchant_id=10012577'))
  assert.ok(!value.includes('signature') && !value.includes('after'))
})

test('ITN signature verifies with and without a passphrase', () => {
  const plain = md5(itnParamString(docItn))
  assert.equal(itnSignatureMatches([...docItn, ['signature', plain]], null), true)
  assert.equal(itnSignatureMatches([...docItn, ['signature', plain.toUpperCase()]], null), true)

  const salted = md5(`${itnParamString(docItn)}&passphrase=secret+pass`)
  assert.equal(itnSignatureMatches([...docItn, ['signature', salted]], 'secret pass'), true)
  assert.equal(itnSignatureMatches([...docItn, ['signature', salted]], null), false)
  assert.equal(itnSignatureMatches([...docItn, ['signature', plain]], 'secret pass'), false)
})

test('ITN signature rejects tampering and malformed signatures', () => {
  const plain = md5(itnParamString(docItn))
  const tampered = docItn.map(([k, v]) => (k === 'amount_gross' ? [k, '2.00'] : [k, v]))
  assert.equal(itnSignatureMatches([...tampered, ['signature', plain]], null), false)
  assert.equal(itnSignatureMatches(docItn, null), false, 'missing signature')
  assert.equal(itnSignatureMatches([...docItn, ['signature', 'abc']], null), false)
  assert.equal(itnSignatureMatches([...docItn, ['signature', '']], null), false)
})

test('amounts compare in cents', () => {
  assert.equal(toCents('1250.5'), 125050)
  assert.equal(toCents('1250.50'), 125050)
  assert.equal(toCents('1250'), 125000)
  assert.equal(toCents(1250.5), 125050)
  assert.equal(toCents(0.1 + 0.2), 30)
  assert.equal(toCents('-4.60'), -460)
  assert.equal(toCents(''), null)
  assert.equal(toCents('12.345'), null)
  assert.equal(toCents('1e3'), null)
  assert.equal(formatAmount(1250.5), '1250.50')
  assert.equal(formatAmount(99), '99.00')
})

test('PayFast source IP ranges', () => {
  for (const ip of ['197.97.145.144', '197.97.145.159', '41.74.179.200', '102.216.36.15', '102.216.36.130', '144.126.193.139']) {
    assert.equal(ipInRanges(ip, PAYFAST_ITN_RANGES), true, ip)
  }
  for (const ip of ['197.97.145.160', '41.74.179.224', '102.216.36.16', '144.126.193.140', '127.0.0.1', 'not-an-ip']) {
    assert.equal(ipInRanges(ip, PAYFAST_ITN_RANGES), false, ip)
  }
  assert.equal(normaliseIp('::ffff:197.97.145.150'), '197.97.145.150')
  assert.equal(normaliseIp(' 41.74.179.192 '), '41.74.179.192')
  assert.equal(normaliseIp('::1'), null)
  assert.equal(normaliseIp('256.1.1.1'), null)
})
