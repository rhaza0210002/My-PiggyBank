# My PiggyBank

Application de suivi de budget : budget annuel et mensuel, import de relevés CSV (Société Générale),
catégorisation automatique des transactions et comparaison budget / dépenses réelles.

Stack : Next.js 16 (App Router), React 19, Tailwind 4, Supabase (auth + base Postgres).

## Démarrer

```bash
yarn install
cp .env.example .env.local   # puis y mettre les valeurs de la base locale (voir plus bas)
yarn db:start                # base de dev locale dans Docker (Docker Desktop doit tourner)
yarn dev
```

Variables d'environnement (`.env.local`, jamais commité) :

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé publique (anon) du projet |

Scripts : `yarn dev`, `yarn build`, `yarn lint`, `yarn typecheck`, `yarn test`, et pour la base locale
`yarn db:start`, `yarn db:stop`, `yarn db:reset`, `yarn db:migration <nom>`, `yarn db:admin`.

## Base de données (Supabase)

### Trois environnements, une seule règle

| Environnement | Où | Données |
|---|---|---|
| **Dev** | Supabase local dans Docker (`yarn db:start`, API sur `http://127.0.0.1:55321`) | fictives (`supabase/seed.sql`) |
| **Test** | la même base locale, **remise à neuf** par `yarn seance-test` (sauf `--garder-donnees`) ; les testeurs la joignent par l'app (`/supabase`), seule exposée par le tunnel Cloudflare | fictives |
| **Prod** | projet Supabase « my PiggyBank » (`uwszahzlzopzguvkrliu`) | les vraies |

**Toute modification de la base passe par un fichier de `supabase/migrations/`**, jamais à la main dans
le SQL Editor. Une migration est essayée en local d'abord, puis n'est appliquée à la prod qu'après accord.

```bash
yarn db:migration ajout_colonne_x   # crée supabase/migrations/<horodatage>_ajout_colonne_x.sql
yarn db:reset                       # rejoue toutes les migrations + seed.sql sur la base locale
```

- `supabase/config.toml` : pile locale `my-piggybank`, ports **553xx** (le projet manaquest garde les 543xx).
  Studio : `http://127.0.0.1:55323`, e-mails envoyés par l'auth locale : `http://127.0.0.1:55324`.
- `supabase/migrations/20261019120000_reference_prod.sql` : la structure réelle de la prod au 19 octobre 2026
  (tables, RLS, fonctions, triggers, droits). Elle remplace les migrations d'avant, appliquées à la main et
  gardées pour mémoire dans `supabase/migrations-historique/`.
- `supabase/migrations/20261019130000_donnees_de_reference.sql` : groupes, catégories et règles partagées dont
  l'app a besoin partout (prod comprise), sans les règles aux noms personnels.
- `supabase/seed.sql` (base locale seulement) : deux comptes fictifs et un petit budget :
  `dev@piggybank.local` / `piggybank-dev` et `admin@piggybank.local` / `piggybank-admin` (administrateur).
- Ton compte admin est recréé dans la base locale après chaque remise à neuf (`yarn db:reset`, séance de
  test), avec `LOCAL_ADMIN_EMAIL` et `LOCAL_ADMIN_PASSWORD` de `.env.local` ; `yarn db:admin` le recrée à la main.
- **Ton compte perso de test** (`PERSO_ID`, `PERSO_EMAIL`, `PERSO_PASSWORD` dans `.env.local`, générés une fois par
  `yarn perso:init`) : admin, avec un identifiant fixe, et ses données **survivent aux remises à neuf**. `yarn db:reset`
  et `yarn seance-test` sauvegardent ses lignes (et les catégories et règles partagées) dans `.superpowers/perso/`
  (10 dernières gardées), puis les remettent ; si une ligne ne rentre plus après une migration, la restauration le dit
  table par table. À la main : `yarn perso:sauver`, `yarn perso:restaurer [fichier]`. Le Pilotage s'y connecte tout seul.
- `.env.local` en dev : `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321`, et les clés `ANON_KEY` et
  `SERVICE_ROLE_KEY` affichées par `npx supabase status -o env`. Les valeurs de prod ne servent qu'à Vercel.

## Authentification

La session Supabase est stockée dans des cookies (`@supabase/ssr`). `src/proxy.ts` redirige vers
`/connexion` toute requête sans session valide ; `/connexion`, `/inscription` et `/mot-de-passe-oublie`
sont publiques (plus les pages légales).

### Confirmation par e-mail, mot de passe oublié, Google

Les liens reçus par e-mail et le retour de Google passent par `/auth/callback`, qui échange le code
contre une session puis redirige (`/nouveau-mot-de-passe` pour la récupération). Réglages à faire dans
le tableau de bord Supabase (rien n'est configurable depuis le code) :

1. **Authentication → Sign In / Providers → Email** : activer « Confirm email ».
2. **Authentication → URL Configuration** : *Site URL* = l'adresse du site, et dans *Redirect URLs* ajouter
   `https://<domaine>/auth/callback` et `http://localhost:3000/auth/callback`.
3. **Authentication → Sign In / Providers → Google** : activer, puis renseigner l'ID et le secret client
   créés dans Google Cloud Console (*APIs & Services → Credentials → OAuth client ID, type Web*), avec
   comme URI de redirection autorisée celle affichée par Supabase (`https://<ref>.supabase.co/auth/v1/callback`).
4. Optionnel : brancher un SMTP personnalisé (le SMTP par défaut est très limité en envois) et
   personnaliser les modèles d'e-mail en français.

### Administrateur

Les catégories (`transac_cat`) sont partagées entre tous les comptes : seul un utilisateur dont
`app_metadata.role` vaut `admin` peut en créer, modifier ou supprimer (politiques RLS via
`public.is_admin()`). Il les crée depuis la page Rapprochement. Pour nommer un administrateur, dans le
SQL Editor (puis se reconnecter, le rôle est lu dans le jeton) :

```sql
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
 where email = 'votre@email';
```

## RGPD

- **Pages publiques** : `/mentions-legales`, `/confidentialite`, `/cookies`, `/accessibilite`, `/conditions` (groupe `src/app/(legal)`), liées dans le pied de page. Leurs textes sont un point de départ à relire et à valider ; ce ne sont pas des conseils juridiques.
- **Identité de l'éditeur** : à renseigner via `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_LEGAL_DIRECTOR`, `NEXT_PUBLIC_CONTACT_EMAIL` (voir `.env.example`). Tant qu'elles sont vides, un repère « à renseigner » s'affiche.
- **Droits des personnes** : page `Compte > Mes données` — export JSON (accès, portabilité) et suppression du compte (effacement, `public.delete_my_account()`, comprise dans la migration de référence).
- **Consentement** : case d'acceptation des conditions à l'inscription (date et version enregistrées dans les métadonnées du compte). Aucun cookie non essentiel : pas de bandeau.
- **Appareil** : le cache d'affichage du budget (`localStorage`) est effacé à la déconnexion et à la suppression du compte.

## Progression et récompenses

Pensée pour les personnes neuroatypiques (dont TDAH) : une seule action mise en avant par écran, des
étapes courtes, un retour immédiat. Les points, niveaux et badges sont **calculés** à partir des
opérations pointées (`src/utils/gamification.ts`), rien n'est stocké : on ne peut donc rien perdre.
Un mois manqué passe en « à rattraper » (sans pénalité) et le terminer plus tard rapporte un bonus.
Les astuces du tableau de bord sont dans `src/utils/tips.ts`.

## Tests et CI

`yarn test` lance Vitest sur la logique pure (parsing CSV, déduplication, regroupement par catégorie,
écarts budget/réel, totaux). Les tests sont dans des dossiers `__tests__` à côté du code testé.

La CI GitHub (`.github/workflows/ci.yml`) exécute sur chaque pull request et sur `main` :
`yarn lint`, `yarn typecheck`, `yarn test` puis `yarn build` (avec de fausses valeurs Supabase,
le build n'appelle pas la base).

## Déploiement

L'application est un projet Next.js standard, déployable sur Vercel :

1. Importer le dépôt GitHub dans Vercel (framework détecté : Next.js, commande `yarn build`).
2. Définir `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` pour Production et Preview.
3. Dans Supabase, Authentication > URL Configuration : mettre l'URL de production dans *Site URL* et
   ajouter les URL de preview dans *Redirect URLs*.
4. Migrations en prod, après accord seulement : `npx supabase link --project-ref uwszahzlzopzguvkrliu`, puis
   `npx supabase db push`. La première fois, marquer la migration de référence comme déjà appliquée :
   `npx supabase migration repair --status applied 20261019120000`.

## Structure

```
src/app/          pages (dashboard, budgetmensual, budgetannual, csvUploader, depense-reelle, ...)
src/components/   composants (forms, header, tables, charts, homecards)
src/services/     accès Supabase et parseur CSV
src/hooks/        useBudget, useStorage
src/lib/          client Supabase navigateur
src/proxy.ts      protection des routes
```
