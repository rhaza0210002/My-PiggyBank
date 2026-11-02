import { describe, expect, it } from 'vitest';
import type { BankTransaction } from '@/services/csvParser';
import { groupTransactionsByCategory } from '@/utils/csvTransactionGrouping';

function transaction(id: string, amount: number, categoryId: string | null, categoryKey: string | null): BankTransaction {
  return {
    id,
    date: '01/11/2026',
    label: '',
    detail: '',
    rawDetail: '',
    amount,
    categoryId,
    categoryLabel: categoryKey,
    categoryKey,
    type: 'AUTRE',
  };
}

describe('groupTransactionsByCategory', () => {
  it('sépare deux catégories du même nom dans deux groupes et nomme leur groupe', () => {
    const groups = groupTransactionsByCategory(
      [
        transaction('a', -10, 'cat-reelle', 'Professionnel'),
        transaction('b', -5, 'cat-reserve', 'Professionnel'),
        transaction('c', -2, 'cat-reelle', 'Professionnel'),
      ],
      new Map([
        ['cat-reelle', 'Transactions réelles'],
        ['cat-reserve', 'Réserve de frais'],
      ]),
    );

    expect(groups).toHaveLength(2);
    expect(groups.map((group) => [group.key, group.groupName, group.totalAmount, group.records.length])).toEqual([
      ['cat-reelle', 'Transactions réelles', -12, 2],
      ['cat-reserve', 'Réserve de frais', -5, 1],
    ]);
  });

  it('ne montre pas le groupe quand le nom est unique', () => {
    const groups = groupTransactionsByCategory(
      [transaction('a', -10, 'cat-1', 'Loyer'), transaction('b', 20, null, null)],
      new Map([['cat-1', 'Décaissement services']]),
    );

    expect(groups.map((group) => [group.key, group.categoryLabel, group.groupName])).toEqual([
      ['cat-1', 'Loyer', null],
      ['non-categorise', 'Non catégorisé', null],
    ]);
  });
});
