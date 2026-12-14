-- À coller dans Supabase > SQL Editor > Run.
-- Ajoute les 6 nouvelles villas pour pouvoir saisir leurs prix et leur disponibilité dans l'espace admin.
insert into public.listings (title, category) values
  ('Villa Apédokoè', 'appartement'),
  ('Villa Agbodrafo', 'appartement'),
  ('Villa Klikamé', 'appartement'),
  ('Villa Yokoè', 'appartement'),
  ('Villa Zanguéra', 'appartement'),
  ('Villa Atilamonou', 'appartement')
on conflict (title) do nothing;
