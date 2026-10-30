// Logique pure du compte perso de test (testée) : quelles lignes sauvegarder, dans quel ordre les remettre,
// quelles sauvegardes garder. Les appels réseau et les fichiers restent dans compte-perso.mjs.
import { randomBytes, randomUUID } from 'node:crypto';

/** Nombre de sauvegardes gardées dans .superpowers/perso/. */
export const SAUVEGARDES_GARDEES = 10;

/**
 * Tables sauvegardées, dans l'ordre de restauration (les catégories avant ce qui les référence).
 * `partage` : lignes communes à tous les comptes (user_id vide), que tu crées en tant qu'admin.
 * `fusion` : la ligne peut déjà exister après la remise à neuf (créée par un déclencheur), on la complète.
 * `ordre` : tri stable pour lire la table par pages.
 * Les abonnements aux notifications ne sont pas gardés : ils sont liés au navigateur du moment.
 */
export const TABLES = [
  { table: 'users', colonne: 'id', ordre: 'id', fusion: true },
  { table: 'transac_cat', ordre: 'id', partage: true },
  { table: 'transac_cat', ordre: 'id' },
  { table: 'libelle_transacts', ordre: 'id', partage: true },
  { table: 'libelle_transacts', ordre: 'id' },
  { table: 'budget_entries', ordre: 'id' },
  { table: 'transactions', ordre: 'id' },
  { table: 'user_settings', ordre: 'user_id', fusion: true },
  { table: 'archived_months', ordre: 'year,month_index' },
  { table: 'monthly_actuals', ordre: 'year,month_index,category_id' },
];

/** Tables dont le contenu prouve que la sauvegarde n'est pas vide (la ligne users existe toujours). */
export function contientDesDonnees(sauvegarde) {
  return TABLES.some((spec) => !spec.partage && spec.table !== 'users' && (sauvegarde[cle(spec)]?.length ?? 0) > 0);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Filtre PostgREST des lignes d'une table : celles du compte, ou les lignes partagées. */
export function filtre(spec, id) {
  if (!UUID.test(id)) throw new Error('Identifiant du compte perso invalide (PERSO_ID).');
  if (spec.partage) return 'user_id=is.null';
  return `${spec.colonne ?? 'user_id'}=eq.${id}`;
}

/** Clé d'une entrée de la sauvegarde : une table peut y figurer deux fois (partagé et perso). */
export function cle(spec) {
  return spec.partage ? `${spec.table}:partage` : spec.table;
}

/** En-tête « Prefer » de l'insertion : compléter une ligne existante, ou ignorer celles déjà là. */
export function preference(spec) {
  return `resolution=${spec.fusion ? 'merge' : 'ignore'}-duplicates,return=minimal`;
}

/** Nom de fichier d'une sauvegarde, triable par date : perso-2026-10-30T10-05-00.json. */
export function nomSauvegarde(date) {
  return `perso-${date.toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
}

/** Sauvegardes à supprimer pour n'en garder que les plus récentes. */
export function sauvegardesEnTrop(fichiers, garder = SAUVEGARDES_GARDEES) {
  const sauvegardes = fichiers.filter((nom) => /^perso-[\dT-]+\.json$/.test(nom)).sort();
  return sauvegardes.slice(0, Math.max(0, sauvegardes.length - garder));
}

/** Identifiants du compte perso à ajouter à .env.local s'ils n'y sont pas encore. */
export function nouveauxIdentifiants() {
  return {
    PERSO_ID: randomUUID(),
    PERSO_EMAIL: 'moi@piggybank.local',
    PERSO_PASSWORD: randomBytes(24).toString('base64url'),
  };
}

/** Ajoute à un .env les clés absentes, sans toucher aux lignes existantes ni à leurs fins de ligne. */
export function completerEnv(contenu, valeurs) {
  const fin = contenu.includes('\r\n') ? '\r\n' : '\n';
  const presentes = new Set(contenu.split(/\r?\n/).map((ligne) => ligne.split('=')[0]));
  const ajouts = Object.entries(valeurs).filter(([nom]) => !presentes.has(nom));
  if (ajouts.length === 0) return contenu;
  const base = contenu === '' || contenu.endsWith('\n') ? contenu : contenu + fin;
  const bloc = ['# Compte perso de test (base locale), gardé à chaque remise à neuf', ...ajouts.map(([n, v]) => `${n}=${v}`)];
  return base + fin + bloc.join(fin) + fin;
}
