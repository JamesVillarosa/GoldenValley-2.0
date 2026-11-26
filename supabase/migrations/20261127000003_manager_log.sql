-- When a sale was really typed in. created_at is set to the delivery day for a
-- backdated entry, so it cannot show lateness. Older rows stay null (unknown).
alter table transactions add column entered_at timestamptz;
alter table transactions alter column entered_at set default now();

-- One row per open day (Mon to Sat) up to today, for the monitor: how many
-- deliveries, how many still unpaid, when typing started, how many were typed
-- on a later day, and when the day was checked.
create or replace function manager_log(p_from date, p_to date)
returns json language sql stable set search_path = public
as $$
  select coalesce(json_agg(x order by x.day desc), '[]'::json) from (
    select g.day::date as day,
      count(t.id) as sales,
      count(t.id) filter (where not t.paid) as unpaid,
      coalesce(sum(t.gallons * t.unit_price) filter (where not t.paid), 0) as unpaid_amount,
      to_char(min(coalesce(t.entered_at, t.created_at)) at time zone 'Asia/Manila', 'HH12:MI am') as first_entry,
      count(t.id) filter (where (t.entered_at at time zone 'Asia/Manila')::date > t.delivered_on) as late,
      (select to_char(c.checked_at at time zone 'Asia/Manila', 'HH12:MI am') from alarm_checks c where c.day = g.day::date) as checked_at
    from generate_series(p_from, least(p_to, (now() at time zone 'Asia/Manila')::date), interval '1 day') g(day)
    left join transactions t on t.delivered_on = g.day::date and t.customer_id is not null and t.unit_price > 0
    where extract(dow from g.day) <> 0
    group by g.day
  ) x;
$$;
