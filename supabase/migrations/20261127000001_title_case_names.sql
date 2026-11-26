-- Names already typed get the same capital first letters the app now applies
-- on save (src/lib/format.ts titleCase): first letter of each word upper, the
-- rest kept as typed.
create or replace function title_words(t text) returns text
language sql immutable set search_path = public
as $$
  select string_agg(upper(left(w, 1)) || substr(w, 2), ' ' order by n)
  from regexp_split_to_table(regexp_replace(trim(t), '\s+', ' ', 'g'), ' ') with ordinality x(w, n)
$$;

update customers set name = title_words(name), address = title_words(address), area = title_words(area)
where name <> title_words(name) or address <> title_words(address) or area <> title_words(area);
update drivers set name = title_words(name) where name <> title_words(name);
update expenses set category = title_words(category) where category <> title_words(category);
