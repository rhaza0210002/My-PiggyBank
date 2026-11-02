-- Un nom de catégorie n'est unique que dans son groupe : « Professionnel » peut exister
-- dans « Transactions réelles » et dans « Réserve de frais ».
-- L'ancienne contrainte unique (label) portait sur toute la table et bloquait ce cas.
-- L'unicité par groupe reste garantie par transac_cat_own_label_uidx (catégories personnelles),
-- transac_cat_shared_label_uidx (catégories communes) et le trigger transac_cat_validate.
alter table public.transac_cat drop constraint if exists transac_cat_label_key;
