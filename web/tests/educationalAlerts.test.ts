import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEducationalRulePayload, EDUCATIONAL_ALERT_RULES } from '../src/domain/educationalAlerts.ts';

describe('Educational Alerts Domain Helpers', () => {
  it('defines all three in-app only rule types', () => {
    assert.deepEqual(
      EDUCATIONAL_ALERT_RULES.map((r) => r.ruleType),
      ['RISK_MISMATCH', 'STALE_DATA', 'ORDER_EVENTS'],
    );
    for (const r of EDUCATIONAL_ALERT_RULES) {
      assert.ok(r.description.toLowerCase().includes('in-app only'));
    }
  });

  it('validates STALE_DATA minutes between 1 and 1440', () => {
    assert.equal(buildEducationalRulePayload('STALE_DATA', '0').payload, null);
    assert.equal(buildEducationalRulePayload('STALE_DATA', '1441').payload, null);
    const ok = buildEducationalRulePayload('STALE_DATA', '30');
    assert.equal(ok.error, null);
    assert.equal(ok.payload?.threshold_value, 30);
  });

  it('builds RISK_MISMATCH and ORDER_EVENTS payloads', () => {
    assert.equal(buildEducationalRulePayload('RISK_MISMATCH', '').payload?.rule_type, 'RISK_MISMATCH');
    assert.equal(buildEducationalRulePayload('ORDER_EVENTS', '').payload?.rule_type, 'ORDER_EVENTS');
  });
});
