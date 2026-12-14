import React, { useCallback, useEffect, useState } from 'react';
import { apiClient, TradingAnalyticsReport } from '../../api/client';
import { buildTradingAnalyticsViewModel, formatAllocationHistoryRows, formatAnalyticsCurrency } from '../../domain/tradingAnalytics';
import { CardSkeleton } from '../common/Skeleton';

export const TradingAnalyticsPanel: React.FC = () => {
  const [report, setReport] = useState<TradingAnalyticsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.paperTradingAnalytics.getReport();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trading analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <section aria-label="Trading Analytics loading" style={{ marginTop: '24px' }}>
        <CardSkeleton />
      </section>
    );
  }

  if (error || !report) {
    return (
      <section
        aria-label="Trading Analytics error"
        className="card"
        style={{ padding: '20px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>
              Educational Trading Analytics
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--color-loss)' }}>
              {error || 'Trading analytics are currently unavailable.'}
            </p>
          </div>
          <button type="button" onClick={() => void loadAnalytics()} className="btn btn-secondary">
            Retry
          </button>
        </div>
      </section>
    );
  }

  const vm = buildTradingAnalyticsViewModel(report);

  return (
    <section
      aria-label="Educational Trading Analytics"
      className="card"
      style={{ padding: '24px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-main)' }}>
          Educational Trading Analytics
        </h3>
        <span
          role="status"
          aria-label={`Trading analytics status: ${vm.status}`}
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

      {vm.status === 'NO_TRADES' && (
        <div style={{ padding: '14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', marginBottom: '16px', fontSize: '13px', color: 'var(--text-muted)' }}>
          No filled equity orders yet. Place simulated equity trades to see FIFO realised P&amp;L, win rate, and holding duration.
        </div>
      )}

      {vm.status === 'NO_CLOSED_POSITIONS' && (
        <div style={{ padding: '14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', marginBottom: '16px', fontSize: '13px', color: 'var(--text-muted)' }}>
          You have {vm.filledOrdersCount} filled equity order(s) but no closed sell lots yet. Realised P&amp;L, win rate, and holding duration remain Unavailable until a position is closed.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Realised P&amp;L (FIFO)</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.realisedPnlText}</div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Unrealised P&amp;L</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.unrealisedPnlText}</div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Win Rate</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.winRateText}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            W: {vm.winCount} • L: {vm.lossCount} • BE: {vm.breakevenCount}
          </div>
        </div>
        <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Avg Holding Duration</div>
          <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{vm.avgHoldingDaysText}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Qty-weighted: {vm.weightedHoldingDaysText}
          </div>
        </div>
      </div>

      {vm.mostTraded.length > 0 && (
        <div style={{ marginBottom: '16px', overflowX: 'auto' }}>
          <h4 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
            Most-Traded Instruments
          </h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px 6px' }}>Symbol</th>
                <th style={{ padding: '8px 6px' }}>Orders</th>
                <th style={{ padding: '8px 6px' }}>Total Qty</th>
                <th style={{ padding: '8px 6px' }}>Total Value</th>
              </tr>
            </thead>
            <tbody>
              {vm.mostTraded.map((item) => (
                <tr key={item.symbol} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px 6px', fontWeight: 600, color: 'var(--text-main)' }}>{item.symbol}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{item.order_count}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{item.total_quantity}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--text-main)' }}>{formatAnalyticsCurrency(item.total_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(() => {
        const historyRows = formatAllocationHistoryRows(report.allocation_history);
        if (historyRows.length < 2) {
          return (
            <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', marginBottom: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <strong>Allocation History:</strong> {vm.allocationHistoryNote} Daily snapshots build up automatically as you view your portfolio.
            </div>
          );
        }
        return (
          <div style={{ padding: '12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', marginBottom: '12px', overflowX: 'auto' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Allocation Over Time ({historyRows.length} days)
            </div>
            <table aria-label="Allocation history over time" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '4px 6px' }}>Date</th>
                  <th style={{ padding: '4px 6px' }}>Equity / Cash</th>
                  <th style={{ padding: '4px 6px' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row) => (
                  <tr key={row.date} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '6px' }}>{row.date}</td>
                    <td style={{ padding: '6px', minWidth: '140px' }}>
                      <div
                        role="img"
                        aria-label={`${row.date}: Equity ${row.equityLabel}, Cash ${row.cashLabel}`}
                        style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden', backgroundColor: 'var(--bg-surface)', marginBottom: '4px' }}
                      >
                        <div style={{ width: `${row.equityPct}%`, backgroundColor: 'var(--accent-primary)' }} />
                        <div style={{ width: `${row.cashPct}%`, backgroundColor: 'var(--text-muted)' }} />
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Equity {row.equityLabel} · Cash {row.cashLabel}
                      </span>
                    </td>
                    <td style={{ padding: '6px', fontWeight: 600 }}>{row.totalValueText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })()}

      <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
        {report.disclaimer}
      </p>
    </section>
  );
};
