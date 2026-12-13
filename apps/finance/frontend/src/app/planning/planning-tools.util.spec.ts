import {
  calculateDebtPayoff,
  calculateGoalProjectedValue,
  calculateMonthlyGoalContribution,
} from './planning-tools.util';

describe('planning calculator math', () => {

  it('handles a zero-return savings goal and does not request more when already funded', () => {
    expect(calculateMonthlyGoalContribution({
      targetAmount: 12_000, currentSaved: 0, years: 1, expectedReturn: 0,
    })).toBe(1_000);
    expect(calculateMonthlyGoalContribution({
      targetAmount: 10_000, currentSaved: 10_000, years: 1, expectedReturn: 0,
    })).toBe(0);
    expect(calculateGoalProjectedValue({
      targetAmount: 12_000, currentSaved: 0, years: 1, expectedReturn: 0,
    })).toBe(12_000);
  });

  it('distinguishes an invalid payment, interest that consumes the payment, and the 50-year limit', () => {
    const debt = { balance: 10_000, minimumPayment: 100, extraPayment: 0, apr: 0.12 };
    expect(calculateDebtPayoff({ ...debt, balance: 0 }).kind).toBe('missing-balance');
    expect(calculateDebtPayoff({ ...debt, apr: -0.1 }).kind).toBe('invalid-apr');
    expect(calculateDebtPayoff({ ...debt, extraPayment: -1 }).kind).toBe('invalid-payment');
    expect(calculateDebtPayoff({ ...debt, minimumPayment: 0 }).kind).toBe('invalid-payment');
    expect(calculateDebtPayoff(debt).kind).toBe('interest-only');
    expect(calculateDebtPayoff({ ...debt, minimumPayment: 50 }).kind).toBe('interest-only');
    expect(calculateDebtPayoff({ ...debt, apr: 0, balance: 60_001 }).kind).toBe('beyond-limit');
    expect(calculateDebtPayoff({ ...debt, apr: 0, balance: 60_000 })).toEqual({
      kind: 'estimate', months: 600, monthlyPayment: 100, interest: 0,
    });
  });

  it('ignores fractional-cent residue but counts a real cent left to pay', () => {
    const inputs = { balance: 400.80, apr: 0, minimumPayment: 100.20, extraPayment: 0 };
    expect(calculateDebtPayoff(inputs)).toEqual(jasmine.objectContaining({ kind: 'estimate', months: 4 }));
    expect(calculateDebtPayoff({ ...inputs, balance: 400.81 })).toEqual(
      jasmine.objectContaining({ kind: 'estimate', months: 5 }),
    );
  });

  it('includes interest on the final partial payment and counts the extra payment once', () => {
    expect(calculateDebtPayoff({ balance: 1_000, apr: 0.12, minimumPayment: 500, extraPayment: 10 })).toEqual({
      kind: 'estimate', months: 2, monthlyPayment: 510, interest: 15,
    });
  });
});
