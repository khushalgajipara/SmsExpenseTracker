export type ExpenseCategory =
  | 'ATM Withdrawal'
  | 'Mobile Recharge'
  | 'UPI / Transfer'
  | 'Bank / Card Debit';

export type ExpenseCurrency = 'INR' | 'USD';

export type RawSms = {
  id: string;
  address: string;
  body: string;
  date: number;
};

export type ExpenseItem = {
  id: string;
  address: string;
  body: string;
  date: number;
  amount: number;
  currency: ExpenseCurrency;
  category: ExpenseCategory;
};

const ignoredKeywords = [
  'otp',
  'one time password',
  'credited',
  'received',
  'declined',
  'failed',
  'due',
  'offer',
  'win',
  'cashback',
];

const debitKeywords = [
  'debited',
  'withdrawn',
  'withdrawal',
  'spent',
  'paid',
  'sent',
  'deducted',
  'recharge',
  'purchase',
  'txn of',
];

const amountPattern =
  /(?:\b(?:rs\.?|inr|usd)\s*|₹\s*|\$\s*)([\d,]+(?:\.\d{1,2})?)/i;

export function parseSmsToExpense(sms: RawSms): ExpenseItem | null {
  const body = sms.body.toLowerCase();

  if (ignoredKeywords.some(keyword => body.includes(keyword))) {
    return null;
  }

  if (!debitKeywords.some(keyword => body.includes(keyword))) {
    return null;
  }

  const amountMatch = sms.body.match(amountPattern);
  if (!amountMatch) {
    return null;
  }

  const amount = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const currencyToken = amountMatch[0].trim().toLowerCase();
  const currency: ExpenseCurrency =
    currencyToken.startsWith('$') || currencyToken.startsWith('usd')
      ? 'USD'
      : 'INR';

  let category: ExpenseCategory;
  if (/\batm\b|withdrawn|withdrawal/i.test(body)) {
    category = 'ATM Withdrawal';
  } else if (/recharge|jio|airtel|vi\s|bsnl|prepaid|dth/i.test(body)) {
    category = 'Mobile Recharge';
  } else if (/\bupi\b|\bvpa\b|\bimps\b/i.test(body)) {
    category = 'UPI / Transfer';
  } else {
    category = 'Bank / Card Debit';
  }

  return {
    id: sms.id,
    address: sms.address,
    body: sms.body,
    date: sms.date,
    amount,
    currency,
    category,
  };
}
