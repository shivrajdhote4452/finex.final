import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCoachInr,
  formatMaxGain,
  formatPayoffPnl,
  mapCoachStatusView,
  validateBudgetInput,
} from '../src/domain/optionsCoach.ts';

describe('Options Coach Domain Helpers', () => {
  it('formats INR amounts and unlimited max gain', () => {
    assert.equal(formatCoachInr(null), 'Unavailable');
    assert.equal(formatCoachInr(1250.5), '₹1,250.50');
    assert.equal(formatCoachInr(-500), '-₹500.00');
    assert.equal(formatMaxGain(null), 'Unlimited');
    assert.equal(formatMaxGain(15000), '₹15,000.00');
  });

  it('formats payoff P&L signs', () => {
    const pos = formatPayoffPnl(2500);
    assert.equal(pos.text, '+₹2,500.00');
    assert.equal(pos.isPositive, true);
    assert.equal(pos.isNegative, false);

    const neg = formatPayoffPnl(-1200);
    assert.equal(neg.text, '-₹1,200.00');
    assert.equal(neg.isPositive, false);
    assert.equal(neg.isNegative, true);
  });

  it('validates budget bounds and maps all 4 statuses', () => {
    assert.ok(validateBudgetInput('0') !== null);
    assert.ok(validateBudgetInput('-10') !== null);
    assert.ok(validateBudgetInput('10000001') !== null);
    assert.equal(validateBudgetInput('50000'), null);

    assert.equal(mapCoachStatusView('OK'), 'strategy');
    assert.equal(mapCoachStatusView('NEUTRAL_NO_TRADE'), 'neutral');
    assert.equal(mapCoachStatusView('BUDGET_TOO_LOW'), 'budget_too_low');
    assert.equal(mapCoachStatusView('CHAIN_UNAVAILABLE'), 'unavailable');
  });
});
