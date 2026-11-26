-- Alarms start at 1 pm (never in the morning); the evening one moves to 7 pm
-- and skips Mondays. Same rule as src/lib/alarm.ts.
create or replace function alarm_due(p_now timestamptz default now())
returns text language sql stable set search_path = public
as $$
  with m as (select (p_now at time zone 'Asia/Manila') as t)
  select case
    when extract(dow from m.t) = 0 or m.t::time < '13:00' then null
    when unpaid_locked(m.t::date) then 'unpaid'
    when not exists (select 1 from transactions where delivered_on = m.t::date) then 'lunch'
    when m.t::time >= '19:00' and extract(dow from m.t) <> 1
         and not exists (select 1 from alarm_checks where day = m.t::date) then 'evening'
  end
  from m
$$;
