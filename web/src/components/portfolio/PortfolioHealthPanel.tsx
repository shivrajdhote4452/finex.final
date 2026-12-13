import React, { useCallback, useEffect, useState } from 'react';
import { apiClient, PortfolioIntelligenceReport } from '../../api/client';
import { buildPortfolioHealthViewModel } from '../../domain/portfolioHealth';
import { CardSkeleton } from '../common/Skeleton';

interface PortfolioHealthPanelProps {
  onNavigateToOnboarding?: () => void;
}

export const PortfolioHealthPanel: React.FC<PortfolioHealthPanelProps> = ({ onNavigateToOnboarding }) => {
  const [report, setReport] = useState<PortfolioIntelligenceReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.portfolioIntelligence.getReport();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portfolio health report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  if (loading) {
    return (
      <section aria-label="Portfolio Health loading" style={{ marginTop: '24px' }}>
        <CardSkeleton />
      </section>
    );
  }

  if (error || !report) {
    return (
      <section
        aria-label="Portfolio Health error"
        className="card"
        style={{ padding: '20px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
              Portfolio Health
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--color-loss)' }}>
              {error || 'Portfolio health data is currently unavailable.'}
            </p>
          </div>
          <button type="button" onClick={() => void loadHealth()} className="btn btn-secondary">
            Retry
          </button>
        </div>
      </section>
    );
  }

  const vm = buildPortfolioHealthViewModel(report);

  return (
    <section
      aria-label="Portfolio Health"
      className="card"
      style={{ padding: '24px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-main)' }}>
            Portfolio Health
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
            Generated: {vm.generatedAtIst}
          </p>
        </div>
        <span
          role="status"
          aria-label={`Portfolio data status: ${vm.status}`}
          style={{
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 600,
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-main)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {vm.status}
        </span>
      </div>

      {vm.status === 'EMPTY' && (
        <div
          style={{
            padding: '16px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
            marginBottom: '16px',
          }}
        >
          <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
            No active positions yet.
          </p>
          <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Available virtual cash: <strong>{vm.cashText}</strong>. Concentration, sector exposure, and diversification metrics will appear once you hold positions.
          </p>
        </div>
      )}

      {vm.status === 'PARTIAL_UNAVAILABLE' && (
        <div
          style={{
            padding: '16px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--color-loss)',
            marginBottom: '16px',
          }}
        >
          <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>
            Partial market data — dependent totals are Unavailable.
          </p>
          <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            Unpriced symbols: <strong>{vm.unpricedSymbols.join(', ')}</strong>. Real cash balance ({vm.cashText}) is preserved; equity and portfolio totals are not valued at zero.
          </p>
        </div>
      )}

      {/* Cash vs Invested Allocation Bar */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>
            Cash: {vm.cashText} ({vm.cashWeightText})
          </span>
          <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>
            Invested Equity: {vm.equityText} ({vm.equityWeightText})
          </span>
        </div>
        <div
          role="img"
          aria-label={`Allocation bar: Cash ${vm.cashWeightText}, Invested Equity ${vm.equityWeightText}`}
          style={{
            display: 'flex',
            height: '10px',
            borderRadius: '999px',
            overflow: 'hidden',
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {vm.cashWeightPct !== null && vm.equityWeightPct !== null && (
            <>
              <div style={{ width: `${Math.max(0, Math.min(100, vm.cashWeightPct))}%`, backgroundColor: 'var(--color-primary)' }} />
              <div style={{ width: `${Math.max(0, Math.min(100, vm.equityWeightPct))}%`, backgroundColor: 'var(--color-profit)' }} />
            </>
          )}
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
          Total Portfolio Value: <strong>{vm.totalText}</strong>
        </p>
      </div>

      {/* Key Metrics Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '20px',
        }}
      >
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Active Positions</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
            {vm.activePositionsCount} ({vm.pricedPositionsCount} priced)
          </div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Top Holding</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.topHoldingText}</div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Top-3 Concentration</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.top3ConcentrationText}</div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Diversification Score</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.diversificationScoreText}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Measures spread across holdings and cash; diversification does not remove market risk.
          </div>
        </div>
      </div>

      {/* Risk Alignment */}
      <div
        style={{
          padding: '14px',
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'var(--bg-subtle)',
          border: '1px solid var(--border-subtle)',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '14px', color: 'var(--text-main)' }}>
            Risk-Profile Alignment {vm.riskBand ? `(${vm.riskBand})` : ''}
          </strong>
          <span
            aria-label={`Risk alignment status: ${vm.riskAlignmentStatus}`}
            style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}
          >
            {vm.riskAlignmentStatus}
          </span>
        </div>
        {vm.riskAlignmentStatus === 'NO_ASSESSMENT' && (
          <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
            No saved risk band found. Complete onboarding risk profiling to see educational alignment checks.
            {onNavigateToOnboarding && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={onNavigateToOnboarding}
                  style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                >
                  Complete risk profile
                </button>
              </>
            )}
          </p>
        )}
        {vm.riskReasons.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '13px', color: 'var(--text-muted)' }}>
            {vm.riskReasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Sector Exposure Table */}
      {(vm.sectorExposures.length > 0 || vm.showUnclassifiedSectorRow) && (
        <div style={{ marginBottom: '20px', overflowX: 'auto' }}>
          <h4 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
            Sector Exposure
          </h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px 6px' }}>Sector</th>
                <th style={{ padding: '8px 6px' }}>Market Value</th>
                <th style={{ padding: '8px 6px' }}>Weight</th>
                <th style={{ padding: '8px 6px' }}>Securities</th>
              </tr>
            </thead>
            <tbody>
              {vm.sectorExposures.map((sec) => (
                <tr key={sec.sector} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{sec.sector}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>₹{sec.market_value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{sec.weight_pct.toFixed(1)}%</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>{sec.securities_count}</td>
                </tr>
              ))}
              {vm.showUnclassifiedSectorRow && (
                <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>
                    Unclassified holdings — sector weight not shown ({vm.unclassifiedSymbols.join(', ')})
                  </td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>Unavailable</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>Unavailable</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>{vm.unclassifiedSymbols.length}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Per-Symbol Quote Trust Labels */}
      {vm.quoteRows.length > 0 && (
        <div style={{ marginBottom: '16px', overflowX: 'auto' }}>
          <h4 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
            Quote Provenance & Trust Labels
          </h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px 6px' }}>Symbol</th>
                <th style={{ padding: '8px 6px' }}>Trust Label</th>
                <th style={{ padding: '8px 6px' }}>Source</th>
                <th style={{ padding: '8px 6px' }}>Observed At (IST)</th>
              </tr>
            </thead>
            <tbody>
              {vm.quoteRows.map((row) => (
                <tr key={row.symbol} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px 6px', fontWeight: 600, color: 'var(--text-main)' }}>{row.symbol}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{row.trustLabelText}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>{row.source}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-muted)' }}>{row.observedAtIst}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
        Educational indicators for learning only, not investment advice. {report.statutory_disclaimer}
      </p>
    </section>
  );
};
