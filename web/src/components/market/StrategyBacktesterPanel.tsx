import React, { useState } from 'react';
import { apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';

interface StrategyBacktesterPanelProps {
  defaultSymbol?: string;
  onClose?: () => void;
}

export const StrategyBacktesterPanel: React.FC<StrategyBacktesterPanelProps> = ({
  defaultSymbol = 'RELIANCE',
  onClose,
}) => {
  const { showToast } = useToast();
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [strategy, setStrategy] = useState<'EMA_CROSSOVER' | 'RSI_MEAN_REVERSION'>('EMA_CROSSOVER');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [fastPeriod, setFastPeriod] = useState(9);
  const [slowPeriod, setSlowPeriod] = useState(21);
  const [rsiPeriod, setRsiPeriod] = useState(14);
  const [oversold, setOversold] = useState(30);
  const [overbought, setOverbought] = useState(70);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof apiClient.backtester.run>> | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning) return;
    if (!symbol.trim() || !Number.isFinite(initialCapital) || initialCapital <= 0) {
      showToast('Enter a valid symbol and positive initial capital.', 'error', 'Invalid Parameters');
      return;
    }

    setIsRunning(true);
    try {
      const res = await apiClient.backtester.run({
        symbol: symbol.trim().toUpperCase(),
        strategy,
        initial_capital: initialCapital,
        days: 120,
        fast_period: fastPeriod,
        slow_period: slowPeriod,
        rsi_period: rsiPeriod,
        oversold,
        overbought,
      });
      setResult(res);
    } catch (err: any) {
      showToast(err?.message || 'Backtest failed.', 'error', 'Backtester Error');
    } finally {
      setIsRunning(false);
    }
  };

  const renderEquityCurve = () => {
    const pts = result?.equity_curve || [];
    if (pts.length < 2) {
      return (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
          Not enough data points to render equity curve.
        </div>
      );
    }
    const w = 640;
    const h = 160;
    const vals = pts.map((p) => p.equity);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = maxV - minV || 1;
    const poly = pts
      .map((p, idx) => {
        const x = (idx / (pts.length - 1)) * w;
        const y = h - ((p.equity - minV) / span) * (h - 20) - 10;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const isUp = vals[vals.length - 1] >= vals[0];

    return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '160px', display: 'block' }}>
        <polyline
          fill="none"
          stroke={isUp ? 'var(--color-profit)' : 'var(--color-loss)'}
          strokeWidth="2.5"
          points={poly}
        />
      </svg>
    );
  };

  return (
    <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>Strategy Backtester (V2)</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            EMA Crossover &amp; RSI Mean-Reversion over historical NSE candles
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="btn btn-secondary" style={{ fontSize: '12px', padding: '5px 10px' }}>
            Close
          </button>
        )}
      </div>

      <form onSubmit={handleRun} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Symbol</label>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} className="input" style={{ width: '100%' }} />
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Strategy</label>
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as any)} className="input" style={{ width: '100%' }}>
            <option value="EMA_CROSSOVER">EMA Crossover</option>
            <option value="RSI_MEAN_REVERSION">RSI Mean-Reversion</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Capital (₹)</label>
          <input type="number" value={initialCapital} onChange={(e) => setInitialCapital(Number(e.target.value))} className="input" style={{ width: '100%' }} />
        </div>
        {strategy === 'EMA_CROSSOVER' ? (
          <>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Fast EMA</label>
              <input type="number" value={fastPeriod} onChange={(e) => setFastPeriod(Number(e.target.value))} className="input" style={{ width: '100%' }} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Slow EMA</label>
              <input type="number" value={slowPeriod} onChange={(e) => setSlowPeriod(Number(e.target.value))} className="input" style={{ width: '100%' }} />
            </div>
          </>
        ) : (
          <>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>RSI Period</label>
              <input type="number" value={rsiPeriod} onChange={(e) => setRsiPeriod(Number(e.target.value))} className="input" style={{ width: '100%' }} />
            </div>
            <div>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Oversold / Overbought</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input type="number" value={oversold} onChange={(e) => setOversold(Number(e.target.value))} className="input" style={{ width: '50%' }} />
                <input type="number" value={overbought} onChange={(e) => setOverbought(Number(e.target.value))} className="input" style={{ width: '50%' }} />
              </div>
            </div>
          </>
        )}
        <button type="submit" disabled={isRunning} className="btn btn-action" style={{ cursor: isRunning ? 'not-allowed' : 'pointer' }}>
          {isRunning ? 'Running...' : 'Run Backtest'}
        </button>
      </form>

      {result && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px' }}>
            {[
              { label: 'Total Return %', val: `${result.total_return_pct >= 0 ? '+' : ''}${result.total_return_pct.toFixed(2)}%` },
              { label: 'Win Rate %', val: `${result.win_rate_pct.toFixed(1)}%` },
              { label: 'Max Drawdown %', val: `${result.max_drawdown_pct.toFixed(2)}%` },
              { label: 'Sharpe Ratio', val: result.sharpe_ratio.toFixed(2) },
              { label: 'Profit Factor', val: result.profit_factor.toFixed(2) },
            ].map((m) => (
              <div key={m.label} style={{ padding: '10px', borderRadius: '8px', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.label}</div>
                <div className="tabular-nums" style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>{m.val}</div>
              </div>
            ))}
          </div>

          <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>Equity Curve</div>
            {renderEquityCurve()}
          </div>

          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px' }}>
              Simulated Trade Log ({result.total_trades})
            </div>
            {result.trades.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px', border: '1px solid var(--border-subtle)', borderRadius: '8px' }}>
                No trades triggered for the selected parameters.
              </div>
            ) : (
              <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '8px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)', textAlign: 'left', borderBottom: '1px solid var(--border-subtle)' }}>
                      <th style={{ padding: '8px' }}>Entry</th>
                      <th style={{ padding: '8px' }}>Exit</th>
                      <th style={{ padding: '8px' }}>Qty</th>
                      <th style={{ padding: '8px' }}>P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.map((t, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px 8px' }}>{t.entry_timestamp} (₹{t.entry_price})</td>
                        <td style={{ padding: '6px 8px' }}>{t.exit_timestamp} (₹{t.exit_price})</td>
                        <td style={{ padding: '6px 8px' }}>{t.quantity}</td>
                        <td style={{ padding: '6px 8px', color: t.pnl >= 0 ? 'var(--color-profit)' : 'var(--color-loss)' }}>
                          {t.pnl >= 0 ? '+' : ''}₹{t.pnl.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
