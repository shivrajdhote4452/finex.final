/**
 * Centralized Typed API Client for FinEx Frontend.
 * 
 * Task: CH-06 (Connect React to FastAPI Backend)
 * Conforms to the FinEx OpenAPI contract and response envelope specification.
 */

export type LessonStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface LearningLessonSummary {
  id: string;
  module_id: string;
  title: string;
  summary: string;
  estimated_minutes: number;
  status: LessonStatus;
  locked: boolean;
  unlock_requires_lesson_id: string | null;
  quiz_best_score_pct: number | null;
  quiz_attempts: number;
}

export interface LearningModule {
  id: string;
  title: string;
  description: string;
  order: number;
  lessons: LearningLessonSummary[];
}

export interface LearningPathResponse {
  curriculum_version: string;
  modules: LearningModule[];
  completed_count: number;
  total_count: number;
  progress_pct: number;
  next_recommended_lesson_id: string | null;
}

export interface LearningQuizQuestion {
  question: string;
  options: string[];
}

export interface LearningLessonDetail {
  id: string;
  module_id: string;
  title: string;
  summary: string;
  body: string;
  estimated_minutes: number;
  status: LessonStatus;
  locked: boolean;
  unlock_requires_lesson_id: string | null;
  quiz_best_score_pct: number | null;
  quiz_attempts: number;
  quiz: LearningQuizQuestion[];
}

export interface QuizQuestionResult {
  question_index: number;
  correct: boolean;
  explanation: string;
}

export interface QuizSubmissionResponse {
  lesson_id: string;
  score_pct: number;
  passed: boolean;
  status: LessonStatus;
  locked: boolean;
  unlock_requires_lesson_id: string | null;
  quiz_best_score_pct: number | null;
  quiz_attempts: number;
  results: QuizQuestionResult[];
}

export type AnalyticsDataStatus = 'COMPLETE' | 'NO_TRADES' | 'NO_CLOSED_POSITIONS';

export interface MostTradedItem {
  symbol: string;
  order_count: number;
  total_quantity: number;
  total_value: number;
}

export interface TradingAnalyticsDataQuality {
  unmatched_sell_quantity_by_symbol: Record<string, number>;
}

export type CoachUnderlying = 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY';
export type CoachView = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type CoachRiskAppetite = 'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE';
export type CoachExpiryPreference = 'NEAREST' | 'NEXT';
export type CoachStatus = 'OK' | 'NEUTRAL_NO_TRADE' | 'BUDGET_TOO_LOW' | 'CHAIN_UNAVAILABLE';

export interface OptionsCoachRequest {
  underlying: CoachUnderlying;
  view: CoachView;
  risk_appetite: CoachRiskAppetite;
  max_loss_budget_inr: number;
  expiry_preference: CoachExpiryPreference;
}

export interface CoachLeg {
  action: 'BUY' | 'SELL';
  option_type: 'CE' | 'PE';
  strike: number;
  expiry: string;
  premium: number;
  lot_size: number;
  delta: number | null;
  theta: number | null;
  vega: number | null;
  gamma: number | null;
}

export interface PayoffPoint {
  move_pct: number;
  underlying_price: number;
  pnl_inr: number;
}

export interface OptionsCoachResponse {
  status: CoachStatus;
  underlying: string;
  spot_price: number | null;
  strategy_name: string | null;
  lots: number;
  legs: CoachLeg[];
  net_premium_per_lot_inr: number | null;
  max_loss_inr: number | null;
  max_gain_inr: number | null;
  minimum_required_inr: number | null;
  breakevens: number[];
  payoff_table: PayoffPoint[];
  explanation: string;
  learning_suggestion: string | null;
  data_label: string;
  disclaimer: string;
}

export interface AllocationHistoryPoint {
  date: string;
  cash_weight_pct: number;
  equity_weight_pct: number;
  total_value: number;
}

export interface TradingAnalyticsReport {
  data_status: AnalyticsDataStatus;
  realised_pnl_total: number | null;
  unrealised_pnl: number | null;
  closed_lots_count: number;
  win_count: number;
  loss_count: number;
  breakeven_count: number;
  win_rate_pct: number | null;
  avg_holding_days: number | null;
  quantity_weighted_avg_holding_days: number | null;
  most_traded: MostTradedItem[];
  filled_orders_count: number;
  first_trade_at: string | null;
  last_trade_at: string | null;
  allocation_history: AllocationHistoryPoint[] | null;
  allocation_history_note: string;
  data_quality: TradingAnalyticsDataQuality;
  disclaimer: string;
}

export type JournalStrategyType =
  | 'LEARNING'
  | 'DIVERSIFICATION'
  | 'CHART_PRACTICE'
  | 'SIMULATION'
  | 'OTHER';

export interface TradeJournalEntry {
  id: string;
  order_id: string;
  thesis: string | null;
  strategy_type: JournalStrategyType | null;
  confidence_level: number | null;
  pre_trade_notes: string | null;
  reflection: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TradeJournalUpsertPayload {
  thesis?: string | null;
  strategy_type?: JournalStrategyType | null;
  confidence_level?: number | null;
  pre_trade_notes?: string | null;
  reflection?: string | null;
}

export interface TradeJournalListResponse {
  items: TradeJournalEntry[];
  total: number;
  limit: number;
  offset: number;
}

export type QuoteTrustLabel =
  | 'LIVE'
  | 'CACHED'
  | 'HISTORICAL_REPLAY'
  | 'END_OF_DAY'
  | 'UNAVAILABLE';

export type PortfolioDataStatus = 'COMPLETE' | 'EMPTY' | 'PARTIAL_UNAVAILABLE';

export type RiskAlignmentStatus = 'ALIGNED' | 'REVIEW' | 'NO_ASSESSMENT' | 'UNAVAILABLE';

export interface QuoteMetadataItem {
  source: string | null;
  observed_at: string | null;
  sector: string | null;
  trust_label: QuoteTrustLabel;
}

export interface SectorExposureItem {
  sector: string;
  market_value: number;
  weight_pct: number;
  securities_count: number;
}

export interface ContributorItem {
  symbol: string;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  contribution_weight_pct: number;
}

export interface ScenarioShockResult {
  scenario_name: string;
  target_sector: string;
  shock_pct: number;
  baseline_portfolio_value: number;
  estimated_rupee_impact: number;
  post_shock_portfolio_value: number;
  is_hypothetical: boolean;
  disclaimer: string;
}

export interface RiskAlignmentResult {
  risk_band: string | null;
  status: RiskAlignmentStatus;
  reasons: string[];
}

export interface PortfolioIntelligenceReport {
  snapshot_date: string;
  generated_at: string;
  data_status: PortfolioDataStatus;
  active_positions_count: number;
  priced_positions_count: number;
  unpriced_symbols: string[];
  quote_metadata: Record<string, QuoteMetadataItem>;
  total_portfolio_value: number | null;
  cash_balance: number;
  equity_market_value: number | null;
  cash_weight_pct: number | null;
  equity_weight_pct: number | null;
  sector_exposures: SectorExposureItem[] | null;
  sector_data_complete: boolean;
  hhi_concentration_score: number | null;
  top_holding_symbol: string | null;
  top_holding_pct: number | null;
  top_3_concentration_pct: number | null;
  diversification_score: number | null;
  top_contributors: ContributorItem[];
  top_detractors: ContributorItem[];
  scenario_shock_15pct_it: ScenarioShockResult | null;
  risk_alignment: RiskAlignmentResult | null;
  is_complete: boolean;
  missing_data_fields: string[];
  statutory_disclaimer: string;
}

export const getApiBaseUrl = (): string => {
  const envUrl = (
    (import.meta as any).env?.VITE_API_BASE_URL ||
    (import.meta as any).env?.VITE_API_URL ||
    ''
  ).trim().replace(/\/+$/, '');

  // When running locally in browser (localhost / 127.0.0.1), use Vite proxy /api/v1
  // unless VITE_API_BASE_URL explicitly points to localhost. This prevents remote cloud
  // deployment URLs (e.g. Render) in web/.env from bypassing local backend Angel One feeds.
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    if (envUrl && (envUrl.includes('localhost') || envUrl.includes('127.0.0.1'))) {
      return envUrl.endsWith('/api/v1') ? envUrl : `${envUrl}/api/v1`;
    }
    return '/api/v1';
  }

  if (!envUrl) return '/api/v1';
  if (envUrl.endsWith('/api/v1')) return envUrl;
  return `${envUrl}/api/v1`;
};
const API_BASE_URL = getApiBaseUrl();

export const getWebSocketBaseUrl = (): string => {
  const envUrl = (
    (import.meta as any).env?.VITE_API_BASE_URL ||
    (import.meta as any).env?.VITE_API_URL ||
    ''
  ).trim().replace(/\/+$/, '');

  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    if (envUrl && (envUrl.includes('localhost') || envUrl.includes('127.0.0.1'))) {
      try {
        const parsed = new URL(envUrl);
        return `${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}/api/v1`;
      } catch {}
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.port === '3000' ? `${window.location.hostname}:8000` : window.location.host;
    return `${proto}//${host}/api/v1`;
  }

  if (envUrl && envUrl.startsWith('http')) {
    try {
      const parsed = new URL(envUrl);
      return `${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}/api/v1`;
    } catch {}
  }

  return 'wss://finex-final.onrender.com/api/v1';
};

export interface ApiResponseEnvelope<T> {
  success: boolean;
  data: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  correlation_id?: string;
  timestamp?: string;
}

export interface OptionGreeks {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho: number;
}

export interface OptionContractData {
  contract_symbol: string;
  underlying: string;
  option_type: 'CE' | 'PE';
  strike: number;
  expiry: string;
  days_to_expiry: number;
  ltp: number;
  change?: number | null;
  change_pct?: number | null;
  open_interest?: number | null;
  oi_change?: number | null;
  volume?: number | null;
  implied_volatility?: number | null;
  greeks: OptionGreeks;
  is_itm: boolean;
  breakeven: number;
  max_loss: number;
  lot_size: number;
  total_lot_cost: number;
  is_model_estimated?: boolean;
}

export interface StrikeRowData {
  strike_price: number;
  call: OptionContractData;
  put: OptionContractData;
}

export interface OptionChainData {
  underlying: string;
  spot_price: number;
  atm_strike: number;
  lot_size: number;
  expiries: string[];
  selected_expiry: string;
  days_to_expiry: number;
  pcr?: number | null;
  max_pain?: number | null;
  total_call_oi?: number | null;
  total_put_oi?: number | null;
  strikes: StrikeRowData[];
  strike_step?: number;
  source: string;
  chain_type?: string;
  observed_at: string;
  evidence_hash: string;
  served_from_cache: boolean;
  is_delayed: boolean;
  disclaimer: string;
}

export interface OptionPositionItem {
  contract_symbol: string;
  underlying: string;
  option_type: 'CE' | 'PE';
  strike: number;
  expiry: string;
  days_to_expiry: number;
  lots: number;
  lot_size: number;
  total_quantity: number;
  average_premium: number;
  current_premium: number;
  total_cost_basis: number;
  current_market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  is_itm: boolean;
  breakeven: number;
  max_loss: number;
  underlying_spot: number;
}

export interface AdminUserItem {
  id: string;
  email: string;
  display_name?: string | null;
  full_name?: string | null;
  country?: string;
  is_active: boolean;
  email_verified: boolean;
  onboarding_completed: boolean;
  risk_band?: string | null;
  experience_level?: string | null;
  created_at?: string | null;
}

export interface AdminUsersResponse {
  users: AdminUserItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AdminOrderItem {
  id: string;
  user_id: string;
  user_email?: string | null;
  symbol: string;
  side: string;
  order_type: string;
  quantity: number;
  limit_price?: number | null;
  fill_price?: number | null;
  fee: number;
  status: string;
  rejection_reason?: string | null;
  created_at?: string | null;
}

export interface AdminOrdersResponse {
  orders: AdminOrderItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  overall_total?: number;
  status_counts?: Record<string, number>;
  scope_notice?: string;
}

export interface AdminOverviewResponse {
  total_users: number;
  verified_users: number;
  unverified_users: number;
  onboarding_completed_users: number;
  total_orders: number;
  orders_by_status: Record<string, number>;
  recent_rejected_orders: AdminOrderItem[];
  recent_orders?: AdminOrderItem[];
  orders_scope_notice?: string;
}

export interface AdminSystemHealthResponse {
  backend: {
    status: string;
    app: string;
    environment: string;
    version: string;
  };
  database: {
    status: string;
    message?: string;
    error?: string;
    details?: any;
  };
  market_data: {
    mode: string;
    allow_fixtures: boolean;
    enable_demo_simulation: boolean;
  };
  angel_one: {
    is_configured: boolean;
    missing_fields?: string[];
    has_api_key?: boolean;
    has_client_id?: boolean;
    has_mpin?: boolean;
    has_totp_secret?: boolean;
    smartapi_library_available?: boolean;
    is_circuit_open?: boolean;
    has_active_session?: boolean;
    error?: string;
    status?: string;
    verification_note?: string;
  };
  email: {
    is_configured: boolean;
    host: string;
    port?: number | null;
    use_tls?: boolean | null;
    from_email: string;
    verification_note?: string;
  };
}

export interface AdminMeResponse {
  user_id: string;
  email: string;
  display_name: string;
  role: string;
  is_active: boolean;
  email_verified: boolean;
}

export interface AdminErrorItem {
  id: string;
  correlation_id?: string | null;
  endpoint: string;
  method: string;
  status_code: number;
  error_type: string;
  category: string;
  feature_area: string;
  sanitized_message: string;
  user_id?: string | null;
  created_at?: string | null;
}

export interface AdminErrorsResponse {
  errors: AdminErrorItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  scope_notice?: string;
}

export interface AdminErrorSummaryResponse {
  total_errors: number;
  server_errors_5xx: number;
  client_errors_4xx: number;
  last_24h_errors: number;
  errors_by_category: Record<string, number>;
  errors_by_feature: Record<string, number>;
  scope_notice?: string;
}

class ApiError extends Error {
  code: string;
  status: number;
  details?: any;

  constructor(message: string, status: number, code: string = 'API_ERROR', details?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

class ApiClient {
  private token: string | null = null;
  private adminToken: string | null = null;

  private authStateListeners: Set<(isAuthenticated: boolean) => void> = new Set();
  private adminAuthStateListeners: Set<(isAdminAuthenticated: boolean) => void> = new Set();

  constructor() {
    if (typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('finex_access_token');
      this.adminToken = localStorage.getItem('finex_admin_access_token');
    }
  }

  public onAuthStateChange(listener: (isAuthenticated: boolean) => void): () => void {
    this.authStateListeners.add(listener);
    listener(this.isAuthenticated());
    return () => {
      this.authStateListeners.delete(listener);
    };
  }

  private notifyAuthStateListeners(): void {
    const isAuth = this.isAuthenticated();
    for (const listener of this.authStateListeners) {
      try {
        listener(isAuth);
      } catch (err) {
        console.error('Error in auth state listener', err);
      }
    }
  }

  public onAdminAuthStateChange(listener: (isAdminAuthenticated: boolean) => void): () => void {
    this.adminAuthStateListeners.add(listener);
    listener(this.isAdminAuthenticated());
    return () => {
      this.adminAuthStateListeners.delete(listener);
    };
  }

  private notifyAdminAuthStateListeners(): void {
    const isAuth = this.isAdminAuthenticated();
    for (const listener of this.adminAuthStateListeners) {
      try {
        listener(isAuth);
      } catch (err) {
        console.error('Error in admin auth state listener', err);
      }
    }
  }

  public isTokenExpired(token?: string | null): boolean {
    const t = token ?? this.token ?? (typeof localStorage !== 'undefined' ? localStorage.getItem('finex_access_token') : null);
    if (!t) return true;
    try {
      const parts = t.split('.');
      if (parts.length !== 3) return true;
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      const json = JSON.parse(atob(base64));
      if (typeof json.exp === 'number') {
        // Expired if current time in seconds is >= exp (with 30s grace window)
        return Date.now() / 1000 >= json.exp - 30;
      }
      // Fail closed when token lacks a numeric expiry claim
      return true;
    } catch {
      return true;
    }
  }

  public getTokenPayload(): any | null {
    const t = this.getToken();
    if (!t) return null;
    try {
      const parts = t.split('.');
      if (parts.length !== 3) return null;
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      return JSON.parse(atob(base64));
    } catch {
      return null;
    }
  }

  public setToken(token: string | null): void {
    const prev = this.token;
    this.token = token;
    if (typeof localStorage !== 'undefined') {
      if (token) {
        localStorage.setItem('finex_access_token', token);
      } else {
        localStorage.removeItem('finex_access_token');
        try {
          localStorage.removeItem('finex_active_tab');
        } catch {}
      }
    }
    if (prev !== token) {
      this.notifyAuthStateListeners();
    }
  }

  public getToken(): string | null {
    if (!this.token && typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('finex_access_token');
    }
    if (this.token && this.isTokenExpired(this.token)) {
      this.token = null;
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('finex_access_token');
      }
    }
    return this.token;
  }

  public isAuthenticated(): boolean {
    const t = this.getToken();
    return Boolean(t && !this.isTokenExpired(t));
  }

  public setAdminToken(token: string | null): void {
    const prev = this.adminToken;
    this.adminToken = token;
    if (typeof localStorage !== 'undefined') {
      if (token) {
        localStorage.setItem('finex_admin_access_token', token);
      } else {
        localStorage.removeItem('finex_admin_access_token');
      }
    }
    if (prev !== token) {
      this.notifyAdminAuthStateListeners();
    }
  }

  public getAdminToken(): string | null {
    if (!this.adminToken && typeof localStorage !== 'undefined') {
      this.adminToken = localStorage.getItem('finex_admin_access_token');
    }
    if (this.adminToken && this.isTokenExpired(this.adminToken)) {
      this.adminToken = null;
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('finex_admin_access_token');
      }
    }
    return this.adminToken;
  }

  public isAdminAuthenticated(): boolean {
    const t = this.getAdminToken();
    return Boolean(t && !this.isTokenExpired(t));
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit & { timeoutMs?: number } = {}
  ): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Correlation-ID': `web-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      ...(options.headers as Record<string, string>),
    };

    const isAdminEndpoint = endpoint.startsWith('/admin') || endpoint === '/auth/admin-google';
    const activeToken = isAdminEndpoint ? this.getAdminToken() : this.getToken();

    if (activeToken && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${activeToken}`;
    }

    const controller = new AbortController();
    const defaultTimeout = (
      endpoint.includes('/auth/') || endpoint.includes('/users/') || endpoint.includes('/paper-trading/')
        ? 30000 // 30s to comfortably tolerate Render cold starts on auth & accounts
        : endpoint.includes('/market/') || endpoint.includes('/ai/')
          ? 20000
          : 12000
    );
    const timeoutMs = options.timeoutMs ?? defaultTimeout;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
        signal: options.signal || controller.signal,
      });
    } catch (fetchErr: any) {
      if (fetchErr.name === 'AbortError') {
        throw new ApiError('Request timed out while connecting to FinEx server. The server may be waking up.', 408, 'TIMEOUT');
      }
      throw new ApiError(fetchErr.message || 'Network error connecting to FinEx server.', 0, 'NETWORK_ERROR');
    } finally {
      clearTimeout(timeoutId);
    }

    // Handle 401 Unauthorized globally for protected routes with complete session isolation
    if (response.status === 401) {
      if (!endpoint.includes('/auth/')) {
        if (isAdminEndpoint) {
          this.setAdminToken(null);
          throw new ApiError('Admin authorization required or session expired', 401, 'UNAUTHORIZED');
        } else {
          this.setToken(null);
          throw new ApiError('Authentication required or session expired', 401, 'UNAUTHORIZED');
        }
      }
    }

    let payload: any;
    try {
      payload = await response.json();
    } catch {
      if (!response.ok) {
        throw new ApiError(`HTTP ${response.status}: ${response.statusText}`, response.status);
      }
      return {} as T;
    }

    if (!response.ok || (payload && payload.success === false)) {
      let detailMsg: string | null = null;
      if (typeof payload?.detail === 'string') {
        detailMsg = payload.detail;
      } else if (Array.isArray(payload?.detail)) {
        detailMsg = payload.detail
          .map((d: any) => (typeof d === 'string' ? d : d?.msg || d?.message || JSON.stringify(d)))
          .join('; ');
      }

      const errMsg =
        payload?.error?.message ||
        detailMsg ||
        (typeof payload?.error === 'string' ? payload.error : null) ||
        payload?.message ||
        `Request failed with status ${response.status}`;
      const errCode = payload?.error?.code || payload?.code || `HTTP_${response.status}`;
      throw new ApiError(errMsg, response.status, errCode, payload?.error?.details || payload?.details);
    }

    return (payload && 'data' in payload ? payload.data : payload) as T;
  }

  // --- Auth & User Profile ---
  public auth = {
    googleLogin: async (idToken: string) => {
      const res = await this.request<{
        access_token: string;
        token_type: string;
        expires_in: number;
        user_id: string;
        email: string;
        name: string;
      }>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ id_token: idToken }),
      });
      this.setToken(res.access_token);
      return res;
    },

    signup: async (email: string, password: string, name?: string) => {
      return this.request<{
        created: boolean;
        user_id: string;
        email: string;
        message: string;
        delivery_status?: string;
      }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, name: name || 'Investor' }),
      });
    },

    verifyEmail: async (token: string) => {
      return this.request<{
        verified: boolean;
        email: string;
        message: string;
      }>('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
    },

    login: async (email: string, password: string) => {
      const res = await this.request<{
        access_token: string;
        token_type: string;
        expires_in: number;
        user_id: string;
        email: string;
        name: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      this.setToken(res.access_token);
      return res;
    },

    forgotPassword: async (email: string) => {
      return this.request<{
        sent: boolean;
        message: string;
      }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    resetPassword: async (token: string, newPassword: string) => {
      return this.request<{
        reset: boolean;
        message: string;
      }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, new_password: newPassword }),
      });
    },

    resendVerification: async (email: string, password?: string) => {
      return this.request<{
        sent: boolean;
        message: string;
      }>('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify(password ? { email, password } : { email }),
      });
    },

    setPassword: async (newPassword: string, currentPassword?: string) => {
      return this.request<{
        success: boolean;
        message: string;
      }>('/auth/set-password', {
        method: 'POST',
        body: JSON.stringify({
          new_password: newPassword,
          current_password: currentPassword || undefined,
        }),
      });
    },

    getMe: async () => {
      return this.request<{
        user_id: string;
        email: string;
        full_name: string;
        display_name: string;
        experience_level: string;
        country: string;
        onboarding_completed: boolean;
        risk_band: string;
        composite_score: number;
        verified_identity: boolean;
        is_owner?: boolean;
        has_password?: boolean;
        has_google?: boolean;
        email_verified?: boolean;
      }>('/users/me');
    },

    recordConsent: async (consentVersion: string = 'v1.0') => {
      return this.request<{
        user_id: string;
        consent_version: string;
        terms_accepted: boolean;
        privacy_accepted: boolean;
        educational_disclaimer_accepted: boolean;
        status: string;
      }>('/users/consent', {
        method: 'POST',
        body: JSON.stringify({
          consent_version: consentVersion,
          terms_accepted: true,
          privacy_accepted: true,
          educational_disclaimer_accepted: true,
        }),
      });
    },

    logout: async () => {
      try {
        const token = this.getToken();
        if (token) {
          await this.request('/auth/revoke', {
            method: 'POST',
            body: JSON.stringify({ token }),
          });
        }
      } catch {
        // ignore logout errors
      } finally {
        this.setToken(null);
      }
    },
  };

  // --- Risk Profile Questionnaire ---
  public risk = {
    getQuestions: async () => {
      return this.request<any>('/risk/questions');
    },

    submitAssessment: async (submission: {
      questionnaire_version?: string;
      horizon_category: string;
      answers: Array<{
        question_id: string;
        option_id: string;
        score?: number;
      }>;
      investor_horizon?: string;
      risk_tolerance?: string;
      liquidity_need?: string;
      financial_literacy?: string;
    }) => {
      return this.request<{
        composite_score: number;
        risk_band: string;
        willingness_score?: number;
        capacity_score?: number;
        horizon_factor?: number;
        factors?: Array<{
          name: string;
          value?: string;
          score?: number;
          band?: string;
          impact?: string;
        }>;
        explanation?: string;
        citation?: string;
        disclaimer?: string;
        score?: number;
        summary?: string;
        suggested_allocation?: Record<string, number>;
      }>('/risk/assessments', {
        method: 'POST',
        body: JSON.stringify({
          questionnaire_version: submission.questionnaire_version || 'v1.0',
          ...submission,
        }),
      });
    },

    getMyAssessment: async () => {
      return this.request<any>('/risk/assessments/me');
    },
  };

  // --- Market Data ---
  public market = {
    getInstruments: async () => {
      return this.request<{
        instruments: Array<{
          symbol: string;
          provider_symbol: string;
          canonical_id: string;
          name: string;
          sector: string;
          exchange: string;
          currency: string;
        }>;
        total: number;
      }>('/market/instruments');
    },

    getQuote: async (symbol: string) => {
      return this.request<{
        canonical_id: string;
        symbol: string;
        price: string | number;
        currency: string;
        observed_at: string;
        ingested_at: string;
        source: string;
        served_from_cache: boolean;
        is_delayed: boolean;
        is_stale: boolean;
        data_status: string;
      }>(`/market/quotes/${encodeURIComponent(symbol)}`);
    },

    getQuotesBatch: async (symbols?: string[]) => {
      const q = symbols && symbols.length > 0 ? `?symbols=${encodeURIComponent(symbols.join(','))}` : '';
      return this.request<{
        quotes: Record<
          string,
          {
            canonical_id: string;
            symbol: string;
            price: string | number;
            change?: number;
            change_pct?: number;
            currency: string;
            observed_at: string;
            ingested_at: string;
            source: string;
            served_from_cache: boolean;
            is_delayed: boolean;
            is_stale: boolean;
            data_status: string;
          }
        >;
        unavailable: string[];
        count: number;
        market_open: boolean;
      }>(`/market/quotes/batch${q}`);
    },

    getIndices: async (options?: { category?: string; tier?: number }) => {
      const q = new URLSearchParams();
      if (options?.category) q.set('category', options.category);
      if (options?.tier) q.set('tier', String(options.tier));
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return this.request<{
        indices: Array<{
          symbol: string;
          canonical_id: string;
          display_name: string;
          exchange: string;
          angel_token: string;
          yfinance_ticker: string;
          category: string;
          tier: string;
          description: string;
          currency: string;
          price?: number | null;
          open_price?: number | null;
          high_price?: number | null;
          low_price?: number | null;
          close_price?: number | null;
          change?: number | null;
          change_pct?: number | null;
          is_positive?: boolean;
          observed_at?: string | null;
          source?: string;
          source_evidence?: string | null;
          is_delayed?: boolean;
          is_stale?: boolean;
          data_status?: string;
          served_from_cache?: boolean;
        }>;
        count: number;
      }>(`/market/indices${queryStr}`);
    },

    getIndexQuote: async (symbol: string) => {
      return this.request<{
        canonical_id: string;
        symbol: string;
        display_name: string;
        category: string;
        tier: string;
        ltp: number;
        price: number;
        currency: string;
        observed_at: string;
        ingested_at: string;
        source: string;
        served_from_cache: boolean;
        freshness: string;
        is_delayed: boolean;
        is_stale: boolean;
        data_status: string;
      }>(`/market/indices/${encodeURIComponent(symbol)}/quote`);
    },

    getIndexHistory: async (
      symbol: string,
      options?: { interval?: string; days?: number; start_date?: string; end_date?: string; range?: string }
    ) => {
      const q = new URLSearchParams();
      if (options?.interval) q.set('interval', options.interval);
      if (options?.days) q.set('days', String(options.days));
      if (options?.start_date) q.set('start_date', options.start_date);
      if (options?.end_date) q.set('end_date', options.end_date);
      if (options?.range) q.set('range', options.range);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return this.request<{
        symbol: string;
        canonical_id: string;
        display_name: string;
        category: string;
        tier: string;
        source: string;
        freshness: string;
        served_from_cache: boolean;
        candles: Array<{
          time: number;
          date: string;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        bars: Array<{
          time: number;
          date: string;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
        }>;
        count: number;
        interval: string;
        start_date: string;
        end_date: string;
      }>(`/market/indices/${encodeURIComponent(symbol)}/history${queryStr}`);
    },

    getHistory: async (
      symbol: string,
      optionsOrStartDate?: string | { interval?: string; start_date?: string; end_date?: string; range?: string; as_of?: string },
      endDate?: string
    ) => {
      const q = new URLSearchParams();
      if (typeof optionsOrStartDate === 'string') {
        if (optionsOrStartDate) q.set('start_date', optionsOrStartDate);
        if (endDate) q.set('end_date', endDate);
      } else if (optionsOrStartDate && typeof optionsOrStartDate === 'object') {
        if (optionsOrStartDate.interval) q.set('interval', optionsOrStartDate.interval);
        if (optionsOrStartDate.start_date) q.set('start_date', optionsOrStartDate.start_date);
        if (optionsOrStartDate.end_date) q.set('end_date', optionsOrStartDate.end_date);
        if (optionsOrStartDate.range) q.set('range', optionsOrStartDate.range);
        if (optionsOrStartDate.as_of) q.set('as_of', optionsOrStartDate.as_of);
        if ((optionsOrStartDate as any).days) q.set('days', String((optionsOrStartDate as any).days));
      }
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return this.request<{
        symbol: string;
        exchange?: string;
        currency?: string;
        interval?: string;
        data_mode?: string;
        as_of?: string | null;
        total_bars?: number;
        bars: Array<{
          date: string;
          time?: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume: number;
          currency?: string;
          observation_time?: string;
        }>;
      }>(`/market/history/${encodeURIComponent(symbol)}${queryStr}`);
    },

    getMode: async () => {
      return this.request<{
        mode: string;
        alpaca_configured: boolean;
        alpaca_feed: string;
        replay_active: boolean;
        simulated_clock: string | null;
        lag_days: number;
        currency: string;
      }>('/market/mode');
    },

    getIndicators: async (
      symbol: string,
      indicator: string,
      params?: Record<string, any>
    ) => {
      const q = new URLSearchParams({ indicator });
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== null) q.append(k, String(v));
        });
      }
      return this.request<{
        symbol: string;
        indicator: string;
        period?: number;
        series: Array<any>;
        data_mode: string;
      }>(`/market/indicators/${encodeURIComponent(symbol)}?${q.toString()}`);
    },

    search: async (query: string) => {
      return this.request<{
        query: string;
        results: any[];
        count: number;
      }>(`/market/search?query=${encodeURIComponent(query)}`);
    },

    getOptionUnderlyings: async () => {
      return this.request<{
        underlyings: Array<{
          symbol: string;
          display_name: string;
          category: string;
          lot_size: number;
          strike_step: number;
          spot_price: number | null;
          change: number;
          change_pct: number;
          source: string;
          observed_at: string | null;
        }>;
        count: number;
      }>('/market/options/underlyings');
    },

    getOptionChain: async (underlying: string, expiry?: string) => {
      const q = expiry ? `?expiry=${encodeURIComponent(expiry)}` : '';
      return this.request<OptionChainData>(`/market/options/chain/${encodeURIComponent(underlying)}${q}`);
    },
  };

  // --- Paper Trading Engine ---
  public backtester = {
    run: async (payload: {
      symbol: string;
      strategy: 'EMA_CROSSOVER' | 'RSI_MEAN_REVERSION';
      initial_capital: number;
      days?: number;
      fast_period?: number;
      slow_period?: number;
      rsi_period?: number;
      oversold?: number;
      overbought?: number;
    }) => {
      return this.request<{
        symbol: string;
        strategy: string;
        initial_capital: number;
        final_equity: number;
        total_return_pct: number;
        net_pnl: number;
        total_trades: number;
        win_rate_pct: number;
        max_drawdown_pct: number;
        sharpe_ratio: number;
        profit_factor: number;
        trades: Array<{
          entry_timestamp: string;
          exit_timestamp: string;
          entry_price: number;
          exit_price: number;
          quantity: number;
          pnl: number;
        }>;
        equity_curve: Array<{
          timestamp: string;
          equity: number;
          drawdown_pct: number;
        }>;
      }>('/backtester/run', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };

  public learning = {
    getPath: async () => {
      return this.request<LearningPathResponse>('/learning/path');
    },
    getLesson: async (lessonId: string) => {
      return this.request<LearningLessonDetail>(`/learning/lessons/${encodeURIComponent(lessonId)}`);
    },
    startLesson: async (lessonId: string) => {
      return this.request<{ lesson_id: string; status: LessonStatus }>(
        `/learning/lessons/${encodeURIComponent(lessonId)}/start`,
        { method: 'POST' },
      );
    },
    submitQuiz: async (lessonId: string, answers: number[]) => {
      return this.request<QuizSubmissionResponse>(`/learning/lessons/${encodeURIComponent(lessonId)}/quiz`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
    },
  };

  public paperTradingAnalytics = {
    getReport: async () => {
      return this.request<TradingAnalyticsReport>('/paper-trading/analytics');
    },
  };

  public optionsCoach = {
    getPlan: async (payload: OptionsCoachRequest) => {
      return this.request<OptionsCoachResponse>('/options/coach', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };

  public journal = {
    listEntries: async (limit = 50, offset = 0) => {
      return this.request<TradeJournalListResponse>(`/journal/entries?limit=${limit}&offset=${offset}`);
    },
    getByOrder: async (orderId: string) => {
      return this.request<TradeJournalEntry>(`/journal/entries/by-order/${encodeURIComponent(orderId)}`);
    },
    upsertByOrder: async (orderId: string, payload: TradeJournalUpsertPayload) => {
      return this.request<TradeJournalEntry>(`/journal/entries/by-order/${encodeURIComponent(orderId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    deleteByOrder: async (orderId: string) => {
      return this.request<{ deleted: boolean; order_id: string }>(
        `/journal/entries/by-order/${encodeURIComponent(orderId)}`,
        { method: 'DELETE' },
      );
    },
  };

  public portfolioIntelligence = {
    getReport: async () => {
      return this.request<PortfolioIntelligenceReport>('/portfolio-intelligence');
    },
  };

  public portfolioTax = {
    getStatement: async (fy?: string) => {
      const qs = fy && fy !== 'ALL' ? `?fy=${encodeURIComponent(fy)}` : '';
      return this.request<{
        fy: string;
        summary: {
          total_realized_pnl: number;
          stcg_pnl: number;
          ltcg_pnl: number;
          total_unrealized_pnl: number;
          total_turnover: number;
          trade_count: number;
        };
        rows: Array<{
          symbol: string;
          buy_date: string;
          sell_date: string;
          holding_days: number;
          tax_category: 'STCG' | 'LTCG';
          quantity: number;
          buy_price: number;
          sell_price: number;
          realized_pnl: number;
        }>;
      }>(`/portfolio/tax-statement${qs}`);
    },

    exportCsv: async (fy?: string): Promise<Blob> => {
      const qs = fy && fy !== 'ALL' ? `?fy=${encodeURIComponent(fy)}` : '';
      const token = this.getToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${getApiBaseUrl()}/portfolio/tax-statement/export${qs}`, {
        method: 'GET',
        headers,
      });
      if (!res.ok) {
        throw new ApiError(`Failed to export tax statement (${res.status})`, res.status);
      }
      return res.blob();
    },
  };

  public privacy = {
    exportMyData: async (): Promise<Blob> => {
      const token = this.getToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${getApiBaseUrl()}/me/data-export`, {
        method: 'GET',
        headers,
      });
      if (!res.ok) {
        throw new ApiError(`Failed to export data (${res.status})`, res.status);
      }
      return res.blob();
    },

    deleteMyAccount: async (confirm: string) => {
      return this.request<{ deleted: boolean }>('/me/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirm }),
      });
    },
  };

  public paperTrading = {
    getAccount: async () => {
      return this.request<{
        account_id: string;
        currency: string;
        cash_balance: number;
        current_cash: number;
        positions_market_value: number;
        total_cost_basis: number;
        total_equity: number;
        total_portfolio_value: number;
        unrealized_pnl: number;
        reset_count: number;
        disclaimer: string;
        positions: Array<{
          symbol: string;
          quantity: number;
          average_buy_price: number;
          avg_cost: number;
          current_price: number;
          market_value: number;
          cost_basis: number;
          unrealized_pnl: number;
          unrealized_pnl_pct: number;
        }>;
      }>('/paper-trading/account');
    },

    getOrders: async (limit: number = 50) => {
      return this.request<{
        orders: Array<{
          id: string;
          symbol: string;
          order_type: string;
          side: string;
          status: string;
          quantity: number;
          fill_price: number;
          gross_value: number;
          cash_balance_after?: number;
          created_at: string;
          idempotency_key?: string;
        }>;
        total: number;
      }>(`/paper-trading/orders?limit=${limit}`);
    },

    submitOrder: async (
      payload: {
        symbol: string;
        side: 'BUY' | 'SELL';
        order_type: 'MARKET' | 'LIMIT' | 'STOP_LOSS' | 'SIP';
        quantity: number;
        limit_price?: number;
        stop_price?: number;
      },
      idempotencyKey?: string
    ) => {
      const key = idempotencyKey || `ord-key-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      return this.request<{
        order_id: string;
        account_id: string;
        symbol: string;
        side: string;
        status: string;
        quantity: number;
        fill_price: number;
        gross_value: number;
        cash_balance_after: number;
        replayed: boolean;
      }>('/paper-trading/orders', {
        method: 'POST',
        headers: {
          'X-Idempotency-Key': key,
        },
        body: JSON.stringify(payload),
      });
    },

    deposit: async (amount: number) => {
      return this.request<{
        account_id: string;
        deposited: number;
        cash_balance: number;
        current_cash: number;
        entry: any;
      }>('/paper-trading/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
    },

    resetAccount: async () => {
      return this.request('/paper-trading/reset', {
        method: 'POST',
        body: JSON.stringify({ confirm_reset: true }),
      });
    },

    submitOptionOrder: async (
      payload: {
        underlying: string;
        contract_symbol: string;
        option_type: 'CE' | 'PE';
        strike: number;
        expiry: string;
        side: 'BUY';
        lots: number;
        lot_size?: number;
        limit_premium?: number;
        risk_acknowledged: boolean;
      },
      idempotencyKey?: string
    ) => {
      const key = idempotencyKey || `opt-key-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      return this.request<{
        order_id: string;
        account_id: string;
        contract_symbol: string;
        underlying: string;
        option_type: string;
        strike: number;
        expiry: string;
        days_to_expiry: number;
        side: string;
        lots: number;
        lot_size: number;
        total_quantity: number;
        fill_premium: number;
        total_premium_paid: number;
        max_loss: number;
        breakeven: number;
        status: string;
        rejection_reason?: string;
        cash_balance_after: number;
        executed_at: string;
        risk_line: string;
        disclaimer: string;
        replayed: boolean;
      }>('/paper-trading/options/orders', {
        method: 'POST',
        headers: {
          'X-Idempotency-Key': key,
        },
        body: JSON.stringify(payload),
      });
    },

    getOptionPositions: async () => {
      return this.request<{
        positions: OptionPositionItem[];
        total: number;
      }>('/paper-trading/options/positions');
    },

    settleOptions: async (spotPrices?: Record<string, number>) => {
      return this.request<{
        settlements: Array<any>;
        count: number;
      }>('/paper-trading/options/settle', {
        method: 'POST',
        body: JSON.stringify({ spot_prices: spotPrices || null }),
      });
    },
  };

  // --- Spending & CSV Ingestion ---
  public spending = {
    getTransactions: async (params?: { category?: string; yearMonth?: string }) => {
      const q = new URLSearchParams();
      if (params?.category) q.set('category', params.category);
      if (params?.yearMonth) q.set('year_month', params.yearMonth);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return this.request<{
        total: number;
        transactions: Array<{
          id: string;
          transaction_date: string;
          amount: number;
          transaction_type: string;
          masked_description: string;
          category_id: string;
          categorization_method: string;
          confidence_score: number;
          is_reviewed: boolean;
        }>;
      }>(`/spending/transactions${queryStr}`);
    },

    getSummary: async (yearMonth?: string) => {
      const q = yearMonth ? `?year_month=${encodeURIComponent(yearMonth)}` : '';
      return this.request<{
        user_id: string;
        year_month: string;
        total_debit: number;
        total_credit: number;
        net_savings: number;
        savings_rate_pct: number;
        transaction_count: number;
        category_breakdown: Record<string, number>;
      }>(`/spending/summary${q}`);
    },

    previewCsv: async (fileName: string, csvContent: string) => {
      return this.request<{
        preview_id: string;
        file_name: string;
        total_rows: number;
        valid_count: number;
        duplicate_count: number;
        invalid_count: number;
        valid_rows: any[];
        invalid_rows: any[];
        status: string;
      }>('/spending/upload/preview', {
        method: 'POST',
        body: JSON.stringify({ file_name: fileName, csv_content: csvContent }),
      });
    },

    commitCsv: async (previewId: string, acceptedIndices?: number[]) => {
      return this.request<{
        upload_id: string;
        accepted_count: number;
        quarantined_count: number;
        status: string;
        replayed: boolean;
      }>('/spending/upload/commit', {
        method: 'POST',
        body: JSON.stringify({ preview_id: previewId, accepted_indices: acceptedIndices }),
      });
    },

    addManual: async (item: {
      transaction_date: string;
      amount: number;
      description: string;
      transaction_type?: string;
      category_id?: string;
    }) => {
      return this.request<any>('/spending/manual', {
        method: 'POST',
        body: JSON.stringify(item),
      });
    },
  };

  // --- Goals ---
  public goals = {
    listGoals: async () => {
      return this.request<{
        goals: Array<{
          id: string;
          name: string;
          category: string;
          target_amount: number;
          current_amount: number;
          target_date: string;
          monthly_sip_amount: number;
          progress_pct: number;
          status: string;
        }>;
      }>('/goals');
    },

    createGoal: async (goal: {
      name: string;
      category: string;
      target_amount: number;
      initial_amount: number;
      target_date: string;
      monthly_contribution: number;
    }) => {
      return this.request<any>('/goals', {
        method: 'POST',
        body: JSON.stringify(goal),
      });
    },

    addContribution: async (goalId: string, amount: number) => {
      return this.request<any>(`/goals/${encodeURIComponent(goalId)}/contributions`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
    },
  };

  // --- Alerts & Notifications ---
  public alerts = {
    getRules: async () => {
      return this.request<{
        rules: Array<{
          id: string;
          user_id: string;
          rule_type: string;
          symbol: string | null;
          comparison_operator: string;
          threshold_value: number;
          threshold_unit: string;
          cooldown_minutes: number;
          is_active: boolean;
          last_triggered_at?: string | null;
          created_at?: string | null;
        }>;
        total: number;
      }>('/alerts/rules');
    },

    createRule: async (payload: {
      rule_type: 'PRICE_ABOVE' | 'PRICE_BELOW' | 'RISK_MISMATCH' | 'STALE_DATA' | 'ORDER_EVENTS';
      symbol?: string;
      comparison_operator: '>=' | '<=' | '>' | '<';
      threshold_value: number;
      threshold_unit?: string;
      cooldown_minutes?: number;
    }) => {
      return this.request<any>('/alerts/rules', {
        method: 'POST',
        body: JSON.stringify({
          threshold_unit: 'INR',
          cooldown_minutes: 60,
          ...payload,
        }),
      });
    },

    deleteRule: async (ruleId: string) => {
      return this.request<any>(`/alerts/rules/${encodeURIComponent(ruleId)}`, {
        method: 'DELETE',
      });
    },

    evaluateRules: async () => {
      return this.request<any>('/alerts/evaluate', {
        method: 'POST',
      });
    },

    getNotifications: async (unreadOnly: boolean = false) => {
      return this.request<{
        notifications: Array<{
          id: string;
          user_id: string;
          category: string;
          title: string;
          body: string;
          is_read: boolean;
          created_at: string;
        }>;
        count: number;
      }>(`/alerts/notifications?unread_only=${unreadOnly}`);
    },

    markRead: async (notifId: string) => {
      return this.request<any>(`/alerts/notifications/${encodeURIComponent(notifId)}/read`, {
        method: 'POST',
      });
    },

    markAllRead: async () => {
      return this.request<any>('/alerts/notifications/read-all', {
        method: 'POST',
      });
    },
  };

  // --- AI RAG Assistant ---
  public ai = {
    getConversations: async () => {
      return this.request<{
        conversations: Array<{
          id: string;
          title: string;
          created_at: string;
          updated_at: string;
        }>;
      }>('/ai/conversations');
    },

    getMessages: async (conversationId: string) => {
      return this.request<{
        conversation_id: string;
        messages: Array<{
          id: string;
          role: 'user' | 'assistant';
          headline?: string;
          content: string;
          citations?: Array<{
            chunk_id: string;
            document_id: string;
            title: string;
            publisher: string;
            section?: string;
            page_number?: number;
            source_url?: string;
            published_date: string;
            excerpt: string;
          }>;
          legal_disclaimer?: string;
          created_at: string;
        }>;
      }>(`/ai/conversations/${encodeURIComponent(conversationId)}/messages`);
    },

    sendMessage: async (conversationId: string, content: string) => {
      return this.request<{
        user_message: any;
        assistant_message: {
          id: string;
          role: 'assistant';
          headline: string;
          content: string;
          citations: Array<{
            chunk_id: string;
            document_id: string;
            title: string;
            publisher: string;
            section?: string;
            page_number?: number;
            source_url?: string;
            published_date: string;
            excerpt: string;
          }>;
          legal_disclaimer?: string;
          created_at: string;
        };
      }>(`/ai/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
    },
    createConversation: async (title: string = 'Financial Research Session') => {
      return this.request<{
        id: string;
        title: string;
        created_at: string;
        updated_at: string;
      }>('/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
    },

    deleteConversation: async (conversationId: string) => {
      return this.request<{
        success: boolean;
        deleted_id: string;
      }>(`/ai/conversations/${encodeURIComponent(conversationId)}`, {
        method: 'DELETE',
      });
    },

    getAssistantStatus: async () => {
      return this.request<{
        is_configured: boolean;
        has_live_groq?: boolean;
        has_live_llm: boolean;
        is_verified_working: boolean;
        model: string;
        provider: string;
        status_message: string;
        disclaimer: string;
      }>('/ai/assistant/status');
    },

    chatAssistant: async (payload: {
      message: string;
      conversation_id?: string;
      active_chart_context?: Record<string, any>;
    }) => {
      return this.request<{
        message_id: string;
        conversation_id: string;
        reply: string;
        language_detected: string;
        tool_calls?: any[];
        evidence_cards?: any[];
        proposal?: any;
        is_setup_incomplete?: boolean;
      }>('/ai/assistant/chat', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };

  // --- Chart Workspace, Drawings & Replay ---
  public charts = {
    getLayouts: async () => {
      return this.request<{
        layouts: Array<{
          id: string;
          name: string;
          layout_type: string;
          active_symbols: string[];
          timeframes: string[];
          sync_crosshair: boolean;
          sync_time: boolean;
          sync_symbol: boolean;
          is_default: boolean;
          updated_at: string;
        }>;
        total: number;
      }>('/charts/layouts');
    },

    saveLayout: async (payload: {
      name: string;
      layout_type: string;
      active_symbols: string[];
      timeframes: string[];
      sync_crosshair?: boolean;
      sync_time?: boolean;
      sync_symbol?: boolean;
      is_default?: boolean;
    }) => {
      return this.request<{
        layout_id: string;
        name: string;
        status: string;
      }>('/charts/layouts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteLayout: async (id: string) => {
      return this.request<{
        deleted_id: string;
        status: string;
      }>(`/charts/layouts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    getDrawings: async (symbol: string) => {
      return this.request<{
        symbol: string;
        market: string;
        drawings: Array<{
          id: string;
          drawing_type: string;
          coordinates: Array<{ time: number; price: number }>;
          properties: Record<string, any>;
          created_at: string;
        }>;
        total: number;
      }>(`/charts/drawings/${encodeURIComponent(symbol)}`);
    },

    saveDrawing: async (payload: {
      id?: string;
      symbol: string;
      drawing_type: string;
      coordinates: Array<{ time: number; price: number }>;
      properties?: Record<string, any>;
      market?: string;
    }) => {
      return this.request<{
        drawing_id: string;
        symbol: string;
        drawing_type: string;
        status: string;
      }>('/charts/drawings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteDrawing: async (id: string) => {
      return this.request<{
        deleted_id: string;
        status: string;
      }>(`/charts/drawings/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    clearDrawings: async (symbol: string) => {
      return this.request<{
        symbol: string;
        deleted_count: number;
        status: string;
      }>(`/charts/drawings/clear/${encodeURIComponent(symbol)}`, {
        method: 'DELETE',
      });
    },

    getIndicatorTemplates: async () => {
      return this.request<{
        templates: Array<{
          id: string;
          name: string;
          indicators_config: Array<any>;
          is_default: boolean;
        }>;
        total: number;
      }>('/charts/indicator-templates');
    },

    saveIndicatorTemplate: async (payload: {
      name: string;
      indicators_config: Array<any>;
      is_default?: boolean;
    }) => {
      return this.request<{
        template_id: string;
        name: string;
        status: string;
      }>('/charts/indicator-templates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getReplaySession: async () => {
      return this.request<{
        session_id: string | null;
        session_name: string;
        market: string;
        simulated_clock: string;
        start_date: string;
        end_date: string;
        speed_multiplier: number;
        status: string;
        lag_days: number;
      }>('/charts/replay/session');
    },

    updateReplaySession: async (payload: {
      session_name?: string;
      market?: string;
      simulated_clock?: string;
      start_date?: string;
      end_date?: string;
      speed_multiplier?: number;
      status?: string;
    }) => {
      return this.request<{
        session_id: string;
        simulated_clock: string;
        status: string;
        speed_multiplier: number;
      }>('/charts/replay/session', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };

  // --- AskFinEx AI Paper Investment Assistant ---
  public aiAssistant = {
    chat: async (message: string, chartContext?: any, conversationId?: string) => {
      return this.request<{
        message_id?: string;
        conversation_id?: string;
        reply: string;
        language?: string;
        language_detected?: string;
        proposal: {
          proposal_id?: string;
          instruction_text?: string;
          total_budget: number;
          requested_budget?: number;
          available_cash?: number;
          currency: string;
          allocations: Array<{
            symbol: string;
            side?: string;
            quantity: number;
            estimated_price?: number;
            estimated_total?: number;
            reference_price?: number;
            estimated_subtotal?: number;
            currency: string;
            source?: string;
          }>;
          estimated_allocation_total: number;
          expires_at?: string;
          expires_in_minutes?: number;
          requires_approval?: boolean;
          error?: string;
          status: string;
        } | null;
        execution_receipt: {
          proposal_id: string;
          status: string;
          receipts?: Array<any>;
          executed_orders?: Array<{
            order_id: string;
            symbol: string;
            side: string;
            quantity: number;
            fill_price: number;
            status: string;
            fee: number;
          }>;
          cash_balance_after?: number;
          remaining_virtual_cash?: number;
          currency?: string;
        } | null;
        is_setup_incomplete?: boolean;
        disclaimer: string;
      }>('/ai/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          message,
          chart_context: chartContext,
          ...(conversationId ? { conversation_id: conversationId } : {}),
        }),
      });
    },

    getProposals: async (status?: string) => {
      const q = status ? `?status=${encodeURIComponent(status)}` : '';
      return this.request<{
        proposals: Array<any>;
        total: number;
      }>(`/ai/assistant/proposals${q}`);
    },

    executeProposal: async (proposalId: string) => {
      return this.request<{
        proposal_id: string;
        status: string;
        executed_orders?: Array<{
          order_id: string;
          symbol: string;
          side: string;
          quantity: number;
          fill_price: number;
          status: string;
          fee: number;
        }>;
        receipts?: any[];
        cash_balance_after?: number;
        remaining_virtual_cash?: number;
        currency?: string;
        error?: string;
      }>(`/ai/assistant/proposals/${encodeURIComponent(proposalId)}/execute`, {
        method: 'POST',
      });
    },

    getStatus: async () => {
      return this.request<{
        ai_configured?: boolean;
        groq_configured?: boolean;
        model: string;
        market_mode: string;
        disclaimer: string;
        status_message: string;
        has_live_groq?: boolean;
        has_live_llm?: boolean;
      }>('/ai/assistant/status');
    },
  };

  public admin = {
    googleLogin: async (idToken: string) => {
      const res = await this.request<{
        access_token: string;
        token_type: string;
        expires_in: number;
        user_id: string;
        email: string;
        name: string;
      }>('/auth/admin-google', {
        method: 'POST',
        body: JSON.stringify({ id_token: idToken }),
      });
      this.setAdminToken(res.access_token);
      return res;
    },

    getMe: async () => {
      return this.request<AdminMeResponse>('/admin/me');
    },

    getOverview: async () => {
      return this.request<AdminOverviewResponse>('/admin/overview');
    },

    getAnalytics: async () => {
      return this.request<{
        top_symbols: Array<{
          symbol: string;
          order_count: number;
          buy_count: number;
          sell_count: number;
          total_quantity: number;
        }>;
        rejection_reasons: Array<{
          reason: string;
          count: number;
        }>;
        ai_usage: {
          conversations_count: number;
          messages_count: number;
        };
        active_alert_rules: number;
        top_portfolios?: Array<{
          account_number: string;
          display_name: string;
          current_cash: number;
          invested_cost: number;
          total_value: number;
        }>;
      }>('/admin/analytics');
    },

    getUsers: async (params?: {
      page?: number;
      limit?: number;
      search?: string;
      is_active?: boolean;
      email_verified?: boolean;
      onboarding_completed?: boolean;
      date_from?: string;
      date_to?: string;
      sort_order?: 'desc' | 'asc';
    }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.limit) q.set('limit', String(params.limit));
      if (params?.search) q.set('search', params.search);
      if (params?.is_active !== undefined) q.set('is_active', String(params.is_active));
      if (params?.email_verified !== undefined) q.set('email_verified', String(params.email_verified));
      if (params?.onboarding_completed !== undefined) q.set('onboarding_completed', String(params.onboarding_completed));
      if (params?.date_from) q.set('date_from', params.date_from);
      if (params?.date_to) q.set('date_to', params.date_to);
      if (params?.sort_order) q.set('sort_order', params.sort_order);
      const qs = q.toString() ? `?${q.toString()}` : '';
      return this.request<AdminUsersResponse>(`/admin/users${qs}`);
    },

    getOrders: async (params?: {
      page?: number;
      limit?: number;
      symbol?: string;
      side?: string;
      status?: string;
      date_from?: string;
      date_to?: string;
      sort_order?: 'desc' | 'asc';
      search?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.limit) q.set('limit', String(params.limit));
      if (params?.symbol) q.set('symbol', params.symbol);
      if (params?.side) q.set('side', params.side);
      if (params?.status) q.set('status', params.status);
      if (params?.date_from) q.set('date_from', params.date_from);
      if (params?.date_to) q.set('date_to', params.date_to);
      if (params?.sort_order) q.set('sort_order', params.sort_order);
      if (params?.search) q.set('search', params.search);
      const qs = q.toString() ? `?${q.toString()}` : '';
      return this.request<AdminOrdersResponse>(`/admin/orders${qs}`);
    },

    getSystemHealth: async () => {
      return this.request<AdminSystemHealthResponse>('/admin/system-health');
    },

    getMarketProvider: async () => {
      return this.request<{
        active_provider: 'angel_one' | 'yfinance';
        runtime_override: string | null;
        configured_mode: string;
        angel_configured: boolean;
        options: Array<{ id: 'angel_one' | 'yfinance'; label: string; available: boolean }>;
      }>('/admin/market-provider');
    },

    setMarketProvider: async (provider: 'angel_one' | 'yfinance') => {
      return this.request<{
        active_provider: 'angel_one' | 'yfinance';
        runtime_override: string | null;
        configured_mode: string;
        angel_configured: boolean;
        options: Array<{ id: 'angel_one' | 'yfinance'; label: string; available: boolean }>;
      }>('/admin/market-provider', {
        method: 'POST',
        body: JSON.stringify({ provider }),
      });
    },

    getErrors: async (params?: {
      page?: number;
      limit?: number;
      status_code?: number;
      category?: string;
      feature_area?: string;
      date_from?: string;
      date_to?: string;
      sort_order?: 'desc' | 'asc';
      search?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.limit) q.set('limit', String(params.limit));
      if (params?.status_code !== undefined) q.set('status_code', String(params.status_code));
      if (params?.category) q.set('category', params.category);
      if (params?.feature_area) q.set('feature_area', params.feature_area);
      if (params?.date_from) q.set('date_from', params.date_from);
      if (params?.date_to) q.set('date_to', params.date_to);
      if (params?.sort_order) q.set('sort_order', params.sort_order);
      if (params?.search) q.set('search', params.search);
      const qs = q.toString() ? `?${q.toString()}` : '';
      return this.request<AdminErrorsResponse>(`/admin/errors${qs}`);
    },

    getErrorsSummary: async () => {
      return this.request<AdminErrorSummaryResponse>('/admin/errors/summary');
    },

    logout: async () => {
      try {
        const token = this.getAdminToken();
        if (token) {
          await this.request('/auth/revoke', {
            method: 'POST',
            body: JSON.stringify({ token }),
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      } catch {
        // ignore logout errors
      } finally {
        this.setAdminToken(null);
      }
    },
  };
}

export const apiClient = new ApiClient();
