-- Additive migration; existing products remain ordinary products.
alter table public.styleloft_products add column variants jsonb not null default '[]'::jsonb
  check (jsonb_typeof(variants) = 'array' and jsonb_array_length(variants) <= 50);
create table public.styleloft_categories (
  name text primary key check (length(btrim(name)) between 1 and 100 and lower(btrim(name)) not in ('all','__new_category__'))
);
create unique index styleloft_categories_name_ci on public.styleloft_categories(lower(name));
alter table public.styleloft_categories enable row level security;
revoke all on public.styleloft_categories from anon, authenticated;
grant select, insert on public.styleloft_categories to authenticated;
create policy "Owner reads categories" on public.styleloft_categories for select to authenticated
 using (exists (select 1 from public.styleloft_admins a where a.user_id = (select auth.uid())));
create policy "Owner adds categories" on public.styleloft_categories for insert to authenticated
 with check (exists (select 1 from public.styleloft_admins a where a.user_id = (select auth.uid())));
insert into public.styleloft_categories(name)
select distinct btrim(category) from public.styleloft_products
where length(btrim(category)) between 1 and 100 and lower(btrim(category)) not in ('all','__new_category__')
on conflict do nothing;
