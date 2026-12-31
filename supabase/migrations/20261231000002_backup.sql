-- Used by /api/cron/backup, once a day.
create function db_size_mb() returns int language sql stable
as $$ select (pg_database_size(current_database()) / 1048576)::int $$;

-- Every row of every public table as { table: [rows] }. New tables are included
-- by themselves. Phone push keys are left out: phones can subscribe again.
create function backup_dump() returns jsonb language plpgsql stable set search_path = public
as $$
declare
  t text;
  rows jsonb;
  dump jsonb := '{}';
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'push_subscriptions' loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %I x', t) into rows;
    dump := dump || jsonb_build_object(t, rows);
  end loop;
  return dump;
end
$$;

-- Loads a dump into a fresh database that has these migrations. Refuses to run
-- where customers or sales exist, so it can never overwrite live data.
create function backup_restore(p_dump jsonb) returns void language plpgsql set search_path = public
as $$
declare
  t text;
  cols text;
begin
  if exists (select 1 from customers) or exists (select 1 from transactions) then
    raise exception 'This database already has customers or sales. Restore into an empty one.';
  end if;
  -- No triggers or foreign key checks while rows load in any order.
  perform set_config('session_replication_role', 'replica', true);
  for t in select tablename from pg_tables where schemaname = 'public' and p_dump ? tablename loop
    select string_agg(quote_ident(column_name), ', ') into cols
      from information_schema.columns
      where table_schema = 'public' and table_name = t and is_generated = 'NEVER';
    execute format('delete from %I where true', t); -- default rows the migrations add
    execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_recordset(null::%1$I, $1)', t, cols)
      using p_dump -> t;
  end loop;
  perform set_config('session_replication_role', 'origin', true);
end
$$;

revoke execute on function db_size_mb(), backup_dump(), backup_restore(jsonb) from public, anon, authenticated;
grant execute on function db_size_mb(), backup_dump() to service_role;
