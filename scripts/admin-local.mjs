// Recrée les comptes administrateurs de la base locale (dev et test) après chaque remise à neuf :
// - le compte admin : LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD ;
// - le compte perso de test : PERSO_ID, PERSO_EMAIL, PERSO_PASSWORD (voir compte-perso.mjs), recréé avec son
//   identifiant fixe pour que ses données sauvegardées puissent lui être rendues.
// Tout vient de .env.local (jamais commité). Passe par l'API d'administration de l'auth locale, qui chiffre le
// mot de passe comme pour une vraie inscription.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const say = (text) => console.log(`🐷 ${text}`);

function envLocal(name) {
  const file = path.join(process.cwd(), '.env.local');
  if (!existsSync(file)) return null;
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((item) => item.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim() : null;
}

const url = envLocal('NEXT_PUBLIC_SUPABASE_URL') ?? '';
const serviceKey = envLocal('SUPABASE_SERVICE_ROLE_KEY');

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  say('Comptes admin non créés : .env.local ne pointe pas sur la base locale.');
  process.exit(0);
}
if (!serviceKey) {
  say('Comptes admin non créés : SUPABASE_SERVICE_ROLE_KEY manque dans .env.local.');
  process.exit(0);
}

const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
const admin = `${url}/auth/v1/admin/users`;

/** Crée le compte, ou remet son rôle et son mot de passe s'il existe déjà (base gardée). */
async function preparer({ nom, id, email, password, pseudo }) {
  const account = {
    ...(id ? { id } : {}),
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'admin' },
    user_metadata: { pseudo },
  };
  const created = await fetch(admin, { method: 'POST', headers, body: JSON.stringify(account) });
  if (created.ok) {
    say(`${nom} prêt : ${email}`);
    return true;
  }

  const list = await fetch(`${admin}?per_page=1000`, { headers });
  const existing = list.ok ? (await list.json()).users?.find((user) => user.email === email.toLowerCase()) : null;
  if (!existing) {
    say(`${nom} non créé (${created.status}) : ${(await created.text()).slice(0, 200)}`);
    return false;
  }
  if (id && existing.id !== id) {
    say(`${nom} : ${email} existe déjà avec un autre identifiant que PERSO_ID, ses sauvegardes ne lui iront pas.`);
    return false;
  }
  const updated = await fetch(`${admin}/${existing.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ password, app_metadata: { ...existing.app_metadata, role: 'admin' } }),
  });
  say(updated.ok ? `${nom} mis à jour : ${email}` : `Mise à jour de ${nom} impossible (${updated.status}).`);
  return updated.ok;
}

const comptes = [
  { nom: 'Compte admin', email: envLocal('LOCAL_ADMIN_EMAIL'), password: envLocal('LOCAL_ADMIN_PASSWORD'), pseudo: 'Admin' },
  { nom: 'Compte perso', id: envLocal('PERSO_ID'), email: envLocal('PERSO_EMAIL'), password: envLocal('PERSO_PASSWORD'), pseudo: 'Moi' },
];

let ok = true;
for (const compte of comptes) {
  if (!compte.email || !compte.password) {
    say(`${compte.nom} non créé : ses identifiants manquent dans .env.local.`);
    continue;
  }
  ok = (await preparer(compte)) && ok;
}
process.exit(ok ? 0 : 1);
