-- Per customer over a period, for the monitor's customer table: gallons,
-- number of orders, and how many of those are unpaid.
create or replace function customer_activity(p_from date, p_to date)
returns table (customer_id uuid, gallons numeric, orders bigint, unpaid bigint)
language sql stable set search_path = public
as $$
  select t.customer_id, sum(t.gallons), count(*), count(*) filter (where not t.paid)
  from transactions t
  where t.customer_id is not null and t.delivered_on between p_from and p_to
  group by t.customer_id
$$;
