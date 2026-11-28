import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { fetchWithWakeupRetry } from './api';

export const SUPABASE_AUTH_STORAGE_KEY = 'deganga_supabase_google_auth_v1';

export interface PublicSupabaseAuthStatus {
  configured: boolean;
  url: string;
  anonKey: string;
  callbackUrl: string;
  googleEnabled: boolean | null;
}

let cachedClient: SupabaseClient | null = null;
let cachedConfig: { url: string; anonKey: string; callbackUrl: string } | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

export async function fetchPublicSupabaseStatus(): Promise<PublicSupabaseAuthStatus> {
  const envUrl = String(import.meta.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/$/, '');
  const envAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

  try {
    const res = await fetchWithWakeupRetry('/api/auth/supabase-public-config', { method: 'GET' }, 2);
    if (res.ok) {
      const data = await res.json();
      const url = String(data?.url || envUrl || '')
        .trim()
        .replace(/\/$/, '');
      const anonKey = String(data?.anonKey || envAnonKey || '').trim();
      const callbackUrl = String(data?.callbackUrl || (url ? `${url}/auth/v1/callback` : '')).trim();
      return {
        configured: Boolean(url && anonKey),
        url,
        anonKey,
        callbackUrl,
        googleEnabled: typeof data?.googleEnabled === 'boolean' ? data.googleEnabled : null,
      };
    }
  } catch {
    // Fallback to client env vars if backend endpoint is temporarily unreachable
  }

  return {
    configured: Boolean(envUrl && envAnonKey),
    url: envUrl,
    anonKey: envAnonKey,
    callbackUrl: envUrl ? `${envUrl}/auth/v1/callback` : '',
    googleEnabled: null,
  };
}

export async function getSupabaseAuthClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  if (!initPromise) {
    initPromise = (async () => {
      const envUrl = String(import.meta.env.VITE_SUPABASE_URL || '')
        .trim()
        .replace(/\/$/, '');
      const envAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

      let cfg: { url: string; anonKey: string; callbackUrl: string } | null =
        envUrl && envAnonKey
          ? { url: envUrl, anonKey: envAnonKey, callbackUrl: `${envUrl}/auth/v1/callback` }
          : null;

      if (!cfg) {
        const status = await fetchPublicSupabaseStatus();
        if (status.configured) {
          cfg = { url: status.url, anonKey: status.anonKey, callbackUrl: status.callbackUrl };
        }
      }

      if (!cfg) return null;
      cachedConfig = cfg;
      cachedClient = createClient(cfg.url, cfg.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
          storageKey: SUPABASE_AUTH_STORAGE_KEY,
        },
      });
      return cachedClient;
    })();
  }
  const client = await initPromise;
  if (!client) {
    initPromise = null;
  }
  return client;
}

export async function getActiveSupabaseSession(): Promise<Session | null> {
  const client = await getSupabaseAuthClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

export async function signOutSupabaseAuth(): Promise<void> {
  try {
    const client = await getSupabaseAuthClient();
    if (client) {
      await client.auth.signOut({ scope: 'local' });
    }
  } catch {
    // ignore sign-out errors
  }
}

export function extractSupabaseProjectRef(supabaseUrl?: string): string | null {
  if (!supabaseUrl) return null;
  const match = supabaseUrl.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : null;
}

export async function startSupabaseGoogleSignIn(): Promise<{
  ok: boolean;
  openedExternalTab?: boolean;
  providerNotEnabled?: boolean;
  callbackUrl?: string;
  projectRef?: string | null;
  oauthUrl?: string;
  error?: string;
}> {
  const status = await fetchPublicSupabaseStatus();
  const client = await getSupabaseAuthClient();

  if (!client || !status.configured) {
    return {
      ok: false,
      error:
        'Supabase public URL or Anon Key is missing. Please ensure SUPABASE_URL and SUPABASE_ANON_KEY are configured.',
    };
  }

  const callbackUrl = status.callbackUrl || cachedConfig?.callbackUrl || '';
  const projectRef = extractSupabaseProjectRef(status.url || cachedConfig?.url);

  // Check live whether Google OAuth is enabled in Supabase BEFORE redirecting to authorize endpoint
  if (status.googleEnabled === false) {
    return {
      ok: false,
      providerNotEnabled: true,
      callbackUrl,
      projectRef,
      error:
        'Google Sign-In provider is not enabled in your Supabase project yet. Enable Google under Authentication → Providers → Google in Supabase.',
    };
  }

  // Clear any stale local session before starting a fresh Google account selection
  await client.auth.signOut({ scope: 'local' }).catch(() => {});

  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;

  const isFramed =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  if (isFramed) {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error || !data?.url) {
      return {
        ok: false,
        error: error?.message || 'Could not start Supabase Google Sign-In.',
      };
    }

    const link = document.createElement('a');
    link.href = data.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, openedExternalTab: true, oauthUrl: data.url };
  }

  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Could not start Supabase Google Sign-In.',
    };
  }

  return { ok: true };
}
