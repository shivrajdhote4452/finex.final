export type EducationalRuleType = 'RISK_MISMATCH' | 'STALE_DATA' | 'ORDER_EVENTS';

export interface EducationalRuleMeta {
  ruleType: EducationalRuleType;
  label: string;
  description: string;
}

export const EDUCATIONAL_ALERT_RULES: ReadonlyArray<EducationalRuleMeta> = [
  {
    ruleType: 'RISK_MISMATCH',
    label: 'Risk-Profile Alignment Review',
    description: 'In-app only: notifies when your portfolio metrics exceed your saved risk-band thresholds.',
  },
  {
    ruleType: 'STALE_DATA',
    label: 'Stale / Unavailable Market Data',
    description: 'In-app only: notifies when any held symbol has stale, unavailable, or outdated quote data.',
  },
  {
    ruleType: 'ORDER_EVENTS',
    label: 'Paper Order Filled / Rejected',
    description: 'In-app only: creates one notification whenever a simulated paper order is filled or rejected.',
  },
];

export interface EducationalRulePayload {
  rule_type: EducationalRuleType;
  comparison_operator: '>=';
  threshold_value: number;
  threshold_unit: 'RATIO';
  cooldown_minutes: number;
}

export function buildEducationalRulePayload(
  ruleType: EducationalRuleType,
  staleMinutesInput: string,
): { payload: EducationalRulePayload | null; error: string | null } {
  if (ruleType === 'STALE_DATA') {
    const mins = Number(staleMinutesInput.trim());
    if (!Number.isInteger(mins) || mins < 1 || mins > 1440) {
      return { payload: null, error: 'Stale threshold must be a whole number between 1 and 1440 minutes.' };
    }
    return {
      payload: {
        rule_type: ruleType,
        comparison_operator: '>=',
        threshold_value: mins,
        threshold_unit: 'RATIO',
        cooldown_minutes: 60,
      },
      error: null,
    };
  }

  return {
    payload: {
      rule_type: ruleType,
      comparison_operator: '>=',
      threshold_value: 1,
      threshold_unit: 'RATIO',
      cooldown_minutes: 60,
    },
    error: null,
  };
}
