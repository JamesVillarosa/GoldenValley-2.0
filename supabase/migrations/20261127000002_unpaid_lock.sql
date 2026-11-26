-- The lock: when more than 80% of the last day's deliveries are still unpaid,
-- no sale can be saved for today and the "unpaid" alarm rings from 6 am until
-- that day is marked. Same rule in src/lib/alarm.ts.
create or replace function unpaid_day(p_today date)
returns json language sql stable set search_path = public
as $$
  select json_build_object('day', d.day, 'sales', count(*), 'unpaid', count(*) filter (where not t.paid))
  from (
    select max(delivered_on) as day from transactions
    where delivered_on < p_today and customer_id is not null and unit_price > 0
  ) d
  join transactions t on t.delivered_on = d.day and t.customer_id is not null and t.unit_price > 0
  group by d.day
$$;

create or replace function unpaid_locked(p_today date)
returns boolean language sql stable set search_path = public
as $$
  select coalesce((x->>'unpaid')::int * 100 > (x->>'sales')::int * 80, false) from (select unpaid_day(p_today) x) u
$$;

create or replace function alarm_due(p_now timestamptz default now())
returns text language sql stable set search_path = public
as $$
  select case
    when extract(dow from (p_now at time zone 'Asia/Manila')::date) = 0 then null
    -- From 6 am: nobody is woken at night, but the shop day starts ringing.
    when (p_now at time zone 'Asia/Manila')::time >= '06:00'
         and unpaid_locked((p_now at time zone 'Asia/Manila')::date) then 'unpaid'
    when (p_now at time zone 'Asia/Manila')::time >= '13:00'
         and not exists (select 1 from transactions where delivered_on = (p_now at time zone 'Asia/Manila')::date) then 'lunch'
    when (p_now at time zone 'Asia/Manila')::time >= '18:30'
         and not exists (select 1 from alarm_checks where day = (p_now at time zone 'Asia/Manila')::date) then 'evening'
  end
$$;
