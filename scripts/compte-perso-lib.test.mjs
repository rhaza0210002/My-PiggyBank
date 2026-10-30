import { describe, expect, it } from 'vitest';
import { TABLES, cle, completerEnv, filtre, nomSauvegarde, preference, sauvegardesEnTrop } from './compte-perso-lib.mjs';

const ID = '3f0c9a52-6b1e-4d7a-9f3e-2a1b4c5d6e7f';

describe('compte perso : sauvegarde', () => {
  it('ne prend que les lignes du compte, ou les lignes partagées', () => {
    expect(filtre({ table: 'transactions' }, ID)).toBe(`user_id=eq.${ID}`);
    expect(filtre({ table: 'users', colonne: 'id' }, ID)).toBe(`id=eq.${ID}`);
    expect(filtre({ table: 'transac_cat', partage: true }, ID)).toBe('user_id=is.null');
  });

  it("refuse un identifiant qui n'est pas un UUID (pas d'injection dans le filtre)", () => {
    expect(() => filtre({ table: 'transactions' }, `${ID}&or=(user_id.neq.x)`)).toThrow();
    expect(() => filtre({ table: 'transactions' }, '')).toThrow();
  });

  it('remet les catégories avant tout ce qui les référence', () => {
    const ordre = TABLES.map(cle);
    const derniereCategorie = Math.max(ordre.indexOf('transac_cat'), ordre.indexOf('transac_cat:partage'));
    for (const table of ['libelle_transacts', 'budget_entries', 'transactions', 'monthly_actuals']) {
      expect(ordre.indexOf(table)).toBeGreaterThan(derniereCategorie);
    }
    expect(ordre[0]).toBe('users');
    expect(new Set(ordre).size).toBe(ordre.length);
  });

  it('complète les lignes recréées par la remise à neuf, ignore les autres doublons', () => {
    expect(preference({ table: 'users', fusion: true })).toBe('resolution=merge-duplicates,return=minimal');
    expect(preference({ table: 'transactions' })).toBe('resolution=ignore-duplicates,return=minimal');
  });
});

describe('compte perso : fichiers', () => {
  it('nomme les sauvegardes dans un ordre triable', () => {
    expect(nomSauvegarde(new Date('2026-10-30T09:05:07.123Z'))).toBe('perso-2026-10-30T09-05-07.json');
  });

  it('ne garde que les plus récentes', () => {
    const fichiers = ['perso-2026-10-01T00-00-00.json', 'perso-2026-10-03T00-00-00.json', 'perso-2026-10-02T00-00-00.json', 'autre.json'];
    expect(sauvegardesEnTrop(fichiers, 2)).toEqual(['perso-2026-10-01T00-00-00.json']);
    expect(sauvegardesEnTrop(fichiers, 5)).toEqual([]);
  });

  it('ajoute les identifiants absents sans toucher au reste du .env', () => {
    const env = 'A=1\r\nPERSO_EMAIL=deja@la.fr\r\n';
    const resultat = completerEnv(env, { PERSO_ID: 'x', PERSO_EMAIL: 'autre', PERSO_PASSWORD: 'y' });
    expect(resultat.startsWith(env)).toBe(true);
    expect(resultat).toContain('PERSO_ID=x\r\n');
    expect(resultat).toContain('PERSO_PASSWORD=y\r\n');
    expect(resultat).not.toContain('PERSO_EMAIL=autre');
    expect(completerEnv(resultat, { PERSO_ID: 'z' })).toBe(resultat);
  });
});
