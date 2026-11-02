import { isIncomeGroup, isRealTransactionsGroup } from '@/utils/budgetComparison';

interface GroupInput {
  id: number;
  label?: string | null;
  libelle?: string | null;
}

interface CategoryInput {
  id: string;
  cat_group_key: number;
}

interface FreeRemainingInput {
  groups: GroupInput[];
  categories: CategoryInput[];
  /** Budget du mois : montants saisis en positif, par catégorie. */
  budgetByCategoryId: ReadonlyMap<string, number>;
  /** Opérations du mois, montant signé (négatif = dépense). */
  transactions: ReadonlyArray<{ amount: number | string; category_id: string | null }>;
}

export interface FreeRemaining {
  amount: number;
  /** Aucune opération du mois : le montant ne vient que du budget. */
  isPlannedOnly: boolean;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Restant libre du mois : ce qui reste une fois les dépenses prévues mises de côté.
 * - revenu : le réel dès qu'il est arrivé, sinon le prévu ;
 * - dépense budgétée : le plus grand du budget et du dépensé (un dépassement fait baisser le restant,
 *   une dépense pas encore faite reste réservée) ;
 * - opération hors budget (groupe du pointage, catégorie sans groupe, non catégorisée) : comptée telle quelle.
 * Renvoie null sans budget pour ce mois : il n'y a alors rien à prévoir.
 */
export function computeFreeRemaining({
  groups,
  categories,
  budgetByCategoryId,
  transactions,
}: FreeRemainingInput): FreeRemaining | null {
  const hasBudget = [...budgetByCategoryId.values()].some((amount) => amount !== 0);
  if (!hasBudget) return null;

  const groupById = new Map(groups.map((group) => [group.id, group]));
  const budgetedGroupOf = new Map<string, GroupInput>();
  categories.forEach((category) => {
    const group = groupById.get(category.cat_group_key);
    if (group && !isRealTransactionsGroup(group)) budgetedGroupOf.set(category.id, group);
  });

  const actualByCategoryId = new Map<string, number>();
  let outsideBudget = 0;
  transactions.forEach(({ amount, category_id: categoryId }) => {
    const value = Number(amount);
    if (!Number.isFinite(value)) return;
    if (categoryId && budgetedGroupOf.has(categoryId)) {
      actualByCategoryId.set(categoryId, (actualByCategoryId.get(categoryId) ?? 0) + value);
    } else {
      outsideBudget += value;
    }
  });

  let total = outsideBudget;
  budgetedGroupOf.forEach((group, categoryId) => {
    const budget = budgetByCategoryId.get(categoryId) ?? 0;
    const actual = actualByCategoryId.get(categoryId) ?? 0;
    if (isIncomeGroup(group)) {
      total += actual > 0 ? actual : budget;
    } else if (budget === 0) {
      // Rien de prévu : l'opération compte telle quelle (un remboursement fait monter le restant).
      total += actual;
    } else {
      total -= Math.max(budget, -actual);
    }
  });

  return { amount: round(total), isPlannedOnly: transactions.length === 0 };
}
