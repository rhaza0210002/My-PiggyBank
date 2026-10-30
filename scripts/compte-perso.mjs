// Compte perso de test dans la base locale : ses données survivent aux remises à neuf.
//
//   node scripts/compte-perso.mjs init        ajoute PERSO_ID, PERSO_EMAIL et PERSO_PASSWORD à .env.local
//   node scripts/compte-perso.mjs sauver      exporte tes lignes (et les lignes partagées) dans .superpowers/perso/
//   node scripts/compte-perso.mjs restaurer [fichier]   les remet, depuis la dernière sauvegarde par défaut
//
// `yarn db:reset` et `yarn seance-test` sauvegardent avant la remise à neuf et restaurent après. Le compte
// lui-même est recréé par admin-local.mjs, avec son identifiant fixe pour que les liens restent valides.
// Uniquement sur la base locale ; le mot de passe n'est jamais affiché.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  TABLES,
  cle,
  completerEnv,
  contientDesDonnees,
  filtre,
  nomSauvegarde,
  nouveauxIdentifiants,
  preference,
  sauvegardesEnTrop,
} from './compte-perso-lib.mjs';

const say = (text) => console.log(`🐷 ${text}`);
const ENV = path.join(process.cwd(), '.env.local');
const DOSSIER = path.join(process.cwd(), '.superpowers', 'perso');
const PAGE = 1000;

function envLocal(name) {
  if (!existsSync(ENV)) return null;
  const line = readFileSync(ENV, 'utf8').split(/\r?\n/).find((item) => item.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim() : null;
}

function connexion() {
  const url = envLocal('NEXT_PUBLIC_SUPABASE_URL') ?? '';
  const cleService = envLocal('SUPABASE_SERVICE_ROLE_KEY');
  const id = envLocal('PERSO_ID');
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    say('Compte perso ignoré : .env.local ne pointe pas sur la base locale.');
    return null;
  }
  if (!cleService || !id) {
    say('Compte perso ignoré : lance d’abord « node scripts/compte-perso.mjs init ».');
    return null;
  }
  const headers = { apikey: cleService, Authorization: `Bearer ${cleService}`, 'Content-Type': 'application/json' };
  return { rest: `${url}/rest/v1`, headers, id };
}

function init() {
  const avant = existsSync(ENV) ? readFileSync(ENV, 'utf8') : '';
  const apres = completerEnv(avant, nouveauxIdentifiants());
  if (apres === avant) {
    say('Identifiants du compte perso déjà présents dans .env.local.');
    return 0;
  }
  writeFileSync(ENV, apres);
  say(`Identifiants du compte perso ajoutés à .env.local (${envLocal('PERSO_EMAIL')}). Lance « yarn db:admin » pour créer le compte.`);
  return 0;
}

async function lireTable(c, spec) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const reponse = await fetch(
      `${c.rest}/${spec.table}?select=*&${filtre(spec, c.id)}&order=${spec.ordre}&limit=${PAGE}&offset=${debut}`,
      { headers: c.headers },
    );
    if (!reponse.ok) throw new Error(`lecture de ${spec.table} impossible (${reponse.status})`);
    const page = await reponse.json();
    lignes.push(...page);
    if (page.length < PAGE) return lignes;
  }
}

async function sauver() {
  const c = connexion();
  if (!c) return 0;
  const sauvegarde = {};
  try {
    for (const spec of TABLES) sauvegarde[cle(spec)] = await lireTable(c, spec);
  } catch (erreur) {
    // Pas de remise à neuf sans sauvegarde : le code d'erreur arrête `yarn db:reset`.
    say(`Sauvegarde du compte perso impossible : ${erreur.message}. La base est-elle démarrée ?`);
    return 1;
  }
  // Une sauvegarde vide (restauration ratée, compte neuf) ne doit pas passer devant une bonne.
  if (!contientDesDonnees(sauvegarde)) {
    say('Compte perso : rien à sauvegarder pour l’instant.');
    return 0;
  }
  mkdirSync(DOSSIER, { recursive: true });
  const fichier = path.join(DOSSIER, nomSauvegarde(new Date()));
  writeFileSync(fichier, JSON.stringify({ version: 1, id: c.id, tables: sauvegarde }, null, 1));
  for (const ancien of sauvegardesEnTrop(readdirSync(DOSSIER))) rmSync(path.join(DOSSIER, ancien));
  const total = TABLES.filter((spec) => !spec.partage).reduce((n, spec) => n + sauvegarde[cle(spec)].length, 0);
  say(`Compte perso sauvegardé : ${total} lignes → ${path.relative(process.cwd(), fichier)}`);
  return 0;
}

async function inserer(c, spec, lignes) {
  const envoyer = (lot) =>
    fetch(`${c.rest}/${spec.table}`, {
      method: 'POST',
      headers: { ...c.headers, Prefer: preference(spec) },
      body: JSON.stringify(lot),
    });
  const erreurs = [];
  for (let debut = 0; debut < lignes.length; debut += PAGE) {
    const lot = lignes.slice(debut, debut + PAGE);
    if ((await envoyer(lot)).ok) continue;
    // Un lot refusé : ligne par ligne, pour ne perdre que celles qui ne rentrent plus.
    for (const ligne of lot) {
      const reponse = await envoyer([ligne]);
      if (!reponse.ok) erreurs.push((await reponse.json().catch(() => ({}))).message ?? `erreur ${reponse.status}`);
    }
  }
  return erreurs;
}

async function restaurer(nom) {
  const c = connexion();
  if (!c) return 0;
  const fichiers = existsSync(DOSSIER) ? readdirSync(DOSSIER).filter((f) => /^perso-[\dT-]+\.json$/.test(f)).sort() : [];
  const choisi = nom ? path.basename(nom) : fichiers.at(-1);
  if (!choisi || !existsSync(path.join(DOSSIER, choisi))) {
    say(nom ? `Sauvegarde introuvable : ${choisi}` : 'Compte perso : aucune sauvegarde à restaurer.');
    return nom ? 1 : 0;
  }
  const { id, tables } = JSON.parse(readFileSync(path.join(DOSSIER, choisi), 'utf8'));
  if (id !== c.id) {
    say(`La sauvegarde ${choisi} appartient à un autre compte que PERSO_ID : rien n’est restauré.`);
    return 1;
  }
  let echecs = 0;
  for (const spec of TABLES) {
    const lignes = tables[cle(spec)] ?? [];
    if (lignes.length === 0) continue;
    const erreurs = await inserer(c, spec, lignes);
    echecs += erreurs.length;
    if (erreurs.length === 0) {
      if (!spec.partage) say(`  ${spec.table} : ${lignes.length} lignes`);
    } else {
      say(`  ${cle(spec)} : ${erreurs.length} ligne(s) sur ${lignes.length} refusée(s), par ex. « ${erreurs[0]} »`);
    }
  }
  say(
    echecs === 0
      ? `Compte perso restauré depuis ${choisi}.`
      : `Compte perso restauré en partie (${echecs} ligne(s) refusée(s)) : la sauvegarde ${choisi} est gardée telle quelle.`,
  );
  return echecs === 0 ? 0 : 1;
}

const [commande, argument] = process.argv.slice(2);
const actions = { init, sauver, restaurer: () => restaurer(argument) };
if (!actions[commande]) {
  say('Usage : node scripts/compte-perso.mjs init | sauver | restaurer [fichier]');
  process.exit(1);
}
process.exit(await actions[commande]());
