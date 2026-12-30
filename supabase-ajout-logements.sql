-- À coller dans Supabase > SQL Editor > Run.
-- Ajoute les 14 nouveaux logements et les 6 voitures pour pouvoir saisir leurs prix et leur disponibilité dans l'espace admin.
insert into public.listings (title, category) values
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
  ('Ford Escape blanc', 'voiture')
on conflict (title) do nothing;
