import { parseSmsToExpense } from './smsParser';

describe('parseSmsToExpense', () => {
  const sms = {
    id: '1',
    address: 'BANK',
    body: 'INR 1,250.50 has been debited from your account.',
    date: 1_700_000_000_000,
  };

  it('parses a debit, amount, and category', () => {
    expect(parseSmsToExpense(sms)).toMatchObject({
      amount: 1250.5,
      category: 'Bank / Card Debit',
      currency: 'INR',
    });
  });

  it('ignores credit and promotional messages', () => {
    expect(
      parseSmsToExpense({
        ...sms,
        body: 'INR 500 credited to your account. Get cashback now.',
      }),
    ).toBeNull();
  });

  it('requires both a debit keyword and a supported amount', () => {
    expect(
      parseSmsToExpense({ ...sms, body: 'Your balance is INR 500.' }),
    ).toBeNull();
    expect(
      parseSmsToExpense({ ...sms, body: 'You spent money at a store.' }),
    ).toBeNull();
  });

  it('recognizes USD and ATM withdrawals', () => {
    expect(
      parseSmsToExpense({
        ...sms,
        body: 'USD 45.25 withdrawn at ATM',
      }),
    ).toMatchObject({
      amount: 45.25,
      category: 'ATM Withdrawal',
      currency: 'USD',
    });
  });
});
