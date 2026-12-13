import React, { useState } from 'react';
import { apiClient } from '../../api/client';
import { buildEducationalRulePayload, EDUCATIONAL_ALERT_RULES, EducationalRuleType } from '../../domain/educationalAlerts';

interface AlertRuleItem {
  id: string;
  rule_type: string;
  threshold_value: number;
  is_active: boolean;
}

interface EducationalAlertsSectionProps {
  rules: AlertRuleItem[];
  onRefresh: () => Promise<void>;
}

export const EducationalAlertsSection: React.FC<EducationalAlertsSectionProps> = ({ rules, onRefresh }) => {
  const [staleMinutes, setStaleMinutes] = useState<string>('30');
  const [busyType, setBusyType] = useState<EducationalRuleType | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleEnable = async (ruleType: EducationalRuleType) => {
    const { payload, error: valErr } = buildEducationalRulePayload(ruleType, staleMinutes);
    if (!payload || valErr) {
      setError(valErr || 'Invalid rule configuration.');
      return;
    }
    setBusyType(ruleType);
    setError(null);
    try {
      await apiClient.alerts.createRule(payload);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enable alert rule.');
    } finally {
      setBusyType(null);
    }
  };

  const handleDelete = async (ruleId: string, ruleType: EducationalRuleType) => {
    setBusyType(ruleType);
    setError(null);
    try {
      await apiClient.alerts.deleteRule(ruleId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove alert rule.');
    } finally {
      setBusyType(null);
    }
  };

  return (
    <section
      aria-label="Educational & Safety Alerts"
      className="card"
      style={{ padding: '24px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
    >
      <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
        Educational &amp; Safety Alerts (In-App Only)
      </h3>
      <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
        Opt-in in-app notifications for learning and data freshness. No email, SMS, or push notifications are sent.
      </p>

      {error && (
        <div role="alert" style={{ marginBottom: '12px', fontSize: '12px', color: 'var(--color-loss)' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {EDUCATIONAL_ALERT_RULES.map((meta) => {
          const existing = rules.find((r) => r.rule_type === meta.ruleType);
          const isBusy = busyType === meta.ruleType;

          return (
            <div
              key={meta.ruleType}
              style={{
                padding: '14px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: 1, minWidth: '220px' }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>{meta.label}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{meta.description}</div>
                {meta.ruleType === 'STALE_DATA' && !existing && (
                  <label style={{ display: 'inline-block', marginTop: '8px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    Stale threshold (minutes, 1–1440):{' '}
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={staleMinutes}
                      onChange={(e) => setStaleMinutes(e.target.value)}
                      style={{ width: '80px', padding: '4px 6px', marginLeft: '6px' }}
                    />
                  </label>
                )}
                {existing && meta.ruleType === 'STALE_DATA' && (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Threshold: {existing.threshold_value} min
                  </div>
                )}
              </div>

              <div>
                {existing ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(existing.id, meta.ruleType)}
                    className="btn btn-secondary"
                  >
                    {isBusy ? 'Removing...' : 'Disable'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleEnable(meta.ruleType)}
                    className="btn-emerald"
                    style={{ padding: '8px 14px', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
                  >
                    {isBusy ? 'Enabling...' : 'Enable'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
