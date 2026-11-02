import type { BankTransaction } from '@/services/csvParser';

export interface CategoryTransactionGroup {
  /** Identifiant stable du bloc : l'id de la catégorie (deux groupes peuvent avoir une catégorie du même nom). */
  key: string;
  categoryLabel: string;
  categoryId: string | null;
  /** Nom du groupe, renseigné seulement quand un autre bloc porte le même nom de catégorie. */
  groupName: string | null;
  totalAmount: number;
  records: BankTransaction[];
}

const UNCATEGORIZED_KEY = 'non-categorise';

/**
 * Regroupe les opérations lues par catégorie (par id, pas par nom). Quand deux catégories de groupes
 * différents portent le même nom, `groupNameByCategoryId` sert à les distinguer à l'écran.
 */
export function groupTransactionsByCategory(
  transactions: BankTransaction[],
  groupNameByCategoryId: ReadonlyMap<string, string> = new Map(),
): CategoryTransactionGroup[] {
  const groups = new Map<string, CategoryTransactionGroup>();

  for (const transaction of transactions) {
    const categoryId = transaction.categoryId;
    const key = categoryId ?? UNCATEGORIZED_KEY;
    const group = groups.get(key) ?? {
      key,
      categoryLabel: categoryId ? (transaction.categoryKey ?? 'Catégorie') : 'Non catégorisé',
      categoryId,
      groupName: null,
      totalAmount: 0,
      records: [],
    };

    group.totalAmount += transaction.amount;
    group.records.push(transaction);
    groups.set(key, group);
  }

  const result = [...groups.values()];
  const labelCounts = new Map<string, number>();
  for (const group of result) {
    const label = group.categoryLabel.toLowerCase();
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }

  return result.map((group) =>
    group.categoryId && (labelCounts.get(group.categoryLabel.toLowerCase()) ?? 0) > 1
      ? { ...group, groupName: groupNameByCategoryId.get(group.categoryId) ?? null }
      : group,
  );
}
