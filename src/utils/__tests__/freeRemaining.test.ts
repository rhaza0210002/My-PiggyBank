import { describe, expect, it } from 'vitest';
import { computeFreeRemaining } from '@/utils/freeRemaining';

const groups = [
  { id: 1, label: 'decaissement', libelle: 'Décaissement services' },
  { id: 2, label: 'reserve', libelle: 'Réserve de frais' },
  { id: 3, label: 'revenu', libelle: 'Revenus' },
  { id: 4, label: 'transac_reelle', libelle: 'Transactions réelles' },
];
const categories = [
  { id: 'loyer', cat_group_key: 1 },
  { id: 'alim', cat_group_key: 2 },
  { id: 'loisir', cat_group_key: 2 },
  { id: 'salaire', cat_group_key: 3 },
  { id: 'apl', cat_group_key: 3 },
  { id: 'peage', cat_group_key: 4 },
];
const budget = new Map([
  ['loyer', 415],
  ['alim', 100],
  ['salaire', 600],
  ['apl', 290],
]);

const run = (transactions: Array<{ amount: number; category_id: string | null }>) =>
  computeFreeRemaining({ groups, categories, budgetByCategoryId: budget, transactions });

describe('computeFreeRemaining', () => {
  it('sans relevé : revenus prévus moins toutes les dépenses prévues', () => {
    expect(run([])).toEqual({ amount: 600 + 290 - 415 - 100, isPlannedOnly: true });
  });

  it('un dépassement fait baisser le restant, une dépense en dessous du budget reste réservée', () => {
    expect(run([{ amount: -130, category_id: 'alim' }, { amount: -200, category_id: 'loyer' }])?.amount).toBe(
      600 + 290 - 415 - 130,
    );
  });

  it('un revenu arrivé remplace le prévu', () => {
    expect(run([{ amount: 580, category_id: 'salaire' }])?.amount).toBe(580 + 290 - 415 - 100);
  });

  it('les opérations hors budget comptent telles quelles', () => {
    expect(
      run([
        { amount: -12, category_id: 'peage' },
        { amount: -8, category_id: null },
        { amount: 5, category_id: 'loisir' },
      ])?.amount,
    ).toBe(600 + 290 - 415 - 100 - 12 - 8 + 5);
  });

  it('APL versée au propriétaire : loyer payé en moins et APL jamais reçue se compensent', () => {
    expect(run([{ amount: -125, category_id: 'loyer' }])?.amount).toBe(600 + 290 - 415 - 100);
  });

  it('sans budget ce mois-ci : rien à calculer', () => {
    expect(
      computeFreeRemaining({ groups, categories, budgetByCategoryId: new Map(), transactions: [] }),
    ).toBeNull();
  });
});
