# PayFast hosted checkout

PayFast sits next to EFT at checkout. EFT is unchanged and stays the default.
Source of truth: <https://developers.payfast.co.za/docs> (Custom Integration,
one-time payments).

## How it works

1. The customer picks **PayFast** and submits the checkout form.
2. `POST /api/payfast/checkout` creates the order with the same server-side
   pricing as EFT (prices, PostNet fee and total come from Supabase), stored
   with `payment_method = 'payfast'` and `payment_status = 'pending'`. It returns
   a signed form, which the browser posts to PayFast's hosted payment page.
3. PayFast posts an ITN to `POST /api/payfast/notify`. The order is marked paid
   (`payment_status = 'completed'`, `status = 'paid'`) only if every check passes:
   - the MD5 signature matches the posted fields;
   - the request comes from PayFast (published ITN IP ranges, or the documented
     PayFast hosts' DNS records);
   - `merchant_id` is ours;
   - PayFast's `/eng/query/validate` answers `VALID` for the same data;
   - `m_payment_id` is an existing PayFast order;
   - `amount_gross` equals the order total to the cent;
   - `payment_status` is `COMPLETE`.
4. On the first confirmed ITN the usual order emails go out, showing Paid. EFT
   orders still email when placed, with the banking details.
5. The return URL (`/order-confirmation?...&payment=payfast`) only shows
   "Awaiting PayFast confirmation" and polls the order until the ITN has marked
   it paid. It never marks anything paid itself.

Duplicate ITNs are harmless: the update only applies while the order is still
`pending`, so a resend changes nothing and sends no second email. A COMPLETE ITN
with a different `pf_payment_id` for an already-paid order is logged as
`payfast.payment.possible_double_charge`. Every rejected ITN is logged as
`payfast.itn.rejected` with the reason. All of these are in `audit_logs`.

A cancelled payment returns the customer to `/checkout?payment=cancelled` with
their bag intact. The abandoned order stays `pending` in Supabase.

## Without a Security Passphrase

The PayFast account has no passphrase, so `PAYFAST_PASSPHRASE` stays blank and
no `&passphrase=` is appended when signing or verifying, exactly as in PayFast's
reference code. PayFast only requires a passphrase for subscriptions and
tokenisation; one-time hosted payments work without one.

What this means for security:

- **The signature proves nothing about who sent it.** Without a secret, anyone
  can compute a matching MD5. Authenticity of an ITN therefore rests on the
  `/eng/query/validate` postback and the source-IP check, and neither may ever
  be removed.
- **Customers can edit the checkout form.** A customer could change the amount,
  re-sign it and pay less. Such a payment would never mark the order paid,
  because the ITN amount must equal the stored total. It is logged as
  `amount_mismatch`, and the money received still needs refunding by hand.
- Setting a passphrase later closes the second gap. Set it on the PayFast
  dashboard and in `PAYFAST_PASSPHRASE` at the same time, or every payment
  fails with a signature mismatch.

The merchant ID and key are part of the form the customer's browser posts to
PayFast. PayFast's hosted checkout is designed this way, and neither value
authorises refunds or payouts. They are never in the JavaScript bundle or the
repository.

## Configuration

Set these as environment variables on Netlify (Site configuration → Environment
variables) and in `.env.local` for local work. Never commit real values.

| Variable | Value |
| --- | --- |
| `PAYFAST_MERCHANT_ID` | Merchant ID from the PayFast dashboard (sandbox and live differ) |
| `PAYFAST_MERCHANT_KEY` | Merchant Key from the same dashboard |
| `PAYFAST_MODE` | `sandbox` (default) or `live` |
| `PAYFAST_PASSPHRASE` | Blank, unless a passphrase is set on the PayFast account |
| `SITE_URL` | Public site address, e.g. `https://bianahair.co.za` |

Without the merchant ID and key, the PayFast option is hidden and checkout is
EFT-only, as before.

Apply the migration `supabase/migrations/20261014120000_allow_payfast_payments.sql`
before enabling PayFast, either in the Supabase SQL editor or with
`supabase db push`. It only widens the allowed `payment_method` values to
`eft` and `payfast`. Until it is applied, PayFast orders are refused with
"Order failed validation".

## Testing in the sandbox

PayFast's shared test merchant (10000100) can't be used to test signatures:
its passphrase is editable by anyone and currently isn't the documented one.
Use your own sandbox account:

1. Sign in at <https://sandbox.payfast.co.za> with your email. Under Settings,
   leave **Salt Passphrase** empty, and copy the sandbox Merchant ID and Key.
2. Set `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_MODE=sandbox`
   and `SITE_URL` on a Netlify deploy (a deploy preview or branch deploy is
   fine). PayFast must be able to reach `/api/payfast/notify` over the public
   internet, so localhost won't work. For local runs, use a tunnel such as
   ngrok and set `SITE_URL` to the tunnel address.
3. Place an order, choose PayFast and pay with the sandbox wallet. Expect to
   land on the confirmation page, see "Awaiting PayFast confirmation" turn into
   "Paid" within seconds, and receive the confirmation email.
4. In Supabase, check that the order has `payment_status = completed` and
   `status = paid`, and that `audit_logs` has `payfast.payment.completed` with
   the `pf_payment_id`.
5. In the sandbox dashboard, open ITN and resend the notification. Expect
   `payfast.itn.duplicate` in `audit_logs` and no second email.
6. Start another PayFast payment and press Cancel on PayFast. Expect the
   checkout page with the cancelled message and the bag still full.
7. Place an EFT order and confirm it behaves exactly as before.

Unit tests for signatures, ITN parsing, amounts and IP ranges:

```bash
npm test
```

## Going live

1. Run the sandbox steps above end to end.
2. Change `PAYFAST_MERCHANT_ID` and `PAYFAST_MERCHANT_KEY` to the live values,
   set `PAYFAST_MODE=live`, and redeploy.
3. Make one small real purchase, check that it is marked paid, then refund it
   from the PayFast dashboard.
