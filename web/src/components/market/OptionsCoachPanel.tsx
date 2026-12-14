import React, { useState } from 'react';
import {
  apiClient,
  CoachExpiryPreference,
  CoachRiskAppetite,
  CoachUnderlying,
  CoachView,
  OptionsCoachResponse,
} from '../../api/client';
import {
  formatCoachInr,
  formatMaxGain,
  formatPayoffPnl,
  mapCoachStatusView,
  validateBudgetInput,
} from '../../domain/optionsCoach';

const UNDERLYINGS: CoachUnderlying[] = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'];
const VIEWS: Array<{ value: CoachView; label: string; help: string }> = [
  { value: 'BULLISH', label: 'Bullish', help: 'Expecting price to rise' },
  { value: 'BEARISH', label: 'Bearish', help: 'Expecting price to fall' },
  { value: 'NEUTRAL', label: 'Neutral', help: 'Range-bound / no directional view' },
];
const RISKS: Array<{ value: CoachRiskAppetite; label: string; help: string }> = [
  { value: 'CONSERVATIVE', label: 'Conservative', help: 'Defined-risk spread' },
  { value: 'MODERATE', label: 'Moderate', help: 'Defined-risk spread' },
  { value: 'AGGRESSIVE', label: 'Aggressive', help: 'Long option' },
];

export const OptionsCoachPanel: React.FC = () => {
  const [underlying, setUnderlying] = useState<CoachUnderlying>('NIFTY');
  const [view, setView] = useState<CoachView>('BULLISH');
  const [risk, setRisk] = useState<CoachRiskAppetite>('MODERATE');
  const [budgetRaw, setBudgetRaw] = useState<string>('50000');
  const [expiryPref, setExpiryPref] = useState<CoachExpiryPreference>('NEAREST');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OptionsCoachResponse | null>(null);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const validationErr = validateBudgetInput(budgetRaw);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.optionsCoach.getPlan({
        underlying,
        view,
        risk_appetite: risk,
        max_loss_budget_inr: Number(budgetRaw),
        expiry_preference: expiryPref,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load options coach plan.');
    } finally {
      setLoading(false);
    }
  };

  const viewKind = result ? mapCoachStatusView(result.status) : null;

  return (
    <section
      aria-label="Options Coach"
      style={{
        marginTop: '20px',
        padding: '16px',
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Options Coach (Educational)
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
            Deterministic defined-risk strategy explorer. Never places or proposes orders.
          </p>
        </div>
        {result && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '4px 8px',
              borderRadius: '4px',
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {result.data_label}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <div>
            <label htmlFor="coach-underlying" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: 'var(--text-secondary)' }}>
              Underlying
            </label>
            <select
              id="coach-underlying"
              value={underlying}
              onChange={(e) => setUnderlying(e.target.value as CoachUnderlying)}
              style={{ width: '100%', padding: '8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              {UNDERLYINGS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="coach-budget" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: 'var(--text-secondary)' }}>
              Max-Loss Budget (INR)
            </label>
            <input
              id="coach-budget"
              type="number"
              min="1"
              max="10000000"
              step="any"
              value={budgetRaw}
              onChange={(e) => setBudgetRaw(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          <div>
            <label htmlFor="coach-expiry" style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px', color: 'var(--text-secondary)' }}>
              Expiry Preference
            </label>
            <select
              id="coach-expiry"
              value={expiryPref}
              onChange={(e) => setExpiryPref(e.target.value as CoachExpiryPreference)}
              style={{ width: '100%', padding: '8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="NEAREST">Nearest Expiry</option>
              <option value="NEXT">Next Expiry</option>
            </select>
          </div>
        </div>

        <div>
          <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px', color: 'var(--text-secondary)' }}>
            Market View
          </span>
          <div role="group" aria-label="Market View" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {VIEWS.map((v) => {
              const active = view === v.value;
              return (
                <button
                  key={v.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setView(v.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-subtle)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 700 }}>{v.label}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{v.help}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px', color: 'var(--text-secondary)' }}>
            Risk Appetite
          </span>
          <div role="group" aria-label="Risk Appetite" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {RISKS.map((r) => {
              const active = risk === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRisk(r.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-subtle)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 700 }}>{r.label}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{r.help}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={loading}
            style={{
              padding: '10px 16px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              backgroundColor: 'var(--accent-primary)',
              color: '#fff',
              fontWeight: 700,
              fontSize: '13px',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Analyzing...' : 'Explore Educational Strategy'}
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" style={{ marginTop: '12px', padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--negative)', color: 'var(--text-primary)', fontSize: '12px' }}>
          <div>{error}</div>
          <button type="button" onClick={() => handleSubmit()} style={{ marginTop: '8px', padding: '4px 10px', fontSize: '12px', cursor: 'pointer' }}>
            Retry
          </button>
        </div>
      )}

      {result && viewKind === 'neutral' && (
        <div style={{ marginTop: '14px', padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', fontSize: '13px', color: 'var(--text-primary)' }}>
          <p style={{ margin: '0 0 6px' }}>{result.explanation}</p>
          {result.learning_suggestion && (
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>{result.learning_suggestion}</p>
          )}
        </div>
      )}

      {result && viewKind === 'budget_too_low' && (
        <div style={{ marginTop: '14px', padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', fontSize: '13px', color: 'var(--text-primary)' }}>
          <strong>Budget Too Low</strong>
          <p style={{ margin: '6px 0' }}>{result.explanation}</p>
          {result.minimum_required_inr !== null && (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Minimum required for 1 lot: <strong>{formatCoachInr(result.minimum_required_inr)}</strong>
            </div>
          )}
        </div>
      )}

      {result && viewKind === 'unavailable' && (
        <div style={{ marginTop: '14px', padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', fontSize: '13px', color: 'var(--text-primary)' }}>
          <p style={{ margin: '0 0 8px' }}>{result.explanation}</p>
          <button type="button" onClick={() => handleSubmit()} style={{ padding: '4px 10px', fontSize: '12px', cursor: 'pointer' }}>
            Retry
          </button>
        </div>
      )}

      {result && viewKind === 'strategy' && (
        <div style={{ marginTop: '16px', display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <strong style={{ fontSize: '15px', color: 'var(--text-primary)' }}>
              {result.strategy_name} ({result.lots} {result.lots === 1 ? 'lot' : 'lots'})
            </strong>
            {result.spot_price !== null && (
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Spot: {formatCoachInr(result.spot_price)}
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
            <div style={{ padding: '8px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Net Premium / Lot</div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>{formatCoachInr(result.net_premium_per_lot_inr)}</div>
            </div>
            <div style={{ padding: '8px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Max Loss</div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>{formatCoachInr(result.max_loss_inr)}</div>
            </div>
            <div style={{ padding: '8px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Max Gain</div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>{formatMaxGain(result.max_gain_inr)}</div>
            </div>
            <div style={{ padding: '8px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Breakeven</div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>
                {result.breakevens.length > 0 ? result.breakevens.map((b) => formatCoachInr(b)).join(', ') : 'Unavailable'}
              </div>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table aria-label="Strategy legs" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '6px' }}>Action</th>
                  <th style={{ padding: '6px' }}>Type</th>
                  <th style={{ padding: '6px' }}>Strike</th>
                  <th style={{ padding: '6px' }}>Expiry</th>
                  <th style={{ padding: '6px' }}>Premium</th>
                  <th style={{ padding: '6px' }}>Lot Size</th>
                </tr>
              </thead>
              <tbody>
                {result.legs.map((leg, idx) => (
                  <tr key={`${leg.action}-${leg.strike}-${idx}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '6px', fontWeight: 700 }}>{leg.action}</td>
                    <td style={{ padding: '6px' }}>{leg.option_type}</td>
                    <td style={{ padding: '6px' }}>{leg.strike}</td>
                    <td style={{ padding: '6px' }}>{leg.expiry}</td>
                    <td style={{ padding: '6px' }}>{formatCoachInr(leg.premium)}</td>
                    <td style={{ padding: '6px' }}>{leg.lot_size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.payoff_table.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table aria-label="Payoff at expiry" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '6px' }}>Move</th>
                    <th style={{ padding: '6px' }}>Underlying</th>
                    <th style={{ padding: '6px' }}>Estimated P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {result.payoff_table.map((pt) => {
                    const pnl = formatPayoffPnl(pt.pnl_inr);
                    return (
                      <tr key={pt.move_pct} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px' }}>{pt.move_pct > 0 ? `+${pt.move_pct}%` : `${pt.move_pct}%`}</td>
                        <td style={{ padding: '6px' }}>{formatCoachInr(pt.underlying_price)}</td>
                        <td style={{ padding: '6px', fontWeight: 600, color: pnl.isPositive ? 'var(--positive)' : pnl.isNegative ? 'var(--negative)' : 'var(--text-primary)' }}>
                          {pnl.text}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {result.explanation}
          </p>
        </div>
      )}

      {result && (
        <p style={{ margin: '12px 0 0', fontSize: '11px', color: 'var(--text-muted)' }}>
          {result.disclaimer}
        </p>
      )}
    </section>
  );
};
