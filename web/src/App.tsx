import React, { Suspense, lazy, useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { FinancialProvider } from './context/FinancialContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { WelcomeScreen } from './pages/WelcomeScreen';
import { apiClient } from './api/client';

const OnboardingScreen = lazy(() =>
  import('./pages/OnboardingScreen').then((m) => ({ default: m.OnboardingScreen }))
);
const OverviewScreen = lazy(() =>
  import('./pages/OverviewScreen').then((m) => ({ default: m.OverviewScreen }))
);
const MarketsScreen = lazy(() =>
  import('./pages/MarketsScreen').then((m) => ({ default: m.MarketsScreen }))
);
const PortfolioScreen = lazy(() =>
  import('./pages/PortfolioScreen').then((m) => ({ default: m.PortfolioScreen }))
);
const TransactionsScreen = lazy(() =>
  import('./pages/TransactionsScreen').then((m) => ({ default: m.TransactionsScreen }))
);
const AskFinExScreen = lazy(() =>
  import('./pages/AskFinExScreen').then((m) => ({ default: m.AskFinExScreen }))
);
const PracticeScreen = lazy(() =>
  import('./pages/PracticeScreen').then((m) => ({ default: m.PracticeScreen }))
);
const ChartWorkspaceScreen = lazy(() =>
  import('./pages/ChartWorkspaceScreen').then((m) => ({ default: m.ChartWorkspaceScreen }))
);
const AlertsScreen = lazy(() =>
  import('./pages/AlertsScreen').then((m) => ({ default: m.AlertsScreen }))
);
const LearnScreen = lazy(() =>
  import('./pages/LearnScreen').then((m) => ({ default: m.LearnScreen }))
);
const GoalsScreen = lazy(() =>
  import('./pages/GoalsScreen').then((m) => ({ default: m.GoalsScreen }))
);
const SpendingScreen = lazy(() =>
  import('./pages/SpendingScreen').then((m) => ({ default: m.SpendingScreen }))
);
const SettingsScreen = lazy(() =>
  import('./pages/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const AdminPortal = lazy(() =>
  import('./pages/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const PrivacyPolicyScreen = lazy(() =>
  import('./pages/PrivacyPolicyScreen').then((m) => ({ default: m.PrivacyPolicyScreen }))
);
const TermsOfServiceScreen = lazy(() =>
  import('./pages/TermsOfServiceScreen').then((m) => ({ default: m.TermsOfServiceScreen }))
);

const RouteLoadingFallback: React.FC = () => (
  <div
    style={{
      minHeight: '40vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#8E8E93',
      fontSize: '12px',
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
    }}
  >
    Loading view...
  </div>
);
import {
  VALID_TABS,
  NavigationTab,
  STORAGE_KEY_ACTIVE_TAB,
  resolveLandingTab,
  detectPublicPage,
  isAdminPortalRoute,
  isWorkspaceTabHash,
  PublicPage,
} from './domain/sessionNavigation';

export { VALID_TABS };
export type { NavigationTab };

export const getSavedTab = (): NavigationTab => {
  try {
    const token = apiClient.getToken();
    const hasActiveSession = Boolean(token && !apiClient.isTokenExpired(token));
    const locationHash = typeof window !== 'undefined' ? window.location.hash : '';
    const storedTab = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY_ACTIVE_TAB) : null;
    return resolveLandingTab({ hasActiveSession, locationHash, storedTab });
  } catch {
    return 'overview';
  }
};

const detectCurrentPublicPage = (): PublicPage => {
  if (typeof window === 'undefined') return null;
  return detectPublicPage(window.location.pathname, window.location.hash);
};

const detectIsAdminPortal = (): boolean => {
  if (typeof window === 'undefined') return false;
  return isAdminPortalRoute(window.location.pathname, window.location.hash);
};

export const AppContent: React.FC = () => {
  const [authState, setAuthState] = useState<'checking' | 'welcome' | 'onboarding' | 'authenticated'>('checking');
  const [currentTab, setCurrentTab] = useState<NavigationTab>(getSavedTab);
  const [publicPage, setPublicPage] = useState<PublicPage>(detectCurrentPublicPage);
  const [isAdminPortal, setIsAdminPortal] = useState<boolean>(detectIsAdminPortal);

  const openPrivacy = () => {
    window.history.pushState(null, '', '/privacy');
    setPublicPage('privacy');
  };

  const openTerms = () => {
    window.history.pushState(null, '', '/terms');
    setPublicPage('terms');
  };

  const closePublicPage = () => {
    const currentPath = window.location.pathname.toLowerCase().replace(/\/$/, '');
    if (
      currentPath === '/privacy' ||
      currentPath === '/terms' ||
      currentPath === '/privacy-policy' ||
      currentPath === '/terms-of-service' ||
      currentPath === '/privacy.html' ||
      currentPath === '/terms.html'
    ) {
      window.history.pushState(null, '', '/');
    }
    const currentHash = window.location.hash.toLowerCase().replace('#', '').trim();
    if (currentHash === 'privacy' || currentHash === 'terms' || currentHash === '/privacy' || currentHash === '/terms') {
      window.location.hash = '';
    }
    setPublicPage(null);
  };

  // Listen to browser navigation (back/forward) and hash changes for public pages and admin portal
  useEffect(() => {
    const handleLocationChange = () => {
      setPublicPage(detectCurrentPublicPage());
      setIsAdminPortal(detectIsAdminPortal());
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const handleNavigate = (tab: NavigationTab) => {
    setCurrentTab(tab);
    window.location.hash = tab;
    try {
      localStorage.setItem('finex_active_tab', tab);
    } catch {
      // Ignore storage errors
    }
  };

  // Sync hash changes (e.g., browser back/forward or manual hash updates)
  useEffect(() => {
    // Only synchronize workspace tabs when user is actively authenticated
    if (authState !== 'authenticated') {
      return;
    }

    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '').trim() as NavigationTab;
      if (VALID_TABS.includes(hash) && hash !== currentTab) {
        setCurrentTab(hash);
        try {
          localStorage.setItem('finex_active_tab', hash);
        } catch {}
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    if (!window.location.hash && currentTab) {
      window.location.hash = currentTab;
    }
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [authState, currentTab]);

  // Fail-closed initial session check against FastAPI /users/me
  useEffect(() => {
    let isMounted = true;
    const checkSession = async () => {
      const token = apiClient.getToken();
      if (!token || apiClient.isTokenExpired(token)) {
        if (typeof window !== 'undefined') {
          const hash = window.location.hash.toLowerCase();
          if (hash.includes('onboarding') || hash.includes('step=')) {
            if (isMounted) setAuthState('onboarding');
            return;
          }
          // Remove any stale workspace tab hash from unauthenticated URL
          if (isWorkspaceTabHash(window.location.hash)) {
            try {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            } catch {
              window.location.hash = '';
            }
          }
        }
        if (isMounted) setAuthState('welcome');
        return;
      }

      try {
        const user = await apiClient.auth.getMe();
        if (!isMounted) return;
        if (user && user.onboarding_completed) {
          setAuthState('authenticated');
        } else {
          setAuthState('onboarding');
        }
      } catch (err: any) {
        if (!isMounted) return;
        // If 401 Unauthorized, session has been revoked or invalidated by server
        if (err?.status === 401) {
          apiClient.setToken(null);
          setCurrentTab('overview');
          try {
            localStorage.removeItem(STORAGE_KEY_ACTIVE_TAB);
          } catch {}
          if (typeof window !== 'undefined') {
            if (isWorkspaceTabHash(window.location.hash)) {
              try {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
              } catch {
                window.location.hash = '';
              }
            }
          }
          setAuthState('welcome');
          return;
        }

        // If backend is sleeping/temporarily unreachable (network or cold start), preserve session
        if (apiClient.isAuthenticated()) {
          setAuthState('authenticated');
        } else {
          setAuthState('welcome');
        }
      }
    };

    checkSession();

    const handleHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash.includes('onboarding') || hash.includes('step=')) {
        if (isMounted && apiClient.isAuthenticated()) {
          setAuthState('onboarding');
        }
      }
    };
    window.addEventListener('hashchange', handleHash);

    return () => {
      isMounted = false;
      window.removeEventListener('hashchange', handleHash);
    };
  }, []);

  const handleSignOut = async () => {
    try {
      await apiClient.auth.logout();
    } catch {
      // Ignore logout errors
    }
    setCurrentTab('overview');
    try {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_TAB);
    } catch {}
    if (typeof window !== 'undefined') {
      if (isWorkspaceTabHash(window.location.hash)) {
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch {
          window.location.hash = '';
        }
      }
    }
    setAuthState('welcome');
  };

  const handleLoginSuccess = async () => {
    // A fresh/new login must always land on Overview regardless of stale storage or hash
    setCurrentTab('overview');
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, 'overview');
    } catch {}
    if (typeof window !== 'undefined') {
      window.location.hash = 'overview';
    }

    try {
      const user = await apiClient.auth.getMe();
      if (user && user.onboarding_completed) {
        setAuthState('authenticated');
      } else {
        setAuthState('onboarding');
      }
    } catch (err: any) {
      if (err?.status === 401) {
        apiClient.setToken(null);
        setAuthState('welcome');
        return;
      }
      // Fall back on transient network/cold-start failure only when a valid session token is present
      setAuthState(apiClient.isAuthenticated() ? 'authenticated' : 'welcome');
    }
  };

  // Priority: If viewing dedicated Admin Portal (/admin or #admin), render outside AppShell
  if (isAdminPortal) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminPortal
          onNavigateToApp={() => {
            if (typeof window !== 'undefined') {
              window.history.pushState(null, '', '/');
              window.location.hash = 'overview';
            }
            setIsAdminPortal(false);
            setPublicPage(null);
          }}
        />
      </Suspense>
    );
  }

  // Priority: If viewing a public legal page, render immediately without requiring auth
  if (publicPage === 'privacy') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <PrivacyPolicyScreen onBack={closePublicPage} />
      </Suspense>
    );
  }
  if (publicPage === 'terms') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <TermsOfServiceScreen onBack={closePublicPage} />
      </Suspense>
    );
  }

  // Sleek Pure-Black Loading Splash
  if (authState === 'checking') {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#000000',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
          <span style={{ fontSize: '32px', fontWeight: 900, color: '#FFFFFF', letterSpacing: '-0.03em' }}>Fin</span>
          <span style={{ fontSize: '32px', fontWeight: 900, color: 'var(--color-action)', letterSpacing: '-0.03em' }}>Ex</span>
        </div>
        <div style={{ fontSize: '12px', color: '#8E8E93', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Initializing Session...
        </div>
      </div>
    );
  }

  // Handle flow transitions
  if (authState === 'welcome') {
    return (
      <WelcomeScreen
        onOpenPrivacy={openPrivacy}
        onOpenTerms={openTerms}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  if (authState === 'onboarding') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <OnboardingScreen
          onComplete={() => {
            setCurrentTab('overview');
            try {
              localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, 'overview');
            } catch {}
            if (typeof window !== 'undefined') {
              window.location.hash = 'overview';
            }
            setAuthState('authenticated');
          }}
        />
      </Suspense>
    );
  }

  return (
    <AppShell currentTab={currentTab} onNavigate={handleNavigate}>
      <ErrorBoundary>
        <Suspense fallback={<RouteLoadingFallback />}>
          {currentTab === 'overview' && <OverviewScreen onNavigate={handleNavigate} />}
        {currentTab === 'markets' && <MarketsScreen onNavigate={handleNavigate} initialView="equities" />}
        {currentTab === 'indices' && <MarketsScreen onNavigate={handleNavigate} initialView="indices" />}
        {currentTab === 'charts' && <ChartWorkspaceScreen onNavigate={handleNavigate} />}
        {currentTab === 'portfolio' && <PortfolioScreen onNavigate={handleNavigate} />}
        {currentTab === 'transactions' && <TransactionsScreen />}
        {currentTab === 'practice' && <PracticeScreen />}
        {currentTab === 'ask-finex' && <AskFinExScreen />}
        {currentTab === 'alerts' && <AlertsScreen />}
        {currentTab === 'learn' && <LearnScreen />}
        {currentTab === 'goals' && <GoalsScreen />}
        {currentTab === 'spending' && <SpendingScreen />}
          {currentTab === 'settings' && <SettingsScreen onSignOut={handleSignOut} />}
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <FinancialProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </FinancialProvider>
    </ThemeProvider>
  );
};

export default App;
