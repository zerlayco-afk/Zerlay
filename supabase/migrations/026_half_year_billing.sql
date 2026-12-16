-- Allows a 6-month billing period ('half_year') next to 'month' and 'year'.
-- Only widens two check constraints: no data is changed or removed.
-- To undo (only once no row uses 'half_year'):
--   alter table subscriptions drop constraint subscriptions_billing_interval_check;
--   alter table subscriptions add constraint subscriptions_billing_interval_check check (billing_interval in ('month','year'));
--   alter table payment_orders drop constraint payment_orders_billing_interval_check;
--   alter table payment_orders add constraint payment_orders_billing_interval_check check (billing_interval in ('month','year'));
alter table subscriptions drop constraint if exists subscriptions_billing_interval_check;
alter table subscriptions add constraint subscriptions_billing_interval_check check (billing_interval in ('month','half_year','year'));
alter table payment_orders drop constraint if exists payment_orders_billing_interval_check;
alter table payment_orders add constraint payment_orders_billing_interval_check check (billing_interval in ('month','half_year','year'));
