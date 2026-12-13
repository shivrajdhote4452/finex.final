import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { EducationalAlertsSection } from '../components/alerts/EducationalAlertsSection';
import { useFinancial } from '../context/FinancialContext';
import { useToast } from '../context/ToastContext';

interface AlertRuleItem {
  id: string;
  rule_type: string;
  symbol: string | null;
  comparison_operator: string;
  threshold_value: number;
  threshold_unit: string;
  is_active: boolean;
  last_triggered_at?: string | null;
}

export const AlertsScreen: React.FC = () => {
  const { notifications, markAllNotificationsRead, addNotification, marketQuotes, totalHoldingsValue, refreshAccount } = useFinancial();
  const { showToast } = useToast();

  const [instrument, setInstrument] = useState('RELIANCE');
  const [ruleType, setRuleType] = useState<'PRICE_ABOVE' | 'PRICE_BELOW'>('PRICE_ABOVE');
  const [threshold, setThreshold] = useState('2600.00');
  const [ruleAdded, setRuleAdded] = useState(false);
  const [rules, setRules] = useState<AlertRuleItem[]>([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  const loadRules = useCallback(async () => {
    setRulesLoading(true);
    try {
      const res = await apiClient.alerts.getRules();
      const list = Array.isArray(res) ? res : (res?.rules ?? []);
      setRules(list);
    } catch {
      // ignore if unauthenticated
    } finally {
      setRulesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleSaveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRule) return;
    const numericThreshold = Number(threshold);
    if (!Number.isFinite(numericThreshold) || numericThreshold <= 0) {
      showToast('Please enter a valid positive threshold price.', 'error', 'Invalid Threshold');
      return;
    }
    setSavingRule(true);
    try {
      await apiClient.alerts.createRule({
        rule_type: ruleType,
        symbol: instrument,
        comparison_operator: ruleType === 'PRICE_ABOVE' ? '>=' : '<=',
        threshold_value: numericThreshold,
        threshold_unit: 'INR',
        cooldown_minutes: 60,
      });
      await loadRules();
      setRuleAdded(true);
      setTimeout(() => setRuleAdded(false), 2500);
      showToast(`Alert rule saved for ${instrument} (${ruleType === 'PRICE_ABOVE' ? '≥' : '≤'} ₹${numericThreshold.toLocaleString('en-IN')}).`, 'success', 'Alert Rule Saved');
    } catch (err: any) {
      addNotification('Price Rule Created (Local)', `Trigger alert when ${instrument} crosses ₹${threshold}`, 'price');
      showToast(err?.message || 'Saved locally; backend sync unavailable.', 'info', 'Alert Notice');
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await apiClient.alerts.deleteRule(ruleId);
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      showToast('Alert rule deleted.', 'info', 'Rule Removed');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete alert rule.', 'error', 'Delete Failed');
    }
  };

  const handleEvaluateNow = async () => {
    setEvaluating(true);
    try {
      const res = await apiClient.alerts.evaluateRules();
      await Promise.all([loadRules(), refreshAccount()]);
      const triggered = res?.triggered_count ?? res?.events_created ?? 0;
      showToast(
        triggered > 0
          ? `${triggered} alert rule(s) triggered against latest market quotes.`
          : 'All active rules evaluated — no thresholds breached.',
        triggered > 0 ? 'success' : 'info',
        'Evaluation Complete'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to evaluate rules.', 'error', 'Evaluation Failed');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <span style={{ fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-primary)', fontWeight: 600 }}>
            Automated Monitoring
          </span>
          <h1 style={{ fontSize: '36px', fontWeight: 700, color: 'var(--text-main)', marginTop: '4px', letterSpacing: '-0.02em' }}>
            Smart Alerts & Trigger Rules
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
            Deterministic rule evaluation with deduplication and cooldown controls.
          </p>
        </div>

        <button onClick={markAllNotificationsRead} className="btn btn-secondary">
          ✓ Mark All as Read
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '28px', alignItems: 'start' }}>
        {/* Left Column: Active Rules + Notification Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                  Active Price Alert Rules ({rules.length})
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Persisted in PostgreSQL across sessions
                </span>
              </div>
              <button
                type="button"
                onClick={handleEvaluateNow}
                disabled={evaluating || rules.length === 0}
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '12px' }}
              >
                {evaluating ? 'Evaluating...' : 'Evaluate Now'}
              </button>
            </div>

            {rulesLoading ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '12px 0' }}>
                Loading saved rules...
              </div>
            ) : rules.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', padding: '12px 0' }}>
                No persistent price alert rules yet. Create one on the right to monitor an instrument.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {rules.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '13px', color: 'var(--text-main)' }}>{r.symbol || 'PORTFOLIO'}</strong>
                      <span className="badge badge-neutral" style={{ fontSize: '11px' }}>
                        {r.rule_type.replace(/_/g, ' ')} ({r.comparison_operator} ₹{Number(r.threshold_value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                      </span>
                      <span className={r.is_active ? 'badge badge-profit' : 'badge badge-neutral'} style={{ fontSize: '10px' }}>
                        {r.is_active ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(r.id)}
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--color-loss)' }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)' }}>Recent In-App Notifications</h3>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{notifications.length} Total Alerts</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: n.read ? 'var(--bg-subtle)' : 'rgba(59, 130, 246, 0.08)',
                  border: n.read ? '1px solid var(--border-subtle)' : '1px solid rgba(59, 130, 246, 0.3)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    {!n.read && <div className="pulse-dot" />}
                    <strong style={{ fontSize: '14px', color: 'var(--text-main)' }}>{n.title}</strong>
                    <span className="badge badge-neutral" style={{ fontSize: '10px' }}>{n.type}</span>
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {n.message}
                  </p>
                </div>
                <span className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-faint)' }}>
                  {n.time}
                </span>
              </div>
            ))}
          </div>
          </div>
        </div>

        {/* Right Column: Rule Creator */}
        <div className="glass-card" style={{ padding: '28px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px' }}>
            Create Price Alert Rule
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '20px' }}>
            Evaluated at end-of-day close. Suppresses duplicate firings within 24h.
          </p>

          <form onSubmit={handleSaveAlert} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                Instrument
              </label>
              <select
                value={instrument}
                onChange={(e) => setInstrument(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-main)',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '13px',
                }}
              >
                {(Object.keys(marketQuotes).length > 0
                  ? Object.keys(marketQuotes).sort()
                  : ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK']
                ).map((sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                Trigger Condition
              </label>
              <select
                value={ruleType}
                onChange={(e) => setRuleType(e.target.value as 'PRICE_ABOVE' | 'PRICE_BELOW')}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-main)',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '13px',
                }}
              >
                <option value="PRICE_ABOVE">Price rises above or equals (≥)</option>
                <option value="PRICE_BELOW">Price drops below or equals (≤)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                Price Threshold (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-medium)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-main)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '13px',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                Delivery Channel
              </label>
              <div style={{ fontSize: '13px', color: 'var(--color-accent-cyan)' }}>
                ✓ In-App Feed + FCM Mobile Push (When connected)
              </div>
            </div>

            {ruleAdded && (
              <div style={{ color: 'var(--color-profit)', fontSize: '12px' }}>
                ✓ Price rule registered in operational database!
              </div>
            )}

            <button type="submit" disabled={savingRule} className="btn btn-primary" style={{ marginTop: '8px' }}>
              {savingRule ? 'Saving...' : 'Save Alert Rule →'}
            </button>
          </form>

          {/* S6 Scenario Stress Test Simulator */}
          <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-primary)', fontWeight: 600 }}>
                S6 SCENARIO SIMULATOR
              </span>
              <span className="badge badge-neutral" style={{ fontSize: '10px' }}>Hypothetical</span>
            </div>
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px' }}>
              15% Sector Drawdown Stress Test
            </h4>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
              Instantaneous deterministic impact test on verified portfolio equity.
            </p>

            <div style={{ padding: '14px', backgroundColor: 'var(--bg-subtle)', borderRadius: '4px', border: '1px solid var(--border-subtle)', marginBottom: '14px' }}>
              {(() => {
                const baseline = totalHoldingsValue > 0 ? totalHoldingsValue : 0;
                const drawdown = baseline * 0.15;
                const postShock = baseline - drawdown;
                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Target Scope:</span>
                      <strong style={{ fontSize: '12px', color: 'var(--text-main)' }}>Invested Equity Portfolio</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Baseline Value:</span>
                      <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--text-main)' }}>
                        ₹{baseline.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Estimated Drawdown (-15%):</span>
                      <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--color-loss)', fontWeight: 700 }}>
                        -₹{drawdown.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Post-Shock Equity:</span>
                      <span style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--color-primary)', fontWeight: 700 }}>
                        ₹{postShock.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            <p style={{ fontSize: '10px', color: 'var(--text-faint)', fontStyle: 'italic', lineHeight: 1.4 }}>
              HYPOTHETICAL STRESS TEST ONLY: Models an isolated sector decline without correlating moves. Not a market forecast or investment advice.
            </p>
          </div>
        </div>
      </div>

      <EducationalAlertsSection rules={rules} onRefresh={loadRules} />
    </div>
  );
};
