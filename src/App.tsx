import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  deleteExpense,
  loadExpenses,
  mergeExpenses,
} from './services/storageService';
import type {
  ExpenseCategory,
  ExpenseCurrency,
  ExpenseItem,
  RawSms,
} from './utils/smsParser';
import { parseSmsToExpense } from './utils/smsParser';

type SmsReaderBridge = {
  getInboxMessages: (minTimestamp: number) => Promise<RawSms[]>;
};

type ExpenseFilter = 'All' | ExpenseCategory;

const categories: ExpenseFilter[] = [
  'All',
  'ATM Withdrawal',
  'Mobile Recharge',
  'UPI / Transfer',
  'Bank / Card Debit',
];

const smsReader = NativeModules.SmsReaderModule as SmsReaderBridge;

function getCurrentMonthStart(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}

function formatCurrencyTotals(expenses: ExpenseItem[]): string {
  const totals = expenses.reduce<Record<ExpenseCurrency, number>>(
    (result, expense) => {
      result[expense.currency] += expense.amount;
      return result;
    },
    { INR: 0, USD: 0 },
  );

  const currencies: ExpenseCurrency[] = ['INR', 'USD'];
  const formattedTotals = currencies
    .filter(currency => totals[currency] > 0)
    .map(currency => {
      const symbol = currency === 'INR' ? '₹' : '$';
      return `${symbol}${totals[currency].toFixed(2)}`;
    });

  return formattedTotals.length > 0 ? formattedTotals.join(' · ') : '₹0.00';
}

function AppContent() {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<ExpenseFilter>('All');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    loadExpenses()
      .then(setExpenses)
      .catch(() => {
        Alert.alert('Storage error', 'Saved expenses could not be loaded.');
      })
      .finally(() => setIsLoading(false));
  }, []);

  const monthExpenses = useMemo(() => {
    const monthStart = getCurrentMonthStart();
    return expenses.filter(expense => expense.date >= monthStart);
  }, [expenses]);

  const filteredExpenses = useMemo(
    () =>
      selectedFilter === 'All'
        ? monthExpenses
        : monthExpenses.filter(expense => expense.category === selectedFilter),
    [monthExpenses, selectedFilter],
  );

  const syncSms = useCallback(async () => {
    if (Platform.OS !== 'android') {
      Alert.alert('Android only', 'SMS sync is available on Android devices.');
      return;
    }

    setIsSyncing(true);
    try {
      const permission = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        {
          title: 'Allow SMS access',
          message:
            'SmsExpenseTracker reads inbox messages to identify debits and show them as expenses on this device.',
          buttonPositive: 'Allow',
          buttonNegative: 'Not now',
        },
      );

      if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert(
          'Permission required',
          'Allow SMS access to sync expense messages.',
        );
        return;
      }

      if (!smsReader) {
        throw new Error('The native SMS reader is unavailable.');
      }

      const messages = await smsReader.getInboxMessages(getCurrentMonthStart());
      const parsedExpenses = messages.flatMap(message => {
        const expense = parseSmsToExpense(message);
        return expense ? [expense] : [];
      });

      setExpenses(await mergeExpenses(parsedExpenses));
    } catch (error) {
      Alert.alert(
        'SMS sync failed',
        error instanceof Error ? error.message : 'Could not sync SMS messages.',
      );
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const confirmDelete = useCallback((expense: ExpenseItem) => {
    Alert.alert(
      'Delete transaction?',
      'This removes the saved transaction from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteExpense(expense.id)
              .then(setExpenses)
              .catch(() => {
                Alert.alert(
                  'Delete failed',
                  'The transaction could not be deleted.',
                );
              });
          },
        },
      ],
    );
  }, []);

  const atmExpenses = monthExpenses.filter(
    expense => expense.category === 'ATM Withdrawal',
  );
  const rechargeExpenses = monthExpenses.filter(
    expense => expense.category === 'Mobile Recharge',
  );
  const transferExpenses = monthExpenses.filter(
    expense =>
      expense.category === 'UPI / Transfer' ||
      expense.category === 'Bank / Card Debit',
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.eyebrow}>MONTHLY OVERVIEW</Text>
        <Text style={styles.monthTitle}>
          {new Date().toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
          })}
        </Text>
        <Text style={styles.totalLabel}>Total Monthly Spend</Text>
        <Text style={styles.totalAmount}>
          {formatCurrencyTotals(monthExpenses)}
        </Text>
        <View style={styles.summaryRow}>
          <Summary
            amount={formatCurrencyTotals(atmExpenses)}
            label="ATM Cash"
          />
          <Summary
            amount={formatCurrencyTotals(rechargeExpenses)}
            label="Recharge"
          />
          <Summary
            amount={formatCurrencyTotals(transferExpenses)}
            label="UPI / Bank"
          />
        </View>
      </View>

      <View style={styles.listHeader}>
        <View>
          <Text style={styles.sectionTitle}>Transactions</Text>
          <Text style={styles.sectionSubtitle}>
            Long-press a transaction to delete it
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={isSyncing}
          onPress={syncSms}
          style={({ pressed }) => [
            styles.syncButton,
            pressed && styles.syncButtonPressed,
            isSyncing && styles.syncButtonDisabled,
          ]}
        >
          {isSyncing ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={styles.syncButtonText}>Sync SMS</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.filterContainer}>
        <FlatList
          data={categories}
          horizontal
          keyExtractor={item => item}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedFilter(item)}
              style={[
                styles.filterTab,
                selectedFilter === item && styles.filterTabSelected,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedFilter === item && styles.filterTextSelected,
                ]}
              >
                {item}
              </Text>
            </Pressable>
          )}
        />
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.teal} />
        </View>
      ) : (
        <FlatList
          contentContainerStyle={
            filteredExpenses.length === 0 ? styles.emptyList : styles.list
          }
          data={filteredExpenses}
          keyExtractor={item => item.id}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No transactions yet. Tap Sync SMS to scan this month&apos;s inbox.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onLongPress={() => confirmDelete(item)}
              style={styles.transactionCard}
            >
              <View style={styles.transactionCopy}>
                <Text numberOfLines={1} style={styles.transactionAddress}>
                  {item.address || 'Unknown sender'}
                </Text>
                <Text numberOfLines={2} style={styles.transactionBody}>
                  {item.body}
                </Text>
                <Text style={styles.transactionMeta}>
                  {item.category} ·{' '}
                  {new Date(item.date).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </Text>
              </View>
              <Text style={styles.transactionAmount}>
                {item.currency === 'INR' ? '₹' : '$'}
                {item.amount.toFixed(2)}
              </Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Summary({ amount, label }: { amount: string; label: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text numberOfLines={1} style={styles.summaryAmount}>
        {amount}
      </Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

const colors = {
  background: '#F3F5F8',
  border: '#E8ECF1',
  muted: '#788395',
  navy: '#15243A',
  teal: '#168A83',
  white: '#FFFFFF',
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    backgroundColor: colors.navy,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingBottom: 22,
    paddingHorizontal: 22,
    paddingTop: 16,
  },
  eyebrow: {
    color: '#A8B5C8',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  monthTitle: {
    color: colors.white,
    fontSize: 23,
    fontWeight: '700',
    marginTop: 5,
  },
  totalLabel: {
    color: '#A8B5C8',
    fontSize: 13,
    marginTop: 22,
  },
  totalAmount: {
    color: colors.white,
    fontSize: 34,
    fontWeight: '700',
    marginTop: 4,
  },
  summaryRow: {
    borderTopColor: '#34445A',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 15,
  },
  summaryItem: {
    flex: 1,
    paddingRight: 6,
  },
  summaryAmount: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  summaryLabel: {
    color: '#A8B5C8',
    fontSize: 11,
    marginTop: 5,
  },
  listHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  sectionTitle: {
    color: colors.navy,
    fontSize: 19,
    fontWeight: '700',
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 4,
  },
  syncButton: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 10,
    justifyContent: 'center',
    minHeight: 40,
    minWidth: 90,
    paddingHorizontal: 14,
  },
  syncButtonPressed: {
    opacity: 0.8,
  },
  syncButtonDisabled: {
    opacity: 0.65,
  },
  syncButtonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  filterContainer: {
    marginBottom: 12,
    marginTop: 16,
  },
  filterTab: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    marginLeft: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  filterTabSelected: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  filterText: {
    color: '#586578',
    fontSize: 12,
    fontWeight: '600',
  },
  filterTextSelected: {
    color: colors.white,
  },
  list: {
    paddingBottom: 18,
    paddingHorizontal: 16,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  centered: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  transactionCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.white,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    padding: 14,
  },
  transactionCopy: {
    flex: 1,
    paddingRight: 10,
  },
  transactionAddress: {
    color: colors.navy,
    fontSize: 14,
    fontWeight: '700',
  },
  transactionBody: {
    color: '#536174',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  transactionMeta: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 8,
  },
  transactionAmount: {
    color: '#A43D42',
    fontSize: 14,
    fontWeight: '700',
  },
});
