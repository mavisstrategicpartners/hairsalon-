-- Allow PayFast hosted checkout alongside EFT. Nothing else changes: payment
-- status stays 'pending' until a verified PayFast ITN (or an admin, for EFT)
-- marks it 'completed', and PayFast references are kept in audit_logs.

alter table public.orders drop constraint if exists orders_payment_method_allowed;
alter table public.orders
  add constraint orders_payment_method_allowed check (payment_method in ('eft', 'payfast'));
