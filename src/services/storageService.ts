import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExpenseItem } from '../utils/smsParser';

const STORAGE_KEY = '@monthly_sms_expenses_v1';

export async function loadExpenses(): Promise<ExpenseItem[]> {
  const serializedExpenses = await AsyncStorage.getItem(STORAGE_KEY);
  if (serializedExpenses === null) {
    return [];
  }

  const expenses: unknown = JSON.parse(serializedExpenses);
  if (!Array.isArray(expenses)) {
    throw new Error('Saved expenses are not in the expected format.');
  }

  return expenses as ExpenseItem[];
}

export async function mergeExpenses(
  incomingExpenses: ExpenseItem[],
): Promise<ExpenseItem[]> {
  const existingExpenses = await loadExpenses();
  const expensesById = new Map(
    existingExpenses.map(expense => [expense.id, expense]),
  );

  incomingExpenses.forEach(expense => expensesById.set(expense.id, expense));

  const mergedExpenses = Array.from(expensesById.values()).sort(
    (first, second) => second.date - first.date,
  );
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergedExpenses));
  return mergedExpenses;
}

export async function deleteExpense(id: string): Promise<ExpenseItem[]> {
  const remainingExpenses = (await loadExpenses()).filter(
    expense => expense.id !== id,
  );
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remainingExpenses));
  return remainingExpenses;
}
