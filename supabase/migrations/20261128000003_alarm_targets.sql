-- 1 pm: rings until today has a set number of customer sales, 4, 5 or 6, picked
-- from the date so it changes day to day and the manager cannot learn it.
-- 7 pm (not Monday): rings until at least 30% of today's sales are paid.
-- Same rule as src/lib/alarm.ts.
create or replace function lunch_target(p_day date)
returns int language sql immutable as $$ select 4 + mod(abs(hashtext(p_day::text)), 3) $$;

create or replace function alarm_due(p_now timestamptz default now())
returns text language sql stable set search_path = public
as $$
  with m as (select (p_now at time zone 'Asia/Manila') as t),
  s as (
    select count(*) as sales, count(*) filter (where t.paid) as paid
    from transactions t, m
    where t.delivered_on = m.t::date and t.customer_id is not null and t.unit_price > 0
  )
  select case
    when extract(dow from m.t) = 0 or m.t::time < '13:00' then null
    when unpaid_locked(m.t::date) then 'unpaid'
    when s.sales < lunch_target(m.t::date) then 'lunch'
    when m.t::time >= '19:00' and extract(dow from m.t) <> 1 and s.paid * 10 < s.sales * 3 then 'evening'
  end
  from m, s
$$;
