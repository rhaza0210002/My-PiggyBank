-- Catégories partagées du groupe « Transactions réelles », créées au pointage par un administrateur.
-- Identifiants fixes (ceux de la base de dev) pour que les liens restent les mêmes partout.
-- Sans effet sur une base qui les a déjà, sous cet identifiant ou sous ce libellé.
insert into public.transac_cat (id, label, cat_group_key, user_id) values
  ('a227aa01-8265-4197-a6f5-547a92bf437e', 'Péage', 4, null),
  ('c2816a27-7cbf-4eb5-ad45-5e054b2b1e83', 'Santé', 4, null),
  ('7a80f442-5c6b-4778-aee3-235614cbfbd7', 'Transports', 4, null),
  ('f56b3983-7984-4f92-ba66-2f1e2772fc15', 'virement émis', 4, null),
  ('c640a926-43af-4dfc-81b2-ab7cb723fb8e', 'Virements reçus', 4, null)
on conflict do nothing;
