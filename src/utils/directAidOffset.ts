/**
 * Aides versées directement à un tiers : l'APL part chez le propriétaire sans passer par le compte.
 * Le relevé montre alors un loyer plus petit que prévu et une APL jamais reçue : deux écarts qui
 * s'annulent. On compte l'APL comme reçue et payée au loyer, pour que ni l'une ni l'autre ne paraisse en écart.
 */

export interface OffsetRow {
  categoryId: string;
  label: string;
  budget: number;
  /** Réel signé : positif pour un revenu reçu, négatif pour une dépense. */
  actual: number;
  note?: string;
}

interface DirectAid {
  /** Catégorie de revenu de l'aide (libellé sans ponctuation ni casse). */
  aid: string;
  /** Catégorie de dépense qu'elle paie directement. */
  expense: string;
  describe: (amount: string) => { aid: string; expense: string };
}

const DIRECT_AIDS: DirectAid[] = [
  {
    aid: 'apl',
    expense: 'loyer',
    describe: (amount) => ({
      aid: `${amount} versés directement à ton propriétaire : ils sont comptés comme reçus.`,
      expense: `${amount} d’APL payés directement par la CAF : ils sont comptés dans ton loyer.`,
    }),
  },
];

const normalize = (label: string) =>
  label
    .normalize('NFD')
    .replace(/[^a-zA-Z]/g, '')
    .toLowerCase();

/**
 * Reporte la part d'aide non reçue sur la dépense qu'elle a payée, dans la limite de ce que la dépense
 * a coûté en moins que prévu. Ne touche à rien d'autre ; les totaux du mois restent les mêmes.
 */
export function applyDirectAidOffsets(
  incomeRows: OffsetRow[],
  expenseRows: OffsetRow[],
  formatAmount: (amount: number) => string,
): { incomeRows: OffsetRow[]; expenseRows: OffsetRow[] } {
  let incomes = incomeRows;
  let expenses = expenseRows;

  DIRECT_AIDS.forEach(({ aid, expense, describe }) => {
    const aidRow = incomes.find((row) => normalize(row.label) === aid);
    const expenseRow = expenses.find((row) => normalize(row.label) === expense);
    if (!aidRow || !expenseRow) return;

    const notReceived = aidRow.budget - aidRow.actual;
    const paidLess = expenseRow.budget - Math.abs(expenseRow.actual);
    const offset = Math.round(Math.min(notReceived, paidLess) * 100) / 100;
    if (offset <= 0) return;

    const notes = describe(formatAmount(offset));
    incomes = incomes.map((row) =>
      row === aidRow ? { ...row, actual: row.actual + offset, note: notes.aid } : row,
    );
    expenses = expenses.map((row) =>
      row === expenseRow ? { ...row, actual: row.actual - offset, note: notes.expense } : row,
    );
  });

  return { incomeRows: incomes, expenseRows: expenses };
}
