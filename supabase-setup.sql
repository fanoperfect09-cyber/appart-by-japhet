-- =====================================================================
-- Appart by Japhet : base de données de l'espace admin
-- À coller UNE FOIS dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1. TABLES -----------------------------------------------------------

-- Messages et demandes envoyés depuis les formulaires du site
create table if not exists public.leads (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source     text not null check (source in ('contact', 'reservation', 'chat')),
  name       text not null check (char_length(name) between 1 and 100),
  phone      text check (phone is null or char_length(phone) <= 40),
  service    text check (service is null or char_length(service) <= 100),
  duration   text check (duration is null or char_length(duration) <= 60),
  message    text check (message is null or char_length(message) <= 2000),
  status     text not null default 'nouveau'
             check (status in ('nouveau', 'contacte', 'confirme', 'annule'))
);

-- Statistiques anonymes de visites (aucun nom, aucun numéro)
create table if not exists public.events (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  session_id text not null check (char_length(session_id) <= 64),
  type       text not null check (type in ('page_view', 'whatsapp_click', 'booking_open')),
  label      text check (label is null or char_length(label) <= 150),
  referrer   text check (referrer is null or char_length(referrer) <= 200),
  device     text check (device in ('mobile', 'desktop'))
);
create index if not exists events_created_at_idx on public.events (created_at desc);

-- Offres : prix et disponibilité modifiables depuis l'admin
create table if not exists public.listings (
  id         uuid primary key default gen_random_uuid(),
  title      text not null unique,
  category   text not null check (category in ('appartement', 'voiture', 'terrain')),
  price_text text check (price_text is null or char_length(price_text) <= 100),
  available  boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.listings (title, category) values
  ('Appartement Signature', 'appartement'),
  ('Appartement Confort', 'appartement'),
  ('Villa Piscine', 'appartement'),
  ('Villa Apédokoè', 'appartement'),
  ('Villa Agbodrafo', 'appartement'),
  ('Villa Klikamé', 'appartement'),
  ('Villa Yokoè', 'appartement'),
  ('Villa Zanguéra', 'appartement'),
  ('Villa Atilamonou', 'appartement'),
  ('Villa Avédji', 'appartement'),
  ('Villa Agoè', 'appartement'),
  ('Villa Duplex Avédji', 'appartement'),
  ('Appartement Togo 2000', 'appartement'),
  ('Appartement Adidogomé', 'appartement'),
  ('Villa Assiyéyé', 'appartement'),
  ('Chambre Salon Union', 'appartement'),
  ('Chambre Salon Adidoadin', 'appartement'),
  ('Chambre Salon Ebomaf', 'appartement'),
  ('Chambre Salon VIP', 'appartement'),
  ('Chambre Salon Djidjolé', 'appartement'),
  ('Studio Léo 2000', 'appartement'),
  ('Studio Limousine', 'appartement'),
  ('Studio Totsi', 'appartement'),
  ('Studio Adidogomé', 'appartement'),
  ('Chambre Salon Télessou', 'appartement'),
  ('Appartement Entreprise Union', 'appartement'),
  ('Ford Escape bleu', 'voiture'),
  ('Ford Escape beige', 'voiture'),
  ('Ford Escape gris foncé', 'voiture'),
  ('Kia Sorento noir', 'voiture'),
  ('Ford Escape doré', 'voiture'),
  ('Ford Escape blanc', 'voiture'),
  ('Mobilité sans contraintes', 'voiture'),
  ('Un terrain pour bâtir demain', 'terrain')
on conflict (title) do nothing;

-- 2. QUI EST ADMINISTRATEUR ? ----------------------------------------
-- Seul ce compte (créé dans Supabase > Authentication > Users) a accès.
-- Changez l'adresse ici si vous utilisez un autre email.
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'appartbyjaphet@gmail.com'
$$;

-- 3. STATISTIQUES POUR LE TABLEAU DE BORD ----------------------------
create or replace function public.admin_stats(days int default 30)
returns json
language sql
stable
as $$
  with e as (
    select * from public.events
    where created_at >= now() - make_interval(days => days)
  )
  select json_build_object(
    'visitors',        (select count(distinct session_id) from e where type = 'page_view'),
    'page_views',      (select count(*) from e where type = 'page_view'),
    'whatsapp_clicks', (select count(*) from e where type = 'whatsapp_click'),
    'booking_opens',   (select count(*) from e where type = 'booking_open'),
    'by_day', coalesce((
      select json_agg(json_build_object('day', d, 'visitors', v) order by d)
      from (
        select (created_at at time zone 'UTC')::date as d, count(distinct session_id) as v
        from e where type = 'page_view' group by 1
      ) x), '[]'::json),
    'top_offers', coalesce((
      select json_agg(json_build_object('label', label, 'n', n) order by n desc)
      from (
        select label, count(*) as n from e
        where type = 'booking_open' and label is not null
        group by label order by n desc limit 8
      ) x), '[]'::json),
    'top_referrers', coalesce((
      select json_agg(json_build_object('label', label, 'n', n) order by n desc)
      from (
        select coalesce(nullif(referrer, ''), 'Accès direct') as label, count(distinct session_id) as n
        from e where type = 'page_view'
        group by 1 order by n desc limit 8
      ) x), '[]'::json)
  )
$$;

-- 4. SÉCURITÉ (RLS) ---------------------------------------------------
alter table public.leads    enable row level security;
alter table public.events   enable row level security;
alter table public.listings enable row level security;

-- Les visiteurs peuvent seulement ÉCRIRE un message ou un événement,
-- jamais lire ceux des autres.
drop policy if exists "visiteurs envoient des messages" on public.leads;
create policy "visiteurs envoient des messages" on public.leads
  for insert to anon, authenticated
  with check (status = 'nouveau');

drop policy if exists "visiteurs envoient des evenements" on public.events;
create policy "visiteurs envoient des evenements" on public.events
  for insert to anon, authenticated
  with check (true);

-- Tout le monde peut voir les offres (prix, disponibilité)
drop policy if exists "offres visibles par tous" on public.listings;
create policy "offres visibles par tous" on public.listings
  for select to anon, authenticated
  using (true);

-- L'administrateur peut tout lire, modifier, supprimer
drop policy if exists "admin gere les messages" on public.leads;
create policy "admin gere les messages" on public.leads
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin lit les evenements" on public.events;
create policy "admin lit les evenements" on public.events
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admin gere les offres" on public.listings;
create policy "admin gere les offres" on public.listings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 5. DROITS D'ACCÈS ---------------------------------------------------
grant usage on schema public to anon, authenticated;
grant insert on public.leads, public.events to anon;
grant select on public.listings to anon;
grant select, insert, update, delete on public.leads, public.events, public.listings to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.admin_stats(int) to authenticated;
