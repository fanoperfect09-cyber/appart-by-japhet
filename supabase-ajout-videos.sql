-- Déjà exécuté le 31/12/2026. Vidéos de l'accueil (espace « site-videos ») et lien TikTok.
create table public.site_settings (
  key text primary key check (key in ('tiktok', 'video_accueil', 'video_appartement', 'video_voiture')),
  value text not null check (char_length(value) <= 300),
  updated_at timestamptz not null default now(),
  constraint site_settings_format check (
    case when key = 'tiktok' then value ~ '^https://([a-z]+\.)?tiktok\.com/[^\s"<>]+$'
    else value ~ '^[a-z0-9_-]+\.(mp4|webm)$' end)
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
create policy "reglages visibles par tous" on public.site_settings for select to anon, authenticated using (true);
create policy "admin ajoute les reglages" on public.site_settings for insert to authenticated with check ((select public.is_admin()));
create policy "admin modifie les reglages" on public.site_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin supprime les reglages" on public.site_settings for delete to authenticated using ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-videos', 'site-videos', true, 52428800, array['video/mp4', 'video/webm']);
create policy "site-videos: admin lit" on storage.objects for select to authenticated using (bucket_id = 'site-videos' and (select public.is_admin()));
create policy "site-videos: admin ajoute" on storage.objects for insert to authenticated with check (bucket_id = 'site-videos' and (select public.is_admin()));
create policy "site-videos: admin supprime" on storage.objects for delete to authenticated using (bucket_id = 'site-videos' and (select public.is_admin()));
