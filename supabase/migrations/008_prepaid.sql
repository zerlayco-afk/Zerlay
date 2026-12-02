-- Stage 5: prepaid plan periods bought through a hosted checkout (Epoint / PASHA Bank / sandbox).
-- Safe to re-run.

alter table payment_orders add column if not exists period_start timestamptz;
alter table payment_orders add column if not exists period_end timestamptz;
alter table payment_orders add column if not exists refunded_at timestamptz;
alter table payment_orders add column if not exists language text not null default 'en';

-- An order is paid at most once.
create unique index if not exists payments_order_charge_idx on payments(order_id) where kind = 'charge' and status = 'paid';
create index if not exists payment_orders_status_idx on payment_orders(status, created_at);
