export interface SavingsGoalInputs {
  targetAmount: number;
  currentSaved: number;
  years: number;
  expectedReturn: number;
}

export interface DebtPayoffInputs {
  balance: number;
  minimumPayment: number;
  extraPayment: number;
  apr: number;
}

export function calculateFireTarget(annualSpending: number, withdrawalRate: number): number {
  return Math.max(0, Number(annualSpending) || 0) / Math.max(0.001, Number(withdrawalRate) || 0.04);
}

export function calculateMonthlyGoalContribution(inputs: SavingsGoalInputs): number {
  const target = Math.max(0, Number(inputs.targetAmount) || 0);
  const current = Math.max(0, Number(inputs.currentSaved) || 0);
  const years = Math.max(0.1, Number(inputs.years) || 0);
  const months = Math.max(1, Math.round(years * 12));
  const monthlyReturn = Math.max(-0.99, Number(inputs.expectedReturn) || 0) / 12;
  const futureCurrent = current * Math.pow(1 + monthlyReturn, months);
  const gap = Math.max(0, target - futureCurrent);
  if (gap <= 0) return 0;
  if (monthlyReturn === 0) return Math.round(gap / months);
  return Math.round((gap * monthlyReturn) / (Math.pow(1 + monthlyReturn, months) - 1));
}

export function calculateGoalProjectedValue(inputs: SavingsGoalInputs): number {
  const contribution = calculateMonthlyGoalContribution(inputs);
  const current = Math.max(0, Number(inputs.currentSaved) || 0);
  const months = Math.max(1, Math.round(Math.max(0.1, Number(inputs.years) || 0) * 12));
  const monthlyReturn = Math.max(-0.99, Number(inputs.expectedReturn) || 0) / 12;
  if (monthlyReturn === 0) return current + contribution * months;
  return current * Math.pow(1 + monthlyReturn, months)
    + contribution * ((Math.pow(1 + monthlyReturn, months) - 1) / monthlyReturn);
}

type DebtPayoff =
  | { kind: 'missing-balance' | 'invalid-apr' | 'invalid-payment' | 'interest-only' | 'beyond-limit' }
  | { kind: 'estimate'; months: number; monthlyPayment: number; interest: number };

export function calculateDebtPayoff({ balance, apr, minimumPayment, extraPayment }: DebtPayoffInputs): DebtPayoff {
  if (!Number.isFinite(balance) || balance <= 0) return { kind: 'missing-balance' };
  if (!Number.isFinite(apr) || apr < 0 || apr > 1) return { kind: 'invalid-apr' };
  const monthlyPayment = minimumPayment + extraPayment;
  if (!Number.isFinite(monthlyPayment) || minimumPayment < 0 || extraPayment < 0 || monthlyPayment <= 0) {
    return { kind: 'invalid-payment' };
  }

  const rate = apr / 12;
  if (monthlyPayment <= balance * rate) return { kind: 'interest-only' };

  let remaining = balance;
  let interest = 0;
  for (let months = 1; months <= 600; months++) {
    const charge = remaining * rate;
    interest += charge;
    remaining += charge - monthlyPayment;
    // Carry full precision for interest, but a balance that rounds to zero
    // cents must not add another month to the payoff date.
    if (Math.round(remaining * 100) <= 0) return { kind: 'estimate', months, monthlyPayment, interest };
  }
  return { kind: 'beyond-limit' };
}

/** Returns the displayed payoff month without JavaScript's month-end rollover. */
export function addCalendarMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}
