import type { CoachStatus } from '../api/client.ts';

export function formatCoachInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatMaxGain(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'Unlimited';
  }
  return formatCoachInr(value);
}

export function formatPayoffPnl(value: number): {
  text: string;
  isPositive: boolean;
  isNegative: boolean;
} {
  const isPositive = value > 0;
  const isNegative = value < 0;
  const base = formatCoachInr(value);
  return {
    text: isPositive ? `+${base}` : base,
    isPositive,
    isNegative,
  };
}

export function validateBudgetInput(raw: string): string | null {
  const num = Number(raw);
  if (!raw.trim() || !Number.isFinite(num) || num <= 0) {
    return 'Enter a positive max-loss budget in INR.';
  }
  if (num > 10000000) {
    return 'Max-loss budget cannot exceed ₹1,00,00,000.';
  }
  return null;
}

export function mapCoachStatusView(
  status: CoachStatus,
): 'strategy' | 'neutral' | 'budget_too_low' | 'unavailable' {
  switch (status) {
    case 'OK':
      return 'strategy';
    case 'NEUTRAL_NO_TRADE':
      return 'neutral';
    case 'BUDGET_TOO_LOW':
      return 'budget_too_low';
    case 'CHAIN_UNAVAILABLE':
      return 'unavailable';
  }
}
