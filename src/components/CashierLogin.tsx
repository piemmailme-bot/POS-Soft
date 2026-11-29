import React, { useEffect, useState } from 'react';
import {
  Lock,
  User,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Store,
  ArrowRight,
  AlertCircle,
  ShieldAlert,
  BookOpen,
  PhoneCall,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { CashierUser, SocietyProfile, AdminStoreSettings } from '../types';
import { getTransactionMode } from '../utils/transactionControl';
import { ResetPasswordModal } from './ResetPasswordModal';
import { setSessionToken, fetchWithWakeupRetry } from '../utils/api';
import {
  SUPABASE_AUTH_STORAGE_KEY,
  getSupabaseAuthClient,
  getActiveSupabaseSession,
  startSupabaseGoogleSignIn,
  signOutSupabaseAuth,
} from '../utils/supabaseAuth';
import type { Session as SupabaseSession } from '@supabase/supabase-js';

interface VerifiedGoogleAccount {
  email: string;
  name?: string;
  picture?: string;
}

const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

interface CashierLoginProps {
  cashiers: CashierUser[];
  onLoginSuccess: (cashier: CashierUser, counter: string) => void;
  society: SocietyProfile;
  adminSettings?: AdminStoreSettings;
  onPasswordUpdated: (updatedCashier: CashierUser) => void;
  onCashierLockStateChange?: (
    cashierId: string,
    patch: { failedLoginAttempts: number; isLocked: boolean; lockedAt?: string }
  ) => void;
  sessionNotice?: string | null;
  cloudOffline?: boolean;
  cloudMessage?: string;
  onRetryCloud?: () => void;
}

const AUTOFILL_STORAGE_KEY = 'nabkul_autofill_login_v1';

const DEFAULT_ALLOWED_EMAILS: readonly string[] = [
  'piemmailme@gmail.com',
  'cadpfscsltd@gmail.com',
];

export const ALLOWED_EXTERNAL_LINK_EMAILS: readonly string[] = (() => {
  const raw = String((import.meta as any).env?.VITE_ALLOWED_LOGIN_EMAILS || '').trim();
  if (!raw) return DEFAULT_ALLOWED_EMAILS;
  const parsed = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  return parsed.length > 0 ? Array.from(new Set(parsed)) : DEFAULT_ALLOWED_EMAILS;
})();

export const UNAUTHORIZED_ACCESS_MESSAGE =
  'Sorry You are Not Authorised to open This, please connect with 7602496460.';

function isAllowedExternalEmail(rawEmail?: string | null): boolean {
  const normalized = String(rawEmail || '').trim().toLowerCase();
  if (!normalized) return false;
  return ALLOWED_EXTERNAL_LINK_EMAILS.includes(normalized);
}

interface SavedCredentialSlot {
  email?: string;
  loginId?: string;
  password?: string;
  selectedCounter?: string;
}

interface SavedAutofillLogin {
  loginMode?: 'cashier' | 'admin';
  email?: string;
  loginId?: string;
  password?: string;
  selectedCounter?: string;
  remember?: boolean;
  byMode?: Partial<Record<'cashier' | 'admin', SavedCredentialSlot>>;
  byAccount?: Record<string, SavedCredentialSlot>;
}

function loadSavedAutofill(): SavedAutofillLogin {
  try {
    const raw = localStorage.getItem(AUTOFILL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as SavedAutofillLogin;
  } catch {
    // ignore storage read errors
  }
  return {};
}

export const CashierLogin: React.FC<CashierLoginProps> = ({
  cashiers,
  onLoginSuccess,
  society,
  adminSettings,
  onPasswordUpdated,
  onCashierLockStateChange,
  sessionNotice,
  cloudOffline = false,
  cloudMessage,
  onRetryCloud,
}) => {
  const savedAutofill = React.useMemo(() => loadSavedAutofill(), []);
  const initialMode: 'cashier' | 'admin' =
    savedAutofill.loginMode === 'admin' ? 'admin' : 'cashier';
  const initialModeSlot = savedAutofill.byMode?.[initialMode];

  const [rememberLogin, setRememberLogin] = useState<boolean>(savedAutofill.remember !== false);
  const [loginMode, setLoginMode] = useState<'cashier' | 'admin'>(initialMode);
  const [verifiedGoogle, setVerifiedGoogle] = useState<VerifiedGoogleAccount | null>(null);
  const [isGoogleChecking, setIsGoogleChecking] = useState<boolean>(false);
  const [rejectedEmail, setRejectedEmail] = useState<string | null>(null);
  const [loginId, setLoginId] = useState(savedAutofill.loginId || initialModeSlot?.loginId || '');
  const [password, setPassword] = useState(savedAutofill.password || initialModeSlot?.password || '');
  const [selectedCounter, setSelectedCounter] = useState(
    savedAutofill.selectedCounter || initialModeSlot?.selectedCounter || 'COUNTER-01 (KOL-NORTH)'
  );
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(sessionNotice || null);
  const [isUnauthorizedEmail, setIsUnauthorizedEmail] = useState<boolean>(false);
  const [isAccountLockedError, setIsAccountLockedError] = useState<boolean>(false);
  const [supabaseSetupHint, setSupabaseSetupHint] = useState<{
    callbackUrl: string;
    projectRef: string | null;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const verifySupabaseSessionWithServer = React.useCallback(
    async (session: SupabaseSession, showUnauthorizedBanner: boolean) => {
      if (!session?.access_token) return false;
      setIsGoogleChecking(true);
      try {
        const res = await fetchWithWakeupRetry(
          '/api/auth/verify-google',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ supabaseAccessToken: session.access_token }),
          },
          2
        );
        const data = await res.json();
        if (res.ok && data.authorized && data.email) {
          const meta = (session.user?.user_metadata || {}) as Record<string, any>;
          setVerifiedGoogle({
            email: data.email,
            name: data.name || meta.full_name || meta.name || undefined,
            picture: data.picture || meta.avatar_url || meta.picture || undefined,
          });
          setRejectedEmail(null);
          setIsUnauthorizedEmail(false);
          setErrorMessage(null);
          return true;
        }

        // Unauthorized or invalid Google account — clear Supabase auth session immediately
        await signOutSupabaseAuth();
        setVerifiedGoogle(null);

        if (res.status === 403 && data.unauthorizedEmail) {
          if (showUnauthorizedBanner) {
            setRejectedEmail(data.email || session.user?.email || null);
            setIsUnauthorizedEmail(true);
            setErrorMessage(data.message || UNAUTHORIZED_ACCESS_MESSAGE);
          }
        } else if (showUnauthorizedBanner) {
          setIsUnauthorizedEmail(false);
          setErrorMessage(data.message || 'Google account verification failed. Please try again.');
        }
        return false;
      } catch {
        if (showUnauthorizedBanner) {
          setErrorMessage('Could not reach server to verify Google Sign-In. Please retry.');
        }
        return false;
      } finally {
        setIsGoogleChecking(false);
      }
    },
    []
  );

  // Sync Supabase Google OAuth session on load, redirect callback (?code=...), or tab focus
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const cleanOAuthParamsFromUrl = () => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      const hasOAuthQuery =
        url.searchParams.has('code') ||
        url.searchParams.has('error') ||
        url.searchParams.has('error_code') ||
        url.searchParams.has('error_description');
      const hasOAuthHash =
        window.location.hash.includes('access_token=') ||
        window.location.hash.includes('error_description=');
      if (hasOAuthQuery || hasOAuthHash) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    };

    const checkUrlOAuthError = (): boolean => {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errDesc =
        params.get('error_description') ||
        hashParams.get('error_description') ||
        params.get('error') ||
        hashParams.get('error');
      if (!errDesc) return false;

      const readable = decodeURIComponent(errDesc.replace(/\+/g, ' '));
      if (/provider is not enabled|unsupported provider/i.test(readable)) {
        setErrorMessage(
          'Google Sign-In is not enabled in Supabase yet. Enable Google under Supabase Dashboard → Authentication → Providers → Google.'
        );
      } else if (!/access_denied/i.test(readable)) {
        setErrorMessage(readable);
      }
      cleanOAuthParamsFromUrl();
      return true;
    };

    const isOAuthCallbackLanding =
      typeof window !== 'undefined' &&
      (window.location.search.includes('code=') ||
        window.location.hash.includes('access_token='));

    const init = async () => {
      if (checkUrlOAuthError()) return;

      const client = await getSupabaseAuthClient();
      if (!active || !client) return;

      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT' || !session) {
          setVerifiedGoogle(null);
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          cleanOAuthParamsFromUrl();
          void verifySupabaseSessionWithServer(
            session,
            event === 'SIGNED_IN' || isOAuthCallbackLanding
          );
        }
      });
      unsubscribe = () => subscription.unsubscribe();

      const existingSession = await getActiveSupabaseSession();
      if (active && existingSession) {
        cleanOAuthParamsFromUrl();
        void verifySupabaseSessionWithServer(existingSession, isOAuthCallbackLanding);
      }
    };

    void init();

    const handleTabReturn = () => {
      if (document.visibilityState === 'visible') {
        void getActiveSupabaseSession().then((session) => {
          if (active && session) {
            void verifySupabaseSessionWithServer(session, true);
          }
        });
      }
    };
    const handleStorageSync = (evt: StorageEvent) => {
      if (evt.key === SUPABASE_AUTH_STORAGE_KEY) {
        void getActiveSupabaseSession().then((session) => {
          if (active && session) {
            void verifySupabaseSessionWithServer(session, true);
          }
        });
      }
    };
    window.addEventListener('focus', handleTabReturn);
    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleTabReturn);

    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('focus', handleTabReturn);
      window.removeEventListener('storage', handleStorageSync);
      document.removeEventListener('visibilitychange', handleTabReturn);
    };
  }, [verifySupabaseSessionWithServer]);

  const handleCopyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsUnauthorizedEmail(false);
    setRejectedEmail(null);
    setSupabaseSetupHint(null);
    setIsGoogleChecking(true);

    try {
      const result = await startSupabaseGoogleSignIn();
      if (!result.ok) {
        if (result.providerNotEnabled) {
          setSupabaseSetupHint({
            callbackUrl: result.callbackUrl || '',
            projectRef: result.projectRef ?? null,
          });
          setErrorMessage(null);
        } else {
          setErrorMessage(result.error || 'Google Sign-In failed. Please try again.');
        }
        setIsGoogleChecking(false);
        return;
      }

      if (result.openedExternalTab) {
        setIsGoogleChecking(false);
        setErrorMessage(
          'Google Sign-In opened in a new browser tab. Complete sign-in there and return here.'
        );
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Google Sign-In failed. Please try again.');
      setIsGoogleChecking(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    await signOutSupabaseAuth();
    setVerifiedGoogle(null);
    setRejectedEmail(null);
    setIsUnauthorizedEmail(false);
    setSupabaseSetupHint(null);
    setErrorMessage(null);
  };

  const persistAutofill = (
    nextMode: 'cashier' | 'admin',
    nextLoginId: string,
    nextPassword: string,
    nextCounter: string
  ) => {
    try {
      if (rememberLogin) {
        const existing = loadSavedAutofill();
        const trimmedLoginId = nextLoginId.trim();
        const accountKey = `${nextMode}:${trimmedLoginId.toLowerCase()}`;
        const slot: SavedCredentialSlot = {
          loginId: trimmedLoginId,
          password: nextPassword,
          selectedCounter: nextCounter,
        };
        const payload: SavedAutofillLogin = {
          loginMode: nextMode,
          loginId: trimmedLoginId,
          password: nextPassword,
          selectedCounter: nextCounter,
          remember: true,
          byMode: {
            ...(existing.byMode || {}),
            [nextMode]: slot,
          },
          byAccount: {
            ...(existing.byAccount || {}),
            ...(trimmedLoginId ? { [accountKey]: slot } : {}),
          },
        };
        localStorage.setItem(AUTOFILL_STORAGE_KEY, JSON.stringify(payload));
      } else {
        localStorage.removeItem(AUTOFILL_STORAGE_KEY);
      }
    } catch {
      // ignore storage write errors
    }
  };

  useEffect(() => {
    if (sessionNotice) {
      setErrorMessage(sessionNotice);
    }
  }, [sessionNotice]);

  // Cashier staff list EXCLUDES system administrators
  const cashierStaffList = cashiers.filter(
    (c) => c.role !== 'System Admin' && c.role !== 'Developer' && c.loginId !== 'admin'
  );

  const matchedTypedCashier = React.useMemo(() => {
    const key = loginId.trim().toLowerCase();
    if (!key) return undefined;
    return cashierStaffList.find(
      (c) =>
        (c.loginId || '').trim().toLowerCase() === key ||
        (c.staffCode || '').trim().toLowerCase() === key
    );
  }, [cashierStaffList, loginId]);

  const isSelectedCashierLocked =
    loginMode === 'cashier' && Boolean(matchedTypedCashier?.isLocked);

  const defaultAdmin = cashiers.find(
    (c) => (c.loginId || '').toLowerCase() === 'admin' || c.role === 'System Admin'
  );
  const defaultAdminId = defaultAdmin?.loginId || 'admin';
  const defaultAdminCounter = defaultAdmin?.assignedCounter || 'ADMIN DESK (CENTRAL)';

  // Ensure Login ID is never left blank on initial load if cashiers list is available
  useEffect(() => {
    if (loginId.trim()) return;
    if (loginMode === 'admin') {
      setLoginId(defaultAdminId);
      setSelectedCounter(defaultAdminCounter);
    } else if (cashierStaffList.length > 0) {
      setLoginId(cashierStaffList[0].loginId);
      setSelectedCounter(cashierStaffList[0].assignedCounter);
    }
  }, [cashiers.length, loginMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsAccountLockedError(false);

    const activeSession = await getActiveSupabaseSession();
    if (!verifiedGoogle || !activeSession?.access_token) {
      setVerifiedGoogle(null);
      setErrorMessage('Please click "Continue with Google" above to verify your authorized Gmail account first.');
      return;
    }

    setIsUnauthorizedEmail(false);
    setIsLoading(true);
    try {
      const res = await fetchWithWakeupRetry(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            supabaseAccessToken: activeSession.access_token,
            loginId: loginId.trim(),
            password,
            mode: loginMode,
          }),
        },
        2
      );
      const data = await res.json();
      if (res.ok && data.success && data.cashier && data.token) {
        const resolvedCounter = data.cashier.assignedCounter || selectedCounter;
        persistAutofill(
          loginMode,
          loginId.trim(),
          password,
          resolvedCounter
        );
        if (data.cashier.id) {
          onCashierLockStateChange?.(data.cashier.id, {
            failedLoginAttempts: 0,
            isLocked: false,
            lockedAt: undefined,
          });
        }
        setSessionToken(data.token);
        onLoginSuccess(data.cashier, resolvedCounter);
        return;
      }
      if (data.cashierId && typeof data.failedLoginAttempts === 'number') {
        onCashierLockStateChange?.(data.cashierId, {
          failedLoginAttempts: data.failedLoginAttempts,
          isLocked: Boolean(data.accountLocked || res.status === 423),
          lockedAt: data.lockedAt,
        });
      }
      if (res.status === 423 || data.accountLocked) {
        setIsAccountLockedError(true);
        setPassword('');
      } else if (res.status === 403 && data.unauthorizedEmail) {
        await signOutSupabaseAuth();
        setVerifiedGoogle(null);
        setRejectedEmail(data.email || verifiedGoogle.email);
        setIsUnauthorizedEmail(true);
      } else if (data.requiresGoogleSignIn) {
        await signOutSupabaseAuth();
        setVerifiedGoogle(null);
      }
      setErrorMessage(
        data.message ||
          (loginMode === 'admin'
            ? 'Invalid Administrator credentials.'
            : 'Invalid Cashier credentials.')
      );
    } catch {
      setErrorMessage(
        'Server verification is required to sign in. Please check connection.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickFillCashier = (cashier: CashierUser) => {
    const latest = loadSavedAutofill();
    const accountSlot = latest.byAccount?.[`cashier:${cashier.loginId.toLowerCase()}`];
    setLoginId(cashier.loginId);
    setSelectedCounter(cashier.assignedCounter);
    setPassword(cashier.isLocked ? '' : accountSlot?.password || '');
    setIsUnauthorizedEmail(false);
    setIsAccountLockedError(Boolean(cashier.isLocked));
    setErrorMessage(
      cashier.isLocked
        ? 'Account locked after 3 wrong password attempts. Only System Administrator can unlock this account.'
        : null
    );
  };

  const switchMode = (nextMode: 'cashier' | 'admin') => {
    const latest = loadSavedAutofill();
    const modeSlot = latest.byMode?.[nextMode];
    setLoginMode(nextMode);
    setIsUnauthorizedEmail(false);
    setIsAccountLockedError(false);
    setErrorMessage(null);

    if (nextMode === 'admin') {
      const nextId = modeSlot?.loginId || defaultAdminId;
      const accountSlot = latest.byAccount?.[`admin:${nextId.toLowerCase()}`];
      setLoginId(nextId);
      setPassword(modeSlot?.password ?? accountSlot?.password ?? '');
      setSelectedCounter(modeSlot?.selectedCounter || defaultAdminCounter);
    } else {
      const firstCashier = cashierStaffList[0];
      const nextId = modeSlot?.loginId || (firstCashier ? firstCashier.loginId : '');
      const accountSlot = nextId ? latest.byAccount?.[`cashier:${nextId.toLowerCase()}`] : undefined;
      setLoginId(nextId);
      setPassword(modeSlot?.password ?? accountSlot?.password ?? '');
      setSelectedCounter(
        modeSlot?.selectedCounter || (firstCashier ? firstCashier.assignedCounter : 'COUNTER-01 (KOL-NORTH)')
      );
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-neutral-950 to-zinc-900 flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-[490px]">
        {/* Compact Cooperative Brand Header */}
        <div className="flex items-center justify-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-full bg-[#171a1f] border-2 border-amber-400/50 overflow-hidden flex items-center justify-center shadow-lg shadow-black/50 flex-shrink-0">
            {!logoFailed ? (
              <img
                src="/assets/society-logo.png"
                alt={`${society.name} Logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-cover object-center scale-[1.07]"
              />
            ) : (
              <Store className="w-6 h-6 text-neutral-300" />
            )}
          </div>
          <div className="text-left">
            <h1 className="text-lg sm:text-xl font-black text-white tracking-tight leading-tight">
              {society.name}
            </h1>
            <p className="text-[11px] text-neutral-300 font-semibold leading-snug">
              Village : Berachampa · Dist. North 24 Parganas
            </p>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden">
          {/* Header styling */}
          {loginMode === 'admin' ? (
            <div className="bg-black text-white px-5 py-2.5 flex items-center justify-between border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="font-bold text-xs sm:text-sm text-white leading-tight">Administrator Portal</h3>
                  <p className="text-[10px] text-neutral-400 leading-tight">
                    Cashier registry &amp; security management
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-neutral-900 px-2 py-0.5 rounded text-amber-300 border border-amber-500/30">
                Admin
              </span>
            </div>
          ) : (
            <div className="bg-black text-white px-5 py-2.5 flex items-center justify-between border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-neutral-300" />
                <div>
                  <h3 className="font-bold text-xs sm:text-sm text-white leading-tight">Cashier Staff Sign In</h3>
                  <p className="text-[10px] text-neutral-400 leading-tight">
                    Point of Sale &amp; Billing Register
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-neutral-900 px-2 py-0.5 rounded text-neutral-200 border border-neutral-700">
                Counter Staff
              </span>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="px-5 pt-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-xl border border-neutral-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => switchMode('cashier')}
                className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  loginMode === 'cashier'
                    ? 'bg-black text-white shadow-sm'
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>Cashier</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('admin')}
                className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  loginMode === 'admin'
                    ? 'bg-black text-white shadow-sm'
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Admin</span>
              </button>
            </div>
          </div>

          <div className="px-5 py-3.5 space-y-2.5">
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                {loginMode === 'admin' ? 'Administrator Login' : 'Open POS Register'}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Restricted external link access — only specified authorized email IDs can open this portal.
              </p>
            </div>

            {cloudOffline && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-950 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-amber-900">Cloud Database Not Connected</div>
                    <div className="text-[10px] text-amber-800 break-words">
                      {cloudMessage || 'Server database connection is initializing or env variables are missing.'}
                    </div>
                  </div>
                </div>
                {onRetryCloud && (
                  <button
                    type="button"
                    onClick={onRetryCloud}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {(() => {
              const txMode = getTransactionMode(adminSettings);
              if (txMode === 'BOTH') return null;
              return (
                <div
                  className={`p-2 border rounded-lg text-[11px] font-semibold flex items-center gap-2 ${
                    txMode === 'STOP_ALL'
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : txMode === 'ONLY_SELL'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-indigo-50 border-indigo-300 text-indigo-900'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>
                    {txMode === 'STOP_ALL' &&
                      `Notice: All Store Transactions are halted (${adminSettings?.haltReason || 'All transactions on hold'}).`}
                    {txMode === 'ONLY_SELL' &&
                      'Notice: Only Sell mode active — POS billing open, Stock Purchases paused.'}
                    {txMode === 'ONLY_PURCHASE' &&
                      'Notice: Only Purchase mode active — Stock Purchases open, POS sales paused.'}
                  </span>
                </div>
              );
            })()}

            {supabaseSetupHint ? (
              <div className="p-3 bg-amber-50 border-2 border-amber-400 rounded-xl text-amber-950 space-y-2 animate-fadeIn">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-extrabold text-amber-950">
                      Enable Google Provider in Supabase (One-Time Setup)
                    </div>
                    <p className="text-[11px] text-amber-900 leading-snug">
                      Supabase returned <strong>“provider is not enabled”</strong> because Google Sign-In is still switched OFF in your Supabase project.
                    </p>
                  </div>
                </div>

                <ol className="text-[11px] text-amber-950 space-y-1.5 pl-4 list-decimal">
                  <li>
                    In <strong>Google Cloud Console</strong> → APIs &amp; Services → Credentials → OAuth 2.0 Web Client, add this Redirect URI:
                    {supabaseSetupHint.callbackUrl && (
                      <div className="mt-1 flex items-center gap-1.5 bg-white border border-amber-300 rounded-lg px-2 py-1">
                        <code className="text-[10px] font-mono-code text-slate-800 truncate flex-1">
                          {supabaseSetupHint.callbackUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyValue('callback', supabaseSetupHint.callbackUrl)}
                          className="text-[10px] font-bold text-neutral-900 hover:text-black flex items-center gap-0.5 flex-shrink-0 cursor-pointer"
                        >
                          {copiedField === 'callback' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedField === 'callback' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </li>
                  <li>
                    Open <strong>Supabase → Authentication → Providers → Google</strong>, switch it <strong>ON</strong>, paste your Google Client ID &amp; Secret, and click <strong>Save</strong>.
                  </li>
                  <li>
                    In <strong>Supabase → Authentication → URL Configuration</strong>, add <code className="font-mono-code bg-white/80 px-1 rounded">https://pos-soft-eta.vercel.app/**</code> under Redirect URLs.
                  </li>
                </ol>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200 flex-wrap">
                  {supabaseSetupHint.projectRef ? (
                    <a
                      href={`https://supabase.com/dashboard/project/${supabaseSetupHint.projectRef}/auth/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-900 bg-white border border-amber-300 hover:bg-amber-100 px-2.5 py-1 rounded-lg"
                    >
                      <span>Open Supabase Providers</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-black hover:bg-neutral-800 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Recheck &amp; Continue</span>
                  </button>
                </div>
              </div>
            ) : isUnauthorizedEmail ? (
              <div className="p-3.5 bg-rose-50 border-2 border-rose-400 rounded-xl text-rose-950 space-y-2 animate-fadeIn">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-rose-900 uppercase tracking-wide">
                      Restricted Google Account Access
                    </div>
                    {rejectedEmail && (
                      <div className="text-[11px] font-mono-code font-bold text-rose-700 bg-rose-100/90 px-2 py-0.5 rounded inline-block">
                        {rejectedEmail} — Not Authorized
                      </div>
                    )}
                    <p className="text-xs sm:text-sm font-bold text-rose-800 leading-snug">
                      {UNAUTHORIZED_ACCESS_MESSAGE}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-rose-200/80 gap-2 flex-wrap">
                  <a
                    href="tel:7602496460"
                    className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-rose-900 bg-rose-200/80 hover:bg-rose-200 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-rose-700" />
                    <span>Connect: 7602496460</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="text-[11px] font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Try Another Google Account
                  </button>
                </div>
              </div>
            ) : isAccountLockedError || isSelectedCashierLocked ? (
              <div className="p-3 bg-rose-50 border-2 border-rose-400 rounded-xl text-rose-950 space-y-2 animate-fadeIn">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-extrabold text-rose-900 uppercase tracking-wide">
                      Cashier Account Locked (3/3 Wrong Attempts)
                    </div>
                    <p className="text-[11px] font-semibold text-rose-800 leading-snug">
                      {errorMessage ||
                        'This cashier account is locked after 3 wrong password attempts. Only System Administrator can unlock it.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-rose-200/80 gap-2 flex-wrap">
                  <span className="text-[10px] font-bold text-rose-700">
                    Admin Console → Cashier Staff Management → Unlock
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode('admin')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-black hover:bg-neutral-800 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    <ShieldAlert className="w-3 h-3 text-amber-400" />
                    <span>Switch to Admin Login</span>
                  </button>
                </div>
              </div>
            ) : (
              errorMessage && (
                <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-[11px] text-rose-800 animate-fadeIn">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{errorMessage}</span>
                </div>
              )
            )}

            {/* Step 1: Verified Google Sign-In Gate (Replaces typed Email input) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Step 1 · Authorized Google Account
                </span>
                {verifiedGoogle && (
                  <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Verified</span>
                  </span>
                )}
              </div>

              {verifiedGoogle ? (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {verifiedGoogle.picture ? (
                      <img
                        src={verifiedGoogle.picture}
                        alt={verifiedGoogle.email}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full border border-emerald-300 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-950 truncate">
                        {verifiedGoogle.email}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold truncate">
                        Google Identity Verified · Staff Login Unlocked
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchGoogleAccount}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-bold flex-shrink-0 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Switch</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleChecking}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-white hover:bg-neutral-50 active:scale-[0.99] border-2 border-neutral-300 hover:border-black text-neutral-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {isGoogleChecking ? (
                    <>
                      <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      <span>Verifying Google Account...</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoIcon className="w-4 h-4 flex-shrink-0" />
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <form onSubmit={handleLogin} autoComplete="on" className="space-y-2.5 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Step 2 · {loginMode === 'admin' ? 'Administrator Credentials' : 'Cashier Credentials'}
                </span>
                {!verifiedGoogle && (
                  <span className="text-[10px] font-semibold text-amber-700 flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Verify Google first</span>
                  </span>
                )}
              </div>

              {/* Cashier / Admin ID */}
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1"
                >
                  {loginMode === 'admin' ? 'Administrator ID' : 'Cashier ID / Staff Code'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={loginId}
                    onChange={(e) => {
                      setLoginId(e.target.value);
                      setIsAccountLockedError(false);
                    }}
                    placeholder={loginMode === 'admin' ? 'e.g. admin' : 'e.g. subrata or priya'}
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-black font-medium"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider"
                  >
                    {loginMode === 'admin'
                      ? 'Master Admin Password'
                      : 'Password / Access PIN'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsResetModalOpen(true)}
                    className="text-[11px] font-bold text-neutral-900 hover:text-black hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Reset Password</span>
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSelectedCashierLocked}
                    placeholder={
                      isSelectedCashierLocked
                        ? 'Account locked — contact Admin...'
                        : loginMode === 'admin'
                        ? 'Enter admin password...'
                        : 'Enter your cashier PIN...'
                    }
                    className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-black font-mono-code disabled:bg-rose-50/70 disabled:text-rose-700 disabled:cursor-not-allowed"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember Autofill Checkbox */}
              <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={rememberLogin}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberLogin(checked);
                    if (!checked) {
                      try {
                        localStorage.removeItem(AUTOFILL_STORAGE_KEY);
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="w-3.5 h-3.5 rounded border-neutral-400 text-black accent-black focus:ring-black"
                />
                <span>Remember Login ID &amp; Password (auto-fill)</span>
              </label>

              {/* Submit */}
              <button
                type="submit"
                disabled={isLoading || !verifiedGoogle || isSelectedCashierLocked}
                className={`w-full py-2.5 active:scale-[0.99] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg transition-all ${
                  isSelectedCashierLocked
                    ? 'bg-rose-700 cursor-not-allowed shadow-none'
                    : !verifiedGoogle
                    ? 'bg-neutral-500 cursor-not-allowed shadow-none'
                    : 'bg-black hover:bg-neutral-800 shadow-black/25 cursor-pointer'
                }`}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Verifying Authorization...</span>
                  </span>
                ) : isSelectedCashierLocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Account Locked — Admin Unlock Required</span>
                  </>
                ) : !verifiedGoogle ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Continue with Google Above to Unlock</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>
                      {loginMode === 'admin'
                        ? 'Unlock Administrator Console'
                        : 'Unlock Register & Start Billing'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Quick Cashier Staff Logins (compact grid) */}
            {loginMode === 'cashier' && cashierStaffList.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                  Active Cashier Staff (Click to Autofill ID):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {cashierStaffList.map((cashier) => {
                    const locked = Boolean(cashier.isLocked);
                    const failed = Number(cashier.failedLoginAttempts || 0);
                    return (
                      <button
                        key={cashier.id}
                        type="button"
                        onClick={() => handleQuickFillCashier(cashier)}
                        className={`p-2 rounded-lg border flex items-center justify-between text-left transition-colors group cursor-pointer ${
                          locked
                            ? 'border-rose-300 bg-rose-50/70 hover:border-rose-500'
                            : 'border-neutral-200 hover:border-black hover:bg-neutral-100/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-neutral-900 group-hover:text-black truncate">
                            {cashier.name}
                          </div>
                          <div className="text-[10px] text-neutral-500 font-mono-code truncate">
                            ID: <strong className="text-neutral-800">{cashier.loginId}</strong>
                          </div>
                        </div>
                        {locked ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-rose-700 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded flex-shrink-0 ml-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>LOCKED</span>
                          </span>
                        ) : failed > 0 ? (
                          <span className="text-[9px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded flex-shrink-0 ml-1">
                            {failed}/3 wrong
                          </span>
                        ) : (
                          <span className="text-[9px] font-semibold text-neutral-900 bg-neutral-200/80 px-1.5 py-0.5 rounded flex-shrink-0 ml-1">
                            {cashier.staffCode}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* In Admin Mode */}
            {loginMode === 'admin' && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-1 text-amber-900">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    <span>Authorized Executive Login (ID: {defaultAdminId})</span>
                  </div>
                  <div className="text-[10px] text-amber-800">
                    Restricted to authorized external link email IDs.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const latest = loadSavedAutofill();
                    const adminSlot =
                      latest.byMode?.admin ||
                      latest.byAccount?.[`admin:${defaultAdminId.toLowerCase()}`];
                    setLoginId(adminSlot?.loginId || defaultAdminId);
                    setPassword(adminSlot?.password || '');
                    setSelectedCounter(adminSlot?.selectedCounter || defaultAdminCounter);
                    setIsUnauthorizedEmail(false);
                    setErrorMessage(null);
                  }}
                  className="text-[10px] font-bold text-amber-900 bg-amber-200/70 hover:bg-amber-200 px-2 py-1 rounded-md flex-shrink-0 cursor-pointer"
                >
                  Autofill Login
                </button>
              </div>
            )}
          </div>

          {/* Footer security banner & portal links */}
          <div className="bg-neutral-50 px-5 py-2 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-black" />
                <span>Restricted External Link</span>
              </span>
              <a
                href="/api/user-guide/download"
                download="Deganga_CADPFSCS_User_Guide.docx"
                className="text-neutral-900 hover:text-black hover:underline flex items-center gap-1 font-semibold"
                title="Download New User Guide in Microsoft Word (.docx) format"
              >
                <BookOpen className="w-3 h-3" />
                <span>User Guide (.docx)</span>
              </a>
            </div>
            <span className="text-[10px] text-neutral-500 font-medium">
              Support: 7602497460
            </span>
          </div>
        </div>
      </div>

      <ResetPasswordModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        cashiers={cashiers}
        initialAccountType={loginMode === 'admin' ? 'admin' : 'user'}
        initialLoginId={loginId}
        onPasswordUpdated={(updated) => {
          onPasswordUpdated(updated);
          if ((updated.loginId || '').toLowerCase() === loginId.trim().toLowerCase()) {
            setPassword('');
          }
          setErrorMessage(null);
        }}
      />
    </div>
  );
};
