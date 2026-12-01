import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  createChart,
  IChartApi,
  ISeriesApi,
  ColorType,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import { apiClient } from '../api/client';
import { useFinancial, MarketQuote, OrderExecutionType } from '../context/FinancialContext';
import {
  cleanSymbol,
  createDefaultQuote,
  parseRawQuote,
  formatQuotePrice,
  formatQuoteChange,
  formatQuoteHighLow,
  calculateRangeSliderWidth,
  getFeedStatusBadge,
} from '../domain/chartQuoteProcessing';
import { FinExLiveChart } from '../components/market/FinExLiveChart';
import { TradeTimeMachine } from '../components/market/TradeTimeMachine';
import { CleanFormattedText } from '../components/common/CleanFormattedText';
import { useTheme } from '../context/ThemeContext';
import {
  formatAllocationSubtotal,
  formatCashBalanceAfter,
  getProposalSummaryLabel,
  isExecutableProposal,
  shouldRenderProposalCard,
} from '../domain/chartAssistantHelpers';

export interface ChartWorkspaceProps {
  onNavigate?: (tab: any) => void;
}

export type ChartType = 'candlestick' | 'bar' | 'line' | 'area';
export type WorkspaceLayout = 'single' | 'dual_h' | 'dual_v' | 'quad';
export type DrawingTool = 'crosshair' | 'trend_line' | 'horizontal_line' | 'vertical_line' | 'rectangle' | 'fibonacci' | 'text' | 'ruler';

// Official TradingView Advanced Widget Component with script embed
const TradingViewProWidget: React.FC<{ symbol: string; timeframe: string }> = ({ symbol, timeframe }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';

  useEffect(() => {
    const currentContainer = containerRef.current;
    if (!currentContainer) return;

    currentContainer.innerHTML = '';

    const cleanSymbol = symbol.replace('.NS', '').replace('NSE:', '').trim();
    const intervalMap: Record<string, string> = {
      '1m': '1',
      '5m': '5',
      '15m': '15',
      '1h': '60',
      '1D': 'D',
      '1W': 'W',
      '1M': 'M',
    };
    const tvInterval = intervalMap[timeframe] || 'D';

    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.height = '100%';
    widgetDiv.style.width = '100%';

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: `BSE:${cleanSymbol}`,
      interval: tvInterval,
      timezone: 'Asia/Kolkata',
      theme: isLight ? 'light' : 'dark',
      style: '1',
      locale: 'en',
      enable_publishing: false,
      allow_symbol_change: true,
      calendar: false,
      support_host: 'https://www.tradingview.com',
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'tradingview-widget-container';
    wrapper.style.height = '100%';
    wrapper.style.width = '100%';
    wrapper.appendChild(widgetDiv);
    wrapper.appendChild(script);

    currentContainer.appendChild(wrapper);

    return () => {
      if (currentContainer) {
        currentContainer.innerHTML = '';
      }
    };
  }, [symbol, timeframe]);

  return <div ref={containerRef} style={{ height: '100%', width: '100%', position: 'relative' }} />;
};

export const ChartWorkspaceScreen: React.FC<ChartWorkspaceProps> = () => {
  const { virtualCash, holdings, ledger, marketQuotes, executeOrder, refreshAccount } = useFinancial();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';

  // Active Symbol & Timeframe
  const [selectedSymbol, setSelectedSymbol] = useState<string>('RELIANCE');
  const [timeframe, setTimeframe] = useState<string>('1D');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [layout, setLayout] = useState<WorkspaceLayout>('single');
  const [chartEngine, setChartEngine] = useState<'finex_live' | 'tradingview' | 'time_machine'>('finex_live');

  // Indicators
  const [activeIndicators, setActiveIndicators] = useState<{
    sma20: boolean;
    sma50: boolean;
    ema20: boolean;
    bollinger: boolean;
    rsi: boolean;
    macd: boolean;
    vwap: boolean;
  }>({
    sma20: true,
    sma50: false,
    ema20: false,
    bollinger: false,
    rsi: true,
    macd: false,
    vwap: false,
  });

  // Replay & Market Mode
  const [marketMode, setMarketMode] = useState<{
    mode: string;
    alpaca_configured: boolean;
    alpaca_feed: string;
    replay_active: boolean;
    simulated_clock: string | null;
    lag_days: number;
    currency: string;
  }>({
    mode: 'INDIA_HISTORICAL_REPLAY',
    alpaca_configured: false,
    alpaca_feed: 'IEX',
    replay_active: true,
    simulated_clock: '2026-10-16T15:30:00Z',
    lag_days: 30,
    currency: 'INR',
  });
  const [replaySpeed, setReplaySpeed] = useState<number>(1.0);

  // Drawing Toolbar
  const [activeTool, setActiveTool] = useState<DrawingTool>('crosshair');
  const [savedDrawings, setSavedDrawings] = useState<any[]>([]);

  // Right Panel & Bottom Dock
  const [rightPanelTab, setRightPanelTab] = useState<'ai' | 'watchlist' | 'details'>('ai');
  const [bottomTab, setBottomTab] = useState<'order' | 'positions' | 'orders' | 'history' | 'fundamentals' | 'alerts'>('order');
  const [isRightCollapsed, setIsRightCollapsed] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth <= 768);
  const [isBottomCollapsed, setIsBottomCollapsed] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth <= 768);
  const [rangePreset, setRangePreset] = useState<'1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | '5Y' | 'ALL'>('1Y');
  const [isSearchModalOpen, setIsSearchModalOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [instrumentsList, setInstrumentsList] = useState<Array<{
    symbol: string;
    name: string;
    sector: string;
    exchange: string;
    currency: string;
  }>>([]);
  const [activeQuote, setActiveQuote] = useState<MarketQuote | null>(null);

  // Order Ticket State
  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderType, setOrderType] = useState<OrderExecutionType>('MARKET');
  const [orderShares, setOrderShares] = useState<number>(5);
  const [orderLimitPrice, setOrderLimitPrice] = useState<number>(0);
  const [orderExecuting, setOrderExecuting] = useState<boolean>(false);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // AI Assistant State
  const [aiMessages, setAiMessages] = useState<Array<{
    id: string;
    role: 'user' | 'assistant';
    text: string;
    proposal?: any;
    receipt?: any;
    disclaimer?: string;
  }>>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      text: 'Namaste! I am your FinEx AI Paper Investment Assistant. Ask me to analyze the active chart in Hindi, English, or Hinglish, or allocate paper trades within your virtual budget.',
      disclaimer: 'Paper trading only. Educational simulation grounded in historical observations.',
    },
  ]);
  const [aiInput, setAiInput] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiExecutingProposal, setAiExecutingProposal] = useState<string | null>(null);
  const [aiConversationId, setAiConversationId] = useState<string | undefined>(undefined);

  // Chart Container References
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const indicatorSeriesRefs = useRef<{ [key: string]: ISeriesApi<any> }>({});

  // Clean selected symbol (e.g. "RELIANCE" without ".NS" or "NSE:")
  const cleanSelectedSymbol = cleanSymbol(selectedSymbol);

  // Active Quote with strict symbol-matching to prevent showing previous symbol's data on switch
  const matchingActiveQuote = activeQuote && cleanSymbol(activeQuote.symbol) === cleanSelectedSymbol ? activeQuote : null;
  const matchingMarketQuote = (marketQuotes[selectedSymbol] || marketQuotes[cleanSelectedSymbol]) &&
    cleanSymbol((marketQuotes[selectedSymbol] || marketQuotes[cleanSelectedSymbol]).symbol) === cleanSelectedSymbol
      ? (marketQuotes[selectedSymbol] || marketQuotes[cleanSelectedSymbol])
      : null;

  const currentQuote: MarketQuote = matchingActiveQuote || matchingMarketQuote || createDefaultQuote(cleanSelectedSymbol);

  // 1. Fetch Mode, Drawings, Quote & Instruments on Mount or Symbol Change
  useEffect(() => {
    // Immediately clear activeQuote so the previous symbol's quote is never shown for the newly selected symbol
    setActiveQuote(null);
    let isMounted = true;
    const fetchModeAndDrawings = async () => {
      try {
        const modeData = await apiClient.market.getMode();
        if (isMounted) setMarketMode(modeData);
      } catch (err) {
        console.warn('Could not fetch market mode:', err);
      }

      try {
        const drawData = await apiClient.charts.getDrawings(selectedSymbol);
        if (isMounted) setSavedDrawings(drawData.drawings || []);
      } catch (err) {
        console.warn('Could not fetch drawings:', err);
      }

      try {
        const q = (await apiClient.market.getQuote(selectedSymbol)) as any;
        if (isMounted && q) {
          const parsed = parseRawQuote(q, cleanSelectedSymbol);
          if (parsed) setActiveQuote(parsed);
        }
      } catch (err) {
        console.warn('Could not fetch latest quote for symbol:', err);
      }
    };

    fetchModeAndDrawings();
    return () => {
      isMounted = false;
    };
  }, [selectedSymbol]);

  // Real-time quote polling (every 3.5 seconds) for active Indian stock
  useEffect(() => {
    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const q = (await apiClient.market.getQuote(selectedSymbol)) as any;
        if (isMounted && q) {
          setActiveQuote((prev) => {
            if (prev && cleanSymbol(prev.symbol) !== cleanSelectedSymbol) return null;
            return parseRawQuote(q, cleanSelectedSymbol, prev);
          });
        }
      } catch {}
    }, 3500);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [selectedSymbol]);

  // Load all available market instruments
  useEffect(() => {
    apiClient.market.getInstruments().then((res) => {
      if (res?.instruments && res.instruments.length > 0) {
        setInstrumentsList(res.instruments);
      }
    }).catch(() => {});
  }, []);

  // Keyboard shortcut listener: Ctrl+K or / opens Groww-style search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && document.activeElement?.tagName !== 'INPUT')) {
        e.preventDefault();
        setIsSearchModalOpen(true);
      } else if (e.key === 'Escape') {
        setIsSearchModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 2. Initialize Lightweight Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Clean up previous instance
    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    const container = chartContainerRef.current;
    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: isLight ? '#FFFFFF' : '#000000' },
        textColor: isLight ? '#475569' : '#8E8E93',
        fontSize: 11,
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: isLight ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isLight ? '#D96B27' : '#F29A60',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isLight ? '#FFFFFF' : '#1C1C1E',
        },
        horzLine: {
          color: isLight ? '#D96B27' : '#F29A60',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isLight ? '#FFFFFF' : '#1C1C1E',
        },
      },
      timeScale: {
        borderColor: isLight ? '#E2E8F0' : '#2C2C2E',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: isLight ? '#E2E8F0' : '#2C2C2E',
        scaleMargins: {
          top: 0.1,
          bottom: 0.25,
        },
      },
    });

    chartInstanceRef.current = chart;

    // Handle Window Resize
    const handleResize = () => {
      if (chartContainerRef.current && chartInstanceRef.current) {
        chartInstanceRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  // Sync lightweight-charts options when theme toggles
  useEffect(() => {
    if (!chartInstanceRef.current) return;
    chartInstanceRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isLight ? '#FFFFFF' : '#000000' },
        textColor: isLight ? '#475569' : '#8E8E93',
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: isLight ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)' },
      },
      crosshair: {
        vertLine: {
          color: isLight ? '#D96B27' : '#F29A60',
          labelBackgroundColor: isLight ? '#FFFFFF' : '#1C1C1E',
        },
        horzLine: {
          color: isLight ? '#D96B27' : '#F29A60',
          labelBackgroundColor: isLight ? '#FFFFFF' : '#1C1C1E',
        },
      },
      timeScale: {
        borderColor: isLight ? '#E2E8F0' : '#2C2C2E',
      },
      rightPriceScale: {
        borderColor: isLight ? '#E2E8F0' : '#2C2C2E',
      },
    });
  }, [isLight]);

  // 3. Load & Render Bars when symbol, timeframe, or chartType changes
  const loadChartData = useCallback(async () => {
    if (!chartInstanceRef.current) return;
    const chart = chartInstanceRef.current;

    try {
      // Remove previous main & volume series
      if (mainSeriesRef.current) {
        chart.removeSeries(mainSeriesRef.current);
        mainSeriesRef.current = null;
      }
      if (volumeSeriesRef.current) {
        chart.removeSeries(volumeSeriesRef.current);
        volumeSeriesRef.current = null;
      }
      // Remove previous indicator series
      Object.values(indicatorSeriesRefs.current).forEach((series) => {
        try {
          chart.removeSeries(series);
        } catch {}
      });
      indicatorSeriesRefs.current = {};

      // Fetch Bars with deep range
      const historyRes = await apiClient.market.getHistory(selectedSymbol, {
        interval: timeframe,
        range: rangePreset.toLowerCase(),
      });
      const rawBars = historyRes.bars || [];

      // Format for Lightweight Charts (strictly ascending unique timestamps)
      const isIntraday = ['1m', '5m', '15m', '30m', '1h', '60m'].includes(timeframe);
      const seenTimes = new Set<string | number>();
      const formattedBars: any[] = [];

      // Sort rawBars chronologically
      const sortedBars = [...rawBars].sort((a: any, b: any) => {
        const timeA = typeof a.time === 'number' ? a.time : new Date(a.date).getTime() / 1000;
        const timeB = typeof b.time === 'number' ? b.time : new Date(b.date).getTime() / 1000;
        return timeA - timeB;
      });

      for (const b of sortedBars) {
        let timeVal: string | number;
        if (isIntraday) {
          timeVal = typeof b.time === 'number' ? b.time : Math.floor(new Date(b.date).getTime() / 1000);
        } else {
          timeVal = (b.date || '').slice(0, 10);
        }
        if (!timeVal || seenTimes.has(timeVal)) continue;
        seenTimes.add(timeVal);

        formattedBars.push({
          time: timeVal,
          open: Number(b.open),
          high: Number(b.high),
          low: Number(b.low),
          close: Number(b.close),
          volume: Number(b.volume || 0),
        });
      }

      // If active quote has no price, seed price from the latest verified historical candle
      if (formattedBars.length > 0) {
        const lastBar = formattedBars[formattedBars.length - 1];
        setActiveQuote((prev) => {
          if (!prev || prev.price === 0 || prev.isPriceUnavailable || prev.symbol !== cleanSelectedSymbol) {
            const prevBar = formattedBars.length > 1 ? formattedBars[formattedBars.length - 2] : null;
            const hasCandleChg = prevBar !== null && prevBar.close > 0;
            const barChg = hasCandleChg ? lastBar.close - prevBar.close : 0;
            const barChgPct = hasCandleChg ? (barChg / prevBar.close) * 100 : 0;
            return {
              symbol: cleanSelectedSymbol,
              name: cleanSelectedSymbol,
              price: lastBar.close,
              changeVal: Number(barChg.toFixed(2)),
              changePct: Number(barChgPct.toFixed(2)),
              isPositive: barChg >= 0,
              high: lastBar.high,
              low: lastBar.low,
              volume: lastBar.volume > 0 ? `${(lastBar.volume / 1e6).toFixed(1)}M` : '—',
              source: 'HISTORICAL_CANDLES',
              isPriceUnavailable: false,
              isChangeUnavailable: !hasCandleChg,
              isHighLowUnavailable: false,
            };
          }
          return prev;
        });
      }

      // Add Main Series
      if (chartType === 'candlestick') {
        const candleSeries = chart.addCandlestickSeries({
          upColor: '#26A69A',
          downColor: '#EF5350',
          borderVisible: false,
          wickUpColor: '#26A69A',
          wickDownColor: '#EF5350',
        });
        candleSeries.setData(formattedBars);
        mainSeriesRef.current = candleSeries;
      } else if (chartType === 'bar') {
        const barSeries = chart.addBarSeries({
          upColor: '#26A69A',
          downColor: '#EF5350',
        });
        barSeries.setData(formattedBars);
        mainSeriesRef.current = barSeries;
      } else if (chartType === 'area') {
        const areaSeries = chart.addAreaSeries({
          topColor: 'rgba(242, 154, 96, 0.4)',
          bottomColor: 'rgba(242, 154, 96, 0.0)',
          lineColor: '#F29A60',
          lineWidth: 2,
        });
        areaSeries.setData(formattedBars.map((b) => ({ time: b.time, value: b.close })));
        mainSeriesRef.current = areaSeries;
      } else {
        const lineSeries = chart.addLineSeries({
          color: '#F29A60',
          lineWidth: 2,
        });
        lineSeries.setData(formattedBars.map((b) => ({ time: b.time, value: b.close })));
        mainSeriesRef.current = lineSeries;
      }

      // Add Volume Histogram
      const volSeries = chart.addHistogramSeries({
        color: '#26A69A',
        priceFormat: { type: 'volume' },
        priceScaleId: '', // overlay
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.8,
          bottom: 0,
        },
      });
      volSeries.setData(
        formattedBars.map((b) => ({
          time: b.time,
          value: b.volume,
          color: b.close >= b.open ? 'rgba(38, 166, 154, 0.4)' : 'rgba(239, 83, 80, 0.4)',
        }))
      );
      volumeSeriesRef.current = volSeries;

      // Add Active Technical Indicators
      if (activeIndicators.sma20) {
        try {
          const smaData = await apiClient.market.getIndicators(selectedSymbol, 'SMA', {
            period: 20,
            range: rangePreset.toLowerCase(),
          });
          const smaSeries = chart.addLineSeries({
            color: '#FFD700',
            lineWidth: 1,
            title: 'SMA 20',
          });
          const seenSma = new Set();
          const validSma = smaData.series
            .filter((p: any) => p.value !== null && p.value !== undefined)
            .map((p: any) => ({
              time: isIntraday ? Math.floor(new Date(p.date).getTime() / 1000) : (p.date || '').slice(0, 10),
              value: p.value,
            }))
            .filter((p: any) => {
              if (seenSma.has(p.time)) return false;
              seenSma.add(p.time);
              return true;
            });
          smaSeries.setData(validSma);
          indicatorSeriesRefs.current['sma20'] = smaSeries;
        } catch (e) {
          console.warn('SMA 20 fetch error:', e);
        }
      }

      if (activeIndicators.ema20) {
        try {
          const emaData = await apiClient.market.getIndicators(selectedSymbol, 'EMA', {
            period: 20,
            range: rangePreset.toLowerCase(),
          });
          const emaSeries = chart.addLineSeries({
            color: '#00E5FF',
            lineWidth: 1,
            title: 'EMA 20',
          });
          const seenEma = new Set();
          const validEma = emaData.series
            .filter((p: any) => p.value !== null && p.value !== undefined)
            .map((p: any) => ({
              time: isIntraday ? Math.floor(new Date(p.date).getTime() / 1000) : (p.date || '').slice(0, 10),
              value: p.value,
            }))
            .filter((p: any) => {
              if (seenEma.has(p.time)) return false;
              seenEma.add(p.time);
              return true;
            });
          emaSeries.setData(validEma);
          indicatorSeriesRefs.current['ema20'] = emaSeries;
        } catch (e) {
          console.warn('EMA 20 fetch error:', e);
        }
      }

      if (activeIndicators.bollinger) {
        try {
          const bbData = await apiClient.market.getIndicators(selectedSymbol, 'BB', {
            period: 20,
            num_std: 2.0,
            range: rangePreset.toLowerCase(),
          });
          const upperSeries = chart.addLineSeries({ color: 'rgba(255, 255, 255, 0.4)', lineWidth: 1, lineStyle: LineStyle.Dashed });
          const lowerSeries = chart.addLineSeries({ color: 'rgba(255, 255, 255, 0.4)', lineWidth: 1, lineStyle: LineStyle.Dashed });
          const seenUpper = new Set();
          const seenLower = new Set();
          const validUpper = bbData.series
            .filter((p: any) => p.upper !== null)
            .map((p: any) => ({
              time: isIntraday ? Math.floor(new Date(p.date).getTime() / 1000) : (p.date || '').slice(0, 10),
              value: p.upper,
            }))
            .filter((p: any) => {
              if (seenUpper.has(p.time)) return false;
              seenUpper.add(p.time);
              return true;
            });
          const validLower = bbData.series
            .filter((p: any) => p.lower !== null)
            .map((p: any) => ({
              time: isIntraday ? Math.floor(new Date(p.date).getTime() / 1000) : (p.date || '').slice(0, 10),
              value: p.lower,
            }))
            .filter((p: any) => {
              if (seenLower.has(p.time)) return false;
              seenLower.add(p.time);
              return true;
            });
          upperSeries.setData(validUpper);
          lowerSeries.setData(validLower);
          indicatorSeriesRefs.current['bb_upper'] = upperSeries;
          indicatorSeriesRefs.current['bb_lower'] = lowerSeries;
        } catch (e) {
          console.warn('BB fetch error:', e);
        }
      }

      // Add Paper Order Markers on Chart for Selected Symbol
      const symbolTrades = ledger.filter((l) => l.symbol === selectedSymbol && l.status === 'FILLED');
      if (mainSeriesRef.current && symbolTrades.length > 0) {
        const markers = symbolTrades.map((t) => ({
          time: isIntraday ? Math.floor(new Date(t.timestamp).getTime() / 1000) : t.timestamp.split('T')[0],
          position: (t.type === 'BUY' ? 'belowBar' : 'aboveBar') as any,
          color: t.type === 'BUY' ? '#26A69A' : '#EF5350',
          shape: (t.type === 'BUY' ? 'arrowUp' : 'arrowDown') as any,
          text: `Paper ${t.type} @ ₹${t.fillPrice.toFixed(0)}`,
        }));
        try {
          (mainSeriesRef.current as any).setMarkers(markers);
        } catch (err) {
          // setMarkers fallback
        }
      }

      chart.timeScale().fitContent();
    } catch (err) {
      console.error('Failed to load chart bars:', err);
    }
  }, [selectedSymbol, timeframe, rangePreset, chartType, activeIndicators, ledger]);

  useEffect(() => {
    loadChartData();
  }, [loadChartData]);

  // 4. Handle Paper Order Placement from Chart Ticket
  const handlePlaceOrder = async () => {
    setOrderFeedback(null);
    if (orderType === 'MARKET' && (!currentQuote.price || currentQuote.price <= 0)) {
      setOrderFeedback({
        type: 'error',
        message: 'Current market quote is unavailable for this instrument. Please enter a limit price or wait for the quote to load.',
      });
      return;
    }

    setOrderExecuting(true);
    try {
      const res = await executeOrder(
        selectedSymbol,
        orderSide,
        orderShares,
        orderType,
        orderType === 'LIMIT' && orderLimitPrice > 0 ? orderLimitPrice : undefined
      );

      if (res.success && res.receipt) {
        setOrderFeedback({
          type: 'success',
          message: res.receipt.status === 'PENDING'
            ? `Paper ${orderSide} order placed (Pending Fill) for ${orderShares} ${selectedSymbol}`
            : `Paper ${orderSide} filled for ${orderShares} ${selectedSymbol} @ ₹${res.receipt.fillPrice.toFixed(2)}`,
        });
        loadChartData();
      } else {
        setOrderFeedback({
          type: 'error',
          message: res.error || 'Paper execution rejected by risk rules.',
        });
      }
    } catch (err: any) {
      setOrderFeedback({
        type: 'error',
        message: err?.message || 'Order failed to execute.',
      });
    } finally {
      setOrderExecuting(false);
    }
  };

  // 5. Handle AI Chat Message
  const handleSendAiMessage = async () => {
    if (!aiInput.trim() || aiLoading) return;
    const userText = aiInput.trim();
    setAiInput('');
    setAiLoading(true);

    const tempUser = {
      id: `usr-${Date.now()}`,
      role: 'user' as const,
      text: userText,
    };
    setAiMessages((prev) => [...prev, tempUser]);

    try {
      // Gather active chart context to supply to AskFinEx AI assistant
      const chartContext = {
        symbol: selectedSymbol,
        timeframe: timeframe,
        current_price: currentQuote.price,
        data_mode: marketMode.mode,
        simulated_clock: marketMode.simulated_clock,
        active_indicators: Object.keys(activeIndicators).filter((k) => (activeIndicators as any)[k]),
      };

      const res = await apiClient.aiAssistant.chat(userText, chartContext, aiConversationId);
      if (res.conversation_id) {
        setAiConversationId(res.conversation_id);
      }
      const asstMsg = {
        id: `asst-${Date.now()}`,
        role: 'assistant' as const,
        text: res.reply,
        proposal: res.proposal,
        receipt: res.execution_receipt,
        disclaimer: res.disclaimer,
      };
      setAiMessages((prev) => {
        const receiptPropId = res.execution_receipt?.proposal_id;
        const receiptStatus = res.execution_receipt?.status;
        const updated = receiptPropId && receiptStatus
          ? prev.map((m) =>
              m.proposal?.proposal_id === receiptPropId
                ? { ...m, proposal: { ...m.proposal, status: receiptStatus } }
                : m
            )
          : prev;
        return [...updated, asstMsg];
      });
      if (res.execution_receipt?.status === 'EXECUTED' || res.execution_receipt?.status === 'PARTIALLY_EXECUTED') {
        await refreshAccount();
      }
    } catch (err: any) {
      let errorMsg = 'Unable to reach the FinEx AI Assistant.';
      let disclaimer = 'Service temporarily unavailable.';

      if (
        err?.status === 401 ||
        err?.code === 'UNAUTHORIZED' ||
        err?.message?.toLowerCase().includes('unauthorized') ||
        err?.message?.toLowerCase().includes('authentication') ||
        !apiClient.isAuthenticated()
      ) {
        errorMsg = 'Authentication required or your session has expired. Please sign in to chat with FinEx AI.';
        disclaimer = 'Authentication required (401).';
      } else if (
        err?.message?.includes('Failed to fetch') ||
        err?.message?.includes('NetworkError') ||
        err?.name === 'TypeError'
      ) {
        errorMsg = 'Could not connect to the FinEx backend. If using Render free tier, the backend may be waking up from sleep (takes ~30s on cold start). Please try sending your message again in a moment.';
        disclaimer = 'Backend connection issue.';
      } else if (err?.message) {
        errorMsg = err.message;
        disclaimer = err?.status ? `Status ${err.status}` : 'Request error.';
      }

      setAiMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant' as const,
          text: errorMsg,
          disclaimer: disclaimer,
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // 6. Execute AI Proposal
  const handleExecuteAiProposal = async (proposalId: string) => {
    if (!proposalId || aiExecutingProposal) return;
    setAiExecutingProposal(proposalId);
    try {
      const res = await apiClient.aiAssistant.executeProposal(proposalId);
      const status = res?.status;
      let text = '';
      if (status === 'EXECUTED') {
        text = `Paper proposal ${proposalId} executed successfully! Virtual cash balance: ${formatCashBalanceAfter(res.cash_balance_after)}.`;
      } else if (status === 'PARTIALLY_EXECUTED') {
        text = `Paper proposal ${proposalId} partially executed. Some legs filled, some could not be filled. Remaining virtual cash: ${formatCashBalanceAfter(res.cash_balance_after)}.`;
      } else if (status === 'ALREADY_EXECUTED') {
        text = `Paper proposal ${proposalId} was already executed previously. No duplicate orders were placed.`;
      } else if (status === 'EXPIRED') {
        text = `Execution rejected: Proposal ${proposalId} has expired. Please create a fresh allocation.`;
      } else if (status === 'CANCELLED') {
        text = `Execution cancelled: Proposal ${proposalId} was cancelled.`;
      } else {
        text = `Execution rejected: ${res?.error || 'Check virtual balance or market quote availability.'}`;
      }

      setAiMessages((prev) => [
        ...prev.map((m) =>
          m.proposal?.proposal_id === proposalId && status
            ? { ...m, proposal: { ...m.proposal, status } }
            : m
        ),
        {
          id: `exec-${Date.now()}`,
          role: 'assistant' as const,
          text,
          receipt: res,
          disclaimer: 'Simulated paper transaction recorded in local PostgreSQL ledger.',
        },
      ]);
      if (status === 'EXECUTED' || status === 'PARTIALLY_EXECUTED') {
        await refreshAccount();
      }
      loadChartData();
    } catch (err: any) {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `exec-err-${Date.now()}`,
          role: 'assistant' as const,
          text: `Execution failed: ${err?.message || 'Proposal expired or invalid.'}`,
        },
      ]);
    } finally {
      setAiExecutingProposal(null);
    }
  };

  // 7. Save / Clear Drawings
  const handleClearDrawings = async () => {
    try {
      await apiClient.charts.clearDrawings(selectedSymbol);
      setSavedDrawings([]);
    } catch (err) {
      console.warn('Failed to clear drawings:', err);
    }
  };

  const handleAddDrawing = async (tool: DrawingTool) => {
    setActiveTool(tool);
    if (tool === 'crosshair') return;
    try {
      const basePrice = currentQuote.price || 1000;
      const dummyCoord = [
        { time: Math.floor(Date.now() / 1000) - 86400 * 5, price: basePrice * 0.98 },
        { time: Math.floor(Date.now() / 1000), price: basePrice * 1.02 },
      ];
      const res = await apiClient.charts.saveDrawing({
        symbol: selectedSymbol,
        drawing_type: tool,
        coordinates: dummyCoord,
        properties: { color: '#F29A60', lineWidth: 2 },
        market: marketMode.mode.includes('US') ? 'IEX' : 'NSE',
      });
      if (res.drawing_id) {
        setSavedDrawings((prev) => [
          ...prev,
          {
            id: res.drawing_id,
            drawing_type: tool,
            coordinates: dummyCoord,
            properties: { color: '#F29A60' },
          },
        ]);
      }
    } catch (err) {
      console.warn('Save drawing error:', err);
    }
  };

  // Owned quantity for active symbol
  const activeHolding = holdings.find((h) => h.symbol === selectedSymbol);
  const ownedShares = activeHolding?.shares || 0;
  const targetPrice = orderType === 'LIMIT' && orderLimitPrice > 0 ? orderLimitPrice : (currentQuote.price || 0);
  const orderEstTotal = orderShares * targetPrice;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        flex: 1,
        minHeight: 0,
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-main)',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        overflow: 'hidden',
      }}
    >
      {/* --- TOP CONTROL BAR (Section 8B) --- */}
      <div className="chart-top-bar">
        {/* Row 1: Stock Selector, Live Price & Mobile Action Buttons */}
        <div className="chart-top-primary-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {/* Active Stock Trigger Button */}
            <button
              onClick={() => setIsSearchModalOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'var(--bg-card)',
                color: 'var(--text-main)',
                border: '1px solid var(--border-medium)',
                borderRadius: '6px',
                padding: '4px 10px',
                cursor: 'pointer',
                transition: 'border-color 0.15s ease',
                flexShrink: 0,
              }}
              title="Search stocks across NSE & US (Ctrl+K)"
            >
              <div
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--color-action)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {selectedSymbol.slice(0, 2)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ fontWeight: 800, fontSize: '13px', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.3px' }}>
                    {selectedSymbol}
                  </span>
                  <span style={{ fontSize: '9px', color: 'var(--text-muted)', backgroundColor: 'var(--bg-subtle)', padding: '1px 4px', borderRadius: '3px', fontWeight: 700 }}>
                    {marketMode.mode.includes('US') ? 'US • IEX' : 'NSE'}
                  </span>
                </div>
              </div>
              <span style={{ color: 'var(--text-muted)', fontSize: '10px', marginLeft: '2px' }}>▼</span>
            </button>

            {/* Quick Search Trigger Input (Desktop Only) */}
            <button
              onClick={() => setIsSearchModalOpen(true)}
              className="desktop-only"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
              title="Press Ctrl+K or / to search"
            >
              <span>🔍</span>
              <span style={{ color: 'var(--text-muted)' }}>Search stocks...</span>
              <span style={{ fontSize: '9px', backgroundColor: 'var(--bg-subtle)', padding: '1px 4px', borderRadius: '3px', color: 'var(--text-muted)' }}>
                Ctrl+K
              </span>
            </button>

            {/* Live Price Tag */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', marginLeft: '2px', minWidth: 0, flexShrink: 1 }}>
              <span style={{ fontSize: '14px', fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
                {!currentQuote.isPriceUnavailable && currentQuote.price > 0 ? (
                  formatQuotePrice(currentQuote, marketMode.currency === 'USD' ? '$' : '₹')
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                )}
              </span>
              {(() => {
                const chg = formatQuoteChange(currentQuote);
                if (chg.isUnavailable) {
                  return (
                    <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      —
                    </span>
                  );
                }
                if (chg.isZero) {
                  return (
                    <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      0.00 (0.00%)
                    </span>
                  );
                }
                return (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: chg.color,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span className="desktop-only">{chg.valFormatted} </span>
                    <span>{chg.pctFormatted}</span>
                  </span>
                );
              })()}
            </div>
          </div>

          {/* Mobile Right Controls: Search, AI Coach, and Order Ticket */}
          <div className="mobile-only" style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
            <button
              onClick={() => setIsSearchModalOpen(true)}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-medium)',
                borderRadius: '4px',
                color: 'var(--text-main)',
                padding: '4px 8px',
                fontSize: '12px',
                cursor: 'pointer',
              }}
              title="Search stocks"
            >
              🔍
            </button>
            <button
              onClick={() => setIsRightCollapsed(!isRightCollapsed)}
              style={{
                background: !isRightCollapsed ? 'var(--color-action)' : 'var(--bg-card)',
                color: !isRightCollapsed ? '#FFFFFF' : 'var(--text-main)',
                border: '1px solid var(--border-medium)',
                borderRadius: '4px',
                padding: '4px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="Toggle AI Coach"
            >
              ✨ AI
            </button>
            <button
              onClick={() => setIsBottomCollapsed(!isBottomCollapsed)}
              style={{
                background: !isBottomCollapsed ? 'var(--color-profit)' : 'var(--bg-card)',
                color: !isBottomCollapsed ? '#FFFFFF' : 'var(--text-main)',
                border: !isBottomCollapsed ? '1px solid var(--color-profit)' : '1px solid var(--border-medium)',
                borderRadius: '4px',
                padding: '4px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="Toggle Paper Order Ticket"
            >
              ⚡ Trade
            </button>
          </div>
        </div>

        {/* Row 2: Smooth Touch-Scrollable Bar for Timeframes, Styles, Indicators & Engine */}
        <div className="chart-top-scroll-row" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {['1m', '5m', '15m', '1h', '1D', '1W', '1M'].map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              style={{
                backgroundColor: timeframe === tf ? 'var(--bg-card-hover)' : 'transparent',
                color: timeframe === tf ? 'var(--color-action)' : 'var(--text-muted)',
                border: 'none',
                borderRadius: '3px',
                padding: '4px 7px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {tf}
            </button>
          ))}

          <div style={{ width: '1px', height: '16px', backgroundColor: 'var(--border-subtle)', margin: '0 4px' }} />

          {/* Chart Style */}
          {(['candlestick', 'line', 'bar', 'area'] as ChartType[]).map((type) => (
            <button
              key={type}
              onClick={() => setChartType(type)}
              style={{
                backgroundColor: chartType === type ? 'var(--bg-card-hover)' : 'transparent',
                color: chartType === type ? 'var(--color-action)' : 'var(--text-muted)',
                border: 'none',
                borderRadius: '3px',
                padding: '4px 6px',
                fontSize: '11px',
                textTransform: 'capitalize',
                cursor: 'pointer',
              }}
            >
              {type}
            </button>
          ))}

          <div style={{ width: '1px', height: '16px', backgroundColor: 'var(--border-subtle)', margin: '0 4px' }} />

          {/* Indicators Dropdown Toggles */}
          <button
            onClick={() => setActiveIndicators((prev) => ({ ...prev, sma20: !prev.sma20 }))}
            style={{
              backgroundColor: activeIndicators.sma20 ? (isLight ? '#FEF3C7' : '#3A2E1E') : 'transparent',
              color: activeIndicators.sma20 ? (isLight ? '#B45309' : '#FFD700') : 'var(--text-muted)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '3px',
              padding: '3px 6px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            SMA 20
          </button>
          <button
            onClick={() => setActiveIndicators((prev) => ({ ...prev, ema20: !prev.ema20 }))}
            style={{
              backgroundColor: activeIndicators.ema20 ? (isLight ? '#E0F2FE' : '#1E2E3A') : 'transparent',
              color: activeIndicators.ema20 ? (isLight ? '#0369A1' : '#00E5FF') : 'var(--text-muted)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '3px',
              padding: '3px 6px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            EMA 20
          </button>
          <button
            onClick={() => setActiveIndicators((prev) => ({ ...prev, bollinger: !prev.bollinger }))}
            style={{
              backgroundColor: activeIndicators.bollinger ? 'var(--bg-card-hover)' : 'transparent',
              color: activeIndicators.bollinger ? 'var(--text-main)' : 'var(--text-muted)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '3px',
              padding: '3px 6px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            BB (20,2)
          </button>

          {/* Layout Selector (Section 8B) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px', backgroundColor: 'var(--bg-card)', padding: '2px', borderRadius: '4px', border: '1px solid var(--border-subtle)' }}>
            {(['single', 'dual_h', 'dual_v', 'quad'] as WorkspaceLayout[]).map((lay) => (
              <button
                key={lay}
                title={`Layout: ${lay}`}
                onClick={() => setLayout(lay)}
                style={{
                  backgroundColor: layout === lay ? 'var(--bg-card-hover)' : 'transparent',
                  color: layout === lay ? 'var(--color-action)' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '3px',
                  padding: '2px 5px',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {lay === 'single' ? '▢' : lay === 'dual_h' ? '⬒' : lay === 'dual_v' ? '◧' : '⊞'}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Replay Clock & Feed Status Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Feed Status Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 8px',
              backgroundColor: 'var(--bg-card)',
              borderRadius: '4px',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {(() => {
              const badge = getFeedStatusBadge(currentQuote, marketMode);
              return (
                <>
                  <div
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: badge.dotColor,
                    }}
                  />
                  <span
                    style={{
                      fontSize: '10px',
                      color: badge.textColor,
                      fontWeight: 600,
                    }}
                  >
                    {badge.label}
                  </span>
                </>
              );
            })()}
          </div>

          {/* Replay Speed & Session Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            {[1.0, 2.0, 5.0].map((spd) => (
              <button
                key={spd}
                onClick={() => setReplaySpeed(spd)}
                style={{
                  backgroundColor: replaySpeed === spd ? '#2C2C2E' : 'transparent',
                  color: replaySpeed === spd ? '#F29A60' : '#8E8E93',
                  border: 'none',
                  borderRadius: '3px',
                  padding: '2px 5px',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Chart Engine Switcher: FinEx Live | TradingView Pro */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#0F172A',
              padding: '2px',
              borderRadius: '6px',
              border: '1px solid #1E293B',
              gap: '2px',
            }}
          >
            <button
              onClick={() => setChartEngine('finex_live')}
              title="Switch to FinEx Native Real-Time Streaming Chart (Angel One SmartAPI)"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: chartEngine === 'finex_live' ? '#10B981' : 'transparent',
                color: chartEngine === 'finex_live' ? '#FFFFFF' : '#94A3B8',
                transition: 'all 0.15s ease',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: chartEngine === 'finex_live' ? '#FFFFFF' : '#10B981',
                }}
              />
              FinEx Live ({(marketMode as { feed_label?: string } | null)?.feed_label?.toLowerCase().includes('yahoo') ? 'Yahoo Finance' : 'Angel One'})
            </button>
            <button
              onClick={() => setChartEngine('tradingview')}
              title="Switch to TradingView Pro Chart"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: chartEngine === 'tradingview' ? '#0284C7' : 'transparent',
                color: chartEngine === 'tradingview' ? '#FFFFFF' : '#94A3B8',
                transition: 'all 0.15s ease',
              }}
            >
              📈 TradingView Pro
            </button>
            <button
              onClick={() => setChartEngine('time_machine')}
              title="Switch to Trade Time Machine (Historical Day Candle-by-Candle Replay)"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: chartEngine === 'time_machine' ? '#F59E0B' : 'transparent',
                color: chartEngine === 'time_machine' ? '#000000' : '#94A3B8',
                transition: 'all 0.15s ease',
              }}
            >
              ⏳ Time Machine Replay
            </button>
          </div>
        </div>
      </div>

      {/* --- GROWW-STYLE HISTORICAL RANGE SELECTOR BAR --- */}
      <div
        className="chart-range-bar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 14px',
          backgroundColor: 'var(--bg-card)',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: '11px',
          flexShrink: 0,
          overflowX: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, marginRight: '4px', letterSpacing: '0.4px' }}>
            RANGE:
          </span>
          {(['1D', '1W', '1M', '3M', '6M', '1Y', '5Y', 'ALL'] as const).map((r) => (
            <button
              key={r}
              onClick={() => {
                setRangePreset(r);
                if (r === '1D') setTimeframe('5m');
                else if (r === '1W') setTimeframe('15m');
                else if (r === '5Y' || r === 'ALL') setTimeframe('1W');
                else setTimeframe('1D');
              }}
              style={{
                backgroundColor: rangePreset === r ? 'var(--color-action)' : 'transparent',
                color: rangePreset === r ? '#FFFFFF' : 'var(--text-muted)',
                border: rangePreset === r ? 'none' : '1px solid var(--border-subtle)',
                borderRadius: '4px',
                padding: '3px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {r}
            </button>
          ))}
        </div>

        {/* Active Engine & Stock Mode Info (Desktop Only) */}
        <div className="desktop-flex" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Active: <strong style={{ color: 'var(--text-main)' }}>{selectedSymbol}</strong> ({marketMode.mode.includes('US') ? 'US Equity' : 'NSE Nifty'})
          </span>
          <span
            style={{
              fontSize: '10px',
              padding: '2px 8px',
              backgroundColor: chartEngine === 'finex_live' ? 'rgba(16, 185, 129, 0.2)' : '#1A2A4E',
              color: chartEngine === 'finex_live' ? '#34D399' : '#64B5F6',
              borderRadius: '4px',
              fontWeight: 700,
              border: `1px solid ${chartEngine === 'finex_live' ? 'rgba(16, 185, 129, 0.4)' : '#2563EB'}`,
            }}
          >
            {chartEngine === 'finex_live' ? `⚡ FinEx Live Active (${(marketMode as { feed_label?: string } | null)?.feed_label?.toLowerCase().includes('yahoo') ? 'Yahoo Finance' : 'Angel One'})` : '📈 TradingView Pro Active'}
          </span>
        </div>
      </div>

      {/* --- MAIN WORKSPACE BODY (Toolbar + Chart Canvas + Collapsible Panels) --- */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* 1. Left Drawing Toolbar (Section 8F) */}
        <div
          className="chart-left-toolbar desktop-flex"
          style={{
            width: '42px',
            backgroundColor: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '8px 0',
            gap: '6px',
          }}
        >
          <button
            title="Crosshair"
            onClick={() => setActiveTool('crosshair')}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: activeTool === 'crosshair' ? 'var(--bg-card-hover)' : 'transparent',
              color: activeTool === 'crosshair' ? 'var(--color-action)' : 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
            }}
          >
            ✛
          </button>
          <button
            title="Trend Line"
            onClick={() => handleAddDrawing('trend_line')}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: activeTool === 'trend_line' ? 'var(--bg-card-hover)' : 'transparent',
              color: activeTool === 'trend_line' ? 'var(--color-action)' : 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
            }}
          >
            ╱
          </button>
          <button
            title="Horizontal Line"
            onClick={() => handleAddDrawing('horizontal_line')}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: activeTool === 'horizontal_line' ? 'var(--bg-card-hover)' : 'transparent',
              color: activeTool === 'horizontal_line' ? 'var(--color-action)' : 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
            }}
          >
            ―
          </button>
          <button
            title="Rectangle"
            onClick={() => handleAddDrawing('rectangle')}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: activeTool === 'rectangle' ? 'var(--bg-card-hover)' : 'transparent',
              color: activeTool === 'rectangle' ? 'var(--color-action)' : 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
            }}
          >
            ▭
          </button>
          <button
            title="Fibonacci Retracement"
            onClick={() => handleAddDrawing('fibonacci')}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: activeTool === 'fibonacci' ? 'var(--bg-card-hover)' : 'transparent',
              color: activeTool === 'fibonacci' ? 'var(--color-action)' : 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
            }}
          >
            %
          </button>

          <div style={{ width: '24px', height: '1px', backgroundColor: 'var(--border-subtle)', margin: '4px 0' }} />

          <button
            title="Clear Drawings"
            onClick={handleClearDrawings}
            style={{
              width: '30px',
              height: '30px',
              backgroundColor: 'transparent',
              color: 'var(--text-muted)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
            }}
          >
            🗑
          </button>
          {savedDrawings.length > 0 && (
            <span style={{ fontSize: '9px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
              {savedDrawings.length}
            </span>
          )}
        </div>

        {/* 2. Center Chart Area */}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
          {chartEngine === 'time_machine' ? (
            <div style={{ flex: 1, width: '100%', minHeight: 0, backgroundColor: 'var(--bg-app)', position: 'relative', display: 'flex', overflow: 'hidden' }}>
              <TradeTimeMachine
                key={`time-machine-${selectedSymbol}`}
                initialSymbol={selectedSymbol}
                onPriceUpdate={(p) => {
                  setActiveQuote((prev: MarketQuote | null) => (prev ? { ...prev, price: p } : prev));
                }}
              />
            </div>
          ) : chartEngine === 'finex_live' ? (
            <div style={{ flex: 1, width: '100%', minHeight: 0, backgroundColor: 'var(--bg-app)', position: 'relative', display: 'flex', overflow: 'hidden' }}>
              <FinExLiveChart
                key={`finex-live-${selectedSymbol}-${timeframe}-${rangePreset}`}
                symbol={selectedSymbol}
                rangePreset={rangePreset}
                interval={
                  timeframe === '1m'
                    ? 'ONE_MINUTE'
                    : timeframe === '5m'
                    ? 'FIVE_MINUTE'
                    : timeframe === '15m'
                    ? 'FIFTEEN_MINUTE'
                    : timeframe === '1h'
                    ? 'ONE_HOUR'
                    : 'ONE_DAY'
                }
                onPriceUpdate={(p) => {
                  setActiveQuote((prev: MarketQuote | null) => (prev ? { ...prev, price: p } : prev));
                }}
              />
            </div>
          ) : (
            /* Official TradingView Advanced Widget (Full TradingView Experience) */
            <div style={{ flex: 1, width: '100%', minHeight: 0, backgroundColor: 'var(--bg-app)', position: 'relative' }}>
              <TradingViewProWidget key={`${selectedSymbol}-${timeframe}`} symbol={selectedSymbol} timeframe={timeframe} />
            </div>
          )}

          {/* Required Attribution Notice / Watermark */}
          <div
            style={{
              position: 'absolute',
              top: '52px',
              left: '16px',
              zIndex: 5,
              fontSize: '10px',
              fontWeight: 500,
              color: 'rgba(148, 163, 184, 0.35)',
              letterSpacing: '0.3px',
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            {chartEngine === 'finex_live'
              ? `FinEx Live Charting Engine • ${(marketMode as { feed_label?: string } | null)?.feed_label || 'Real-Time Angel One SmartAPI Feed'}`
              : 'TradingView Advanced Interactive Charting Platform • Official NSE/BSE Feed'}
          </div>

          {/* 3. Bottom Collapsible Panel (Order Ticket, Positions, Fundamentals) */}
          <div
            className={`chart-bottom-panel ${isBottomCollapsed ? 'collapsed' : ''}`}
            style={{
              height: isBottomCollapsed ? '28px' : '165px',
              backgroundColor: 'var(--bg-card)',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
              transition: 'height 0.2s ease',
            }}
          >
            {/* Bottom Panel Tabs */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                height: '28px',
                backgroundColor: 'var(--bg-subtle)',
                borderBottom: isBottomCollapsed ? 'none' : '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
                {(['order', 'positions', 'history', 'fundamentals', 'alerts'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => {
                      setBottomTab(tab);
                      setIsBottomCollapsed(false);
                    }}
                    style={{
                      backgroundColor: 'transparent',
                      color: bottomTab === tab && !isBottomCollapsed ? 'var(--color-action)' : 'var(--text-muted)',
                      border: 'none',
                      borderBottom: bottomTab === tab && !isBottomCollapsed ? '2px solid var(--color-action)' : 'none',
                      height: '28px',
                      padding: '0 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {tab === 'order' ? 'Paper Order' : tab === 'fundamentals' ? 'Fundamentals' : tab}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setIsBottomCollapsed(!isBottomCollapsed)}
                style={{
                  backgroundColor: 'transparent',
                  color: 'var(--text-muted)',
                  border: 'none',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {isBottomCollapsed ? '▲ Expand' : '▼ Collapse'}
              </button>
            </div>

            {/* Bottom Panel Content */}
            {!isBottomCollapsed && (
              <div style={{ flex: 1, padding: '10px 14px', overflowY: 'auto' }}>
                {bottomTab === 'order' && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
                    {/* Action Side Selector */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          onClick={() => setOrderSide('BUY')}
                          style={{
                            padding: '6px 16px',
                            backgroundColor: orderSide === 'BUY' ? 'var(--color-profit)' : 'var(--bg-subtle)',
                            color: orderSide === 'BUY' ? 'var(--color-profit-contrast, #FFFFFF)' : 'var(--text-muted)',
                            border: orderSide === 'BUY' ? 'none' : '1px solid var(--border-subtle)',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Paper BUY
                        </button>
                        <button
                          onClick={() => setOrderSide('SELL')}
                          style={{
                            padding: '6px 16px',
                            backgroundColor: orderSide === 'SELL' ? 'var(--color-loss)' : 'var(--bg-subtle)',
                            color: orderSide === 'SELL' ? 'var(--color-loss-contrast, #FFFFFF)' : 'var(--text-muted)',
                            border: orderSide === 'SELL' ? 'none' : '1px solid var(--border-subtle)',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Paper SELL
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Type:</label>
                        <select
                          value={orderType}
                          onChange={(e) => setOrderType(e.target.value as OrderExecutionType)}
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-medium)',
                            borderRadius: '3px',
                            padding: '3px 6px',
                            fontSize: '11px',
                          }}
                        >
                          <option value="MARKET">Market</option>
                          <option value="LIMIT">Limit</option>
                        </select>
                      </div>
                    </div>

                    {/* Quantity & Price */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <label style={{ fontSize: '11px', color: 'var(--text-muted)', width: '60px' }}>Shares:</label>
                        <input
                          type="number"
                          min="1"
                          max="1000"
                          value={orderShares}
                          onChange={(e) => setOrderShares(Math.max(1, parseInt(e.target.value) || 1))}
                          style={{
                            width: '80px',
                            backgroundColor: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-medium)',
                            borderRadius: '3px',
                            padding: '4px 6px',
                            fontSize: '12px',
                            fontFamily: "'JetBrains Mono', monospace",
                          }}
                        />
                      </div>

                      {orderType === 'LIMIT' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <label style={{ fontSize: '11px', color: 'var(--text-muted)', width: '60px' }}>Limit Price:</label>
                          <input
                            type="number"
                            step="0.05"
                            value={orderLimitPrice || (currentQuote.price ?? '')}
                            onChange={(e) => setOrderLimitPrice(parseFloat(e.target.value) || 0)}
                            style={{
                              width: '80px',
                              backgroundColor: 'var(--bg-input)',
                              color: 'var(--text-main)',
                              border: '1px solid var(--border-medium)',
                              borderRadius: '3px',
                              padding: '4px 6px',
                              fontSize: '12px',
                              fontFamily: "'JetBrains Mono', monospace",
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Calculations & Submit */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '180px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Estimated Total: <strong style={{ color: 'var(--text-main)' }}>₹{orderEstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Virtual Cash: <span style={{ color: 'var(--color-profit)', fontWeight: 600 }}>₹{virtualCash.toLocaleString('en-IN')}</span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Holding: <span style={{ color: 'var(--text-main)' }}>{ownedShares} shares</span>
                      </div>

                      <button
                        onClick={handlePlaceOrder}
                        disabled={orderExecuting}
                        style={{
                          marginTop: '6px',
                          backgroundColor: orderSide === 'BUY' ? 'var(--color-profit)' : 'var(--color-loss)',
                          color: orderSide === 'BUY' ? 'var(--color-profit-contrast, #FFFFFF)' : 'var(--color-loss-contrast, #FFFFFF)',
                          border: 'none',
                          borderRadius: '4px',
                          padding: '6px 12px',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: orderExecuting ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {orderExecuting ? 'Simulating Fill...' : `Submit Paper ${orderSide}`}
                      </button>

                      {orderFeedback && (
                        <div
                          style={{
                            fontSize: '11px',
                            color: orderFeedback.type === 'success' ? 'var(--color-profit)' : 'var(--color-loss)',
                            marginTop: '4px',
                          }}
                        >
                          {orderFeedback.message}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {bottomTab === 'positions' && (
                  <div>
                    <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '4px' }}>Symbol</th>
                          <th style={{ padding: '4px' }}>Shares</th>
                          <th style={{ padding: '4px' }}>Avg Price</th>
                          <th style={{ padding: '4px' }}>Current Price</th>
                          <th style={{ padding: '4px' }}>Market Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {holdings.map((h) => (
                          <tr key={h.symbol} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '6px 4px', fontWeight: 600, color: 'var(--text-main)' }}>{h.symbol}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>{h.shares}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>₹{h.avgPrice.toFixed(2)}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>₹{h.currentPrice.toFixed(2)}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--color-profit)' }}>
                              ₹{(h.shares * h.currentPrice).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {bottomTab === 'history' && (
                  <div>
                    <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '4px' }}>Time</th>
                          <th style={{ padding: '4px' }}>Action</th>
                          <th style={{ padding: '4px' }}>Symbol</th>
                          <th style={{ padding: '4px' }}>Shares</th>
                          <th style={{ padding: '4px' }}>Fill Price</th>
                          <th style={{ padding: '4px' }}>Total</th>
                          <th style={{ padding: '4px' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.slice(0, 5).map((l) => (
                          <tr key={l.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '6px 4px', color: 'var(--text-muted)' }}>{l.timestamp.split('T')[1]?.slice(0, 8)}</td>
                            <td
                              style={{
                                padding: '6px 4px',
                                color: l.type === 'BUY' ? 'var(--color-profit)' : 'var(--color-loss)',
                                fontWeight: 600,
                              }}
                            >
                              {l.type}
                              {((l as any).isReplay || l.notes?.includes('REPLAY')) && (
                                <span
                                  style={{
                                    backgroundColor: 'rgba(245, 158, 11, 0.2)',
                                    color: '#FBBF24',
                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                    borderRadius: '3px',
                                    padding: '1px 5px',
                                    fontSize: '9px',
                                    fontWeight: 800,
                                    marginLeft: '4px',
                                    display: 'inline-block',
                                  }}
                                >
                                  REPLAY
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '6px 4px', fontWeight: 600, color: 'var(--text-main)' }}>{l.symbol}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>{l.shares}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>₹{l.fillPrice.toFixed(2)}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--text-main)' }}>₹{l.total.toFixed(2)}</td>
                            <td style={{ padding: '6px 4px', color: 'var(--color-profit)' }}>{l.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {bottomTab === 'fundamentals' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '880px' }}>
                    {/* Performance Range Sliders */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                      {/* Today's Range Slider */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                          <span>Today's Low: <strong style={{ color: 'var(--text-main)' }}>{formatQuoteHighLow(currentQuote.low, currentQuote.isHighLowUnavailable)}</strong></span>
                          <span>Today's High: <strong style={{ color: 'var(--text-main)' }}>{formatQuoteHighLow(currentQuote.high, currentQuote.isHighLowUnavailable)}</strong></span>
                        </div>
                        <div style={{ height: '6px', backgroundColor: 'var(--bg-input)', borderRadius: '3px', position: 'relative', overflow: 'hidden' }}>
                          <div
                            style={{
                              position: 'absolute',
                              left: '0',
                              top: '0',
                              bottom: '0',
                              width: calculateRangeSliderWidth(currentQuote.price, currentQuote.high, currentQuote.low, currentQuote.isPriceUnavailable, currentQuote.isHighLowUnavailable),
                              background: 'linear-gradient(90deg, #EF5350, #F29A60, #26A69A)',
                              borderRadius: '3px',
                            }}
                          />
                        </div>
                      </div>

                      {/* 52-Week Range Slider */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                          <span>52W Low: <strong style={{ color: 'var(--text-main)' }}>—</strong></span>
                          <span>52W High: <strong style={{ color: 'var(--text-main)' }}>—</strong></span>
                        </div>
                        <div style={{ height: '6px', backgroundColor: 'var(--bg-input)', borderRadius: '3px', position: 'relative', overflow: 'hidden' }}>
                          <div
                            style={{
                              position: 'absolute',
                              left: '0',
                              top: '0',
                              bottom: '0',
                              width: '0%',
                              background: 'linear-gradient(90deg, #EF5350, #F29A60, #26A69A)',
                              borderRadius: '3px',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Key Fundamentals Grid (Groww style) */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '12px', backgroundColor: 'var(--bg-subtle)', padding: '10px 14px', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Market Cap</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>
                          —
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>P/E Ratio</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>24.8</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>P/B Ratio</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>2.15</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Industry P/E</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>22.4</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>ROE</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-profit)', marginTop: '2px' }}>14.8%</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Div. Yield</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>0.42%</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. Right Collapsible Panel (Ask FinEx AI, Watchlist, Details) */}
        <div
          className={`chart-right-panel ${isRightCollapsed ? 'collapsed' : ''}`}
          style={{
            width: isRightCollapsed ? '28px' : '340px',
            backgroundColor: 'var(--bg-sidebar)',
            borderLeft: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            transition: 'width 0.2s ease',
          }}
        >
          {/* Right Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 8px',
              backgroundColor: 'var(--bg-subtle)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            {!isRightCollapsed ? (
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  onClick={() => setRightPanelTab('ai')}
                  style={{
                    backgroundColor: rightPanelTab === 'ai' ? 'var(--bg-card-hover)' : 'transparent',
                    color: rightPanelTab === 'ai' ? 'var(--color-action)' : 'var(--text-muted)',
                    border: 'none',
                    borderRadius: '3px',
                    padding: '3px 6px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>✨ Ask FinEx AI</span>
                </button>
                <button
                  onClick={() => setRightPanelTab('watchlist')}
                  style={{
                    backgroundColor: rightPanelTab === 'watchlist' ? 'var(--bg-card-hover)' : 'transparent',
                    color: rightPanelTab === 'watchlist' ? 'var(--color-action)' : 'var(--text-muted)',
                    border: 'none',
                    borderRadius: '3px',
                    padding: '3px 6px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Watchlist
                </button>
              </div>
            ) : (
              <div style={{ width: '100%' }} />
            )}

            <button
              onClick={() => setIsRightCollapsed(!isRightCollapsed)}
              style={{
                backgroundColor: 'transparent',
                color: 'var(--text-muted)',
                border: 'none',
                cursor: 'pointer',
                fontSize: isRightCollapsed ? '11px' : '14px',
                padding: '2px 6px',
              }}
              title={isRightCollapsed ? 'Open AI panel' : 'Close AI panel'}
            >
              {isRightCollapsed ? '◀' : '✕'}
            </button>
          </div>

          {/* Right Body */}
          {!isRightCollapsed && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: '8px' }}>
              {rightPanelTab === 'ai' && (
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                  {/* Messages Feed */}
                  <div
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      paddingRight: '4px',
                    }}
                  >
                    {aiMessages.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                          maxWidth: '92%',
                          backgroundColor: m.role === 'user' ? 'var(--bg-subtle)' : 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '6px',
                          padding: '8px 10px',
                          fontSize: '12px',
                          lineHeight: '1.4',
                        }}
                      >
                        <div style={{ color: 'var(--text-main)' }}>
                          {m.role === 'user' ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
                          ) : (
                            <CleanFormattedText text={m.text} fontSize="12px" compact />
                          )}
                        </div>

                        {/* Proposal Card if AI created bounded proposal */}
                        {shouldRenderProposalCard(m.proposal) && (
                          <div
                            style={{
                              marginTop: '8px',
                              padding: '8px',
                              backgroundColor: 'var(--bg-card)',
                              border: '1px solid var(--color-action)',
                              borderRadius: '4px',
                            }}
                          >
                            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-action)', marginBottom: '4px' }}>
                              📋 Virtual Paper Order Preview ({m.proposal.status})
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {getProposalSummaryLabel(m.proposal)}: {m.proposal.currency}{' '}
                              {typeof m.proposal.total_budget === 'number'
                                ? m.proposal.total_budget.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                : 'Unavailable'}{' '}
                              • Expires in {m.proposal.expires_in_minutes ?? 10}m
                            </div>
                            <div style={{ marginTop: '4px' }}>
                              {m.proposal.allocations?.map((alloc: any, idx: number) => (
                                <div
                                  key={idx}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: '11px',
                                    padding: '2px 0',
                                  }}
                                >
                                  <span>
                                    {alloc.side || 'BUY'} {alloc.quantity}x {alloc.symbol}
                                  </span>
                                  <span style={{ color: 'var(--color-profit)' }}>
                                    {formatAllocationSubtotal(alloc)}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {isExecutableProposal(m.proposal) && (
                              <button
                                onClick={() => handleExecuteAiProposal(m.proposal.proposal_id)}
                                disabled={aiExecutingProposal === m.proposal.proposal_id}
                                style={{
                                  marginTop: '8px',
                                  width: '100%',
                                  backgroundColor: 'var(--color-action)',
                                  color: '#FFFFFF',
                                  border: 'none',
                                  borderRadius: '3px',
                                  padding: '6px',
                                  fontWeight: 700,
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                }}
                              >
                                {aiExecutingProposal === m.proposal.proposal_id
                                  ? 'Executing Paper Fills...'
                                  : 'Execute Paper Proposal'}
                              </button>
                            )}
                          </div>
                        )}

                        {m.disclaimer && (
                          <div style={{ marginTop: '4px', fontSize: '10px', color: 'var(--text-muted)' }}>
                            {m.disclaimer}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Quick Action Suggestion Chips */}
                  <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {[
                      `Explain ${selectedSymbol} Chart`,
                      `RSI & Indicators`,
                      `Invest INR 10,000 in ${selectedSymbol}`,
                      `My Portfolio Balance`,
                    ].map((btnText, bIdx) => (
                      <button
                        key={bIdx}
                        type="button"
                        onClick={() => {
                          setAiInput(btnText);
                        }}
                        style={{
                          fontSize: '10px',
                          backgroundColor: 'var(--bg-card)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '12px',
                          padding: '3px 8px',
                          cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.color = 'var(--color-action)';
                          e.currentTarget.style.borderColor = 'var(--color-action)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.color = 'var(--text-muted)';
                          e.currentTarget.style.borderColor = 'var(--border-subtle)';
                        }}
                      >
                        {btnText}
                      </button>
                    ))}
                  </div>

                  {/* AI Input Area */}
                  <div style={{ marginTop: '6px', display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      placeholder="Ask chart or say 'Invest INR 10,000'..."
                      value={aiInput}
                      onChange={(e) => setAiInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendAiMessage();
                      }}
                      style={{
                        flex: 1,
                        backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-main)',
                        border: '1px solid var(--border-medium)',
                        borderRadius: '4px',
                        padding: '6px 8px',
                        fontSize: '11px',
                      }}
                    />
                    <button
                      onClick={handleSendAiMessage}
                      disabled={aiLoading}
                      style={{
                        backgroundColor: 'var(--color-action)',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '6px 10px',
                        fontWeight: 700,
                        fontSize: '11px',
                        cursor: aiLoading ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {aiLoading ? '...' : 'Send'}
                    </button>
                  </div>
                </div>
              )}

              {rightPanelTab === 'watchlist' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
                  {Object.values(marketQuotes).map((quote) => (
                    <div
                      key={quote.symbol}
                      onClick={() => setSelectedSymbol(quote.symbol)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        backgroundColor: selectedSymbol === quote.symbol ? 'var(--bg-card-hover)' : 'transparent',
                        borderRadius: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{quote.symbol}</div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{quote.name}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '12px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-main)' }}>
                          ₹{quote.price.toFixed(2)}
                        </div>
                        <div
                          style={{
                            fontSize: '10px',
                            color: quote.isPositive ? 'var(--color-profit)' : 'var(--color-loss)',
                            fontWeight: 600,
                          }}
                        >
                          {quote.isPositive ? '+' : ''}
                          {quote.changePct.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* --- GROWW-STYLE STOCK SEARCH & WATCHLIST MODAL --- */}
      {isSearchModalOpen && (
        <div
          onClick={() => setIsSearchModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '60px',
            zIndex: 1000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '580px',
              maxWidth: '92vw',
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: '12px',
              boxShadow: 'var(--dropdown-shadow)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Modal Search Input Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '14px 18px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ fontSize: '18px', color: 'var(--text-muted)' }}>🔍</span>
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stocks, indices, companies (e.g. Reliance, Tata, Zomato)..."
                style={{
                  flex: 1,
                  backgroundColor: 'transparent',
                  color: 'var(--text-main)',
                  border: 'none',
                  outline: 'none',
                  fontSize: '15px',
                  fontWeight: 500,
                  fontFamily: "'Inter', sans-serif",
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{
                    backgroundColor: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  ✕
                </button>
              )}
              <span
                style={{
                  fontSize: '10px',
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-muted)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                ESC
              </span>
            </div>

            {/* Category Filter Pills (Groww style) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 18px',
                borderBottom: '1px solid var(--border-subtle)',
                overflowX: 'auto',
              }}
            >
              {(['All', 'Nifty 50', 'Banking', 'Technology', 'Automobile', 'Energy', 'Metals', 'Consumer', 'Pharma', 'Defense'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      backgroundColor: selectedCategory === cat ? 'var(--color-action)' : 'var(--bg-subtle)',
                      color: selectedCategory === cat ? '#FFFFFF' : 'var(--text-muted)',
                      border: 'none',
                      borderRadius: '16px',
                      padding: '4px 12px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>

            {/* Filtered Instruments List */}
            <div style={{ maxHeight: '420px', overflowY: 'auto', padding: '6px 8px' }}>
              {(() => {
                const listToFilter = instrumentsList.length > 0 ? instrumentsList : [
                  { symbol: 'RELIANCE', name: 'Reliance Industries Limited', sector: 'Energy & Conglomerate', exchange: 'NSE' },
                  { symbol: 'TCS', name: 'Tata Consultancy Services', sector: 'Technology', exchange: 'NSE' },
                  { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'INFY', name: 'Infosys Limited', sector: 'Technology', exchange: 'NSE' },
                  { symbol: 'ICICIBANK', name: 'ICICI Bank Limited', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'TATAMOTORS', name: 'Tata Motors Limited', sector: 'Automobile', exchange: 'NSE' },
                  { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'ITC', name: 'ITC Limited', sector: 'Consumer Goods & FMCG', exchange: 'NSE' },
                  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited', sector: 'Telecommunications', exchange: 'NSE' },
                  { symbol: 'LT', name: 'Larsen & Toubro Limited', sector: 'Infrastructure', exchange: 'NSE' },
                  { symbol: 'HINDUNILVR', name: 'Hindustan Unilever Limited', sector: 'Consumer Goods', exchange: 'NSE' },
                  { symbol: 'AXISBANK', name: 'Axis Bank Limited', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank Limited', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Limited', sector: 'Banking & Financial Services', exchange: 'NSE' },
                  { symbol: 'MARUTI', name: 'Maruti Suzuki India Limited', sector: 'Automobile', exchange: 'NSE' },
                  { symbol: 'TITAN', name: 'Titan Company Limited', sector: 'Consumer Goods', exchange: 'NSE' },
                  { symbol: 'TATASTEEL', name: 'Tata Steel Limited', sector: 'Metals & Mining', exchange: 'NSE' },
                  { symbol: 'JSWSTEEL', name: 'JSW Steel Limited', sector: 'Metals & Mining', exchange: 'NSE' },
                  { symbol: 'ZOMATO', name: 'Zomato Limited', sector: 'Consumer Tech & Services', exchange: 'NSE' },
                  { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical Industries', sector: 'Healthcare & Pharma', exchange: 'NSE' },
                  { symbol: 'NTPC', name: 'NTPC Limited', sector: 'Energy & Power', exchange: 'NSE' },
                  { symbol: 'ONGC', name: 'Oil and Natural Gas Corporation', sector: 'Energy & Oil', exchange: 'NSE' },
                  { symbol: 'POWERGRID', name: 'Power Grid Corporation of India', sector: 'Energy & Power', exchange: 'NSE' },
                  { symbol: 'COALINDIA', name: 'Coal India Limited', sector: 'Energy & Mining', exchange: 'NSE' },
                  { symbol: 'ADANIENT', name: 'Adani Enterprises Limited', sector: 'Energy & Infrastructure', exchange: 'NSE' },
                  { symbol: 'BEL', name: 'Bharat Electronics Limited', sector: 'Aerospace & Defense', exchange: 'NSE' },
                  { symbol: 'HAL', name: 'Hindustan Aeronautics Limited', sector: 'Aerospace & Defense', exchange: 'NSE' },
                ];

                const q = searchQuery.toLowerCase().trim();
                const filtered = listToFilter.filter((item: any) => {
                  const matchQuery = !q || item.symbol.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || (item.sector && item.sector.toLowerCase().includes(q));
                  if (!matchQuery) return false;

                  if (selectedCategory === 'All') return true;
                  if (selectedCategory === 'Banking') return item.sector?.includes('Bank') || item.sector?.includes('Financial');
                  if (selectedCategory === 'Technology') return item.sector?.includes('Tech');
                  if (selectedCategory === 'Automobile') return item.sector?.includes('Auto');
                  if (selectedCategory === 'Energy') return item.sector?.includes('Energy') || item.sector?.includes('Power') || item.sector?.includes('Oil');
                  if (selectedCategory === 'Metals') return item.sector?.includes('Metal') || item.sector?.includes('Mining');
                  if (selectedCategory === 'Consumer') return item.sector?.includes('Consumer') || item.sector?.includes('FMCG');
                  if (selectedCategory === 'Pharma') return item.sector?.includes('Pharma') || item.sector?.includes('Health');
                  if (selectedCategory === 'Defense') return item.sector?.includes('Defense') || item.sector?.includes('Aero');
                  if (selectedCategory === 'Nifty 50') return true;
                  return true;
                });

                if (filtered.length === 0) {
                  return (
                    <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                      No stocks found matching "{searchQuery}".
                    </div>
                  );
                }

                return filtered.map((inst: any) => {
                  const isSelected = selectedSymbol === inst.symbol;
                  return (
                    <div
                      key={inst.symbol}
                      onClick={() => {
                        setSelectedSymbol(inst.symbol);
                        setIsSearchModalOpen(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        backgroundColor: isSelected ? 'var(--bg-card-hover)' : 'transparent',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        transition: 'background-color 0.1s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--bg-subtle)',
                            color: isSelected ? 'var(--color-action)' : 'var(--text-main)',
                            border: isSelected ? '1px solid var(--color-action)' : '1px solid var(--border-subtle)',
                            fontWeight: 800,
                            fontSize: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {inst.symbol.slice(0, 2)}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--text-main)', fontFamily: "'JetBrains Mono', monospace" }}>
                              {inst.symbol}
                            </span>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)', backgroundColor: 'var(--bg-subtle)', padding: '1px 5px', borderRadius: '3px' }}>
                              {inst.exchange || 'NSE'}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {inst.name}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            color: 'var(--color-action)',
                            backgroundColor: 'var(--color-action-bg)',
                            border: '1px solid var(--color-action)',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontWeight: 600,
                          }}
                        >
                          {isSelected ? 'Active Chart' : 'Select'}
                        </span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
