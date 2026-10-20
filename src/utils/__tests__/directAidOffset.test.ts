import { describe, expect, it } from 'vitest';
import { applyDirectAidOffsets, type OffsetRow } from '@/utils/directAidOffset';

const euros = (amount: number) => `${amount} €`;
const apl = (actual: number): OffsetRow => ({ categoryId: 'apl', label: 'A.P.L', budget: 286, actual });
const loyer = (actual: number): OffsetRow => ({ categoryId: 'loyer', label: 'Loyer', budget: 415, actual });

describe('applyDirectAidOffsets', () => {
  it('APL versée au propriétaire : ni le loyer ni l’APL ne sont en écart, avec une note des deux côtés', () => {
    const { incomeRows, expenseRows } = applyDirectAidOffsets([apl(0)], [loyer(-129)], euros);
    expect(incomeRows[0]).toMatchObject({ actual: 286 });
    expect(expenseRows[0]).toMatchObject({ actual: -415 });
    expect(incomeRows[0].note).toContain('286 €');
    expect(expenseRows[0].note).toContain('286 €');
  });

  it('ne compense que ce que le loyer a coûté en moins : un vrai écart reste visible', () => {
    const { incomeRows, expenseRows } = applyDirectAidOffsets([apl(0)], [loyer(-200)], euros);
    expect(incomeRows[0].actual).toBe(215);
    expect(expenseRows[0].actual).toBe(-415);
  });

  it('APL reçue sur le compte et loyer payé en entier : rien ne change', () => {
    const { incomeRows, expenseRows } = applyDirectAidOffsets([apl(286)], [loyer(-415)], euros);
    expect(incomeRows[0]).toEqual(apl(286));
    expect(expenseRows[0]).toEqual(loyer(-415));
  });

  it('sans catégorie loyer ou APL, rien ne change', () => {
    const salaire: OffsetRow = { categoryId: 's', label: 'Salaire', budget: 1800, actual: 1700 };
    const { incomeRows } = applyDirectAidOffsets([salaire], [loyer(-129)], euros);
    expect(incomeRows[0]).toEqual(salaire);
  });

  it('garde le solde du mois identique', () => {
    const before = 0 - 129;
    const { incomeRows, expenseRows } = applyDirectAidOffsets([apl(0)], [loyer(-129)], euros);
    expect(incomeRows[0].actual + expenseRows[0].actual).toBe(before);
  });
});
