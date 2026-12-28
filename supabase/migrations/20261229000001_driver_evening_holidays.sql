-- Holidays the manager adds on /monitor: no alarm rings that day. Sales can
-- still be logged if the station opens anyway.
create table holidays (
  day date primary key,
  name text not null check (length(trim(name)) > 0)
);
alter table holidays enable row level security;

-- 7 pm (not Monday) now rings until EVERY driver who sold today has at least
-- 30% of their own sales paid. Same rule as src/lib/alarm.ts.
create or replace function alarm_due(p_now timestamptz default now())
returns text language sql stable set search_path = public
as $$
  with m as (select (p_now at time zone 'Asia/Manila') as t),
  d as (
    select t.driver_id, count(*) as sales, count(*) filter (where t.paid) as paid
    from transactions t, m
    where t.delivered_on = m.t::date and t.customer_id is not null and t.unit_price > 0
    group by t.driver_id
  )
  select case
    when extract(dow from m.t) = 0 or m.t::time < '13:00'
         or exists (select 1 from holidays h where h.day = m.t::date) then null
    when unpaid_locked(m.t::date) then 'unpaid'
    when coalesce((select sum(sales) from d), 0) < lunch_target(m.t::date) then 'lunch'
    when m.t::time >= '19:00' and extract(dow from m.t) <> 1
         and exists (select 1 from d where d.paid * 10 < d.sales * 3) then 'evening'
  end
  from m
$$;
