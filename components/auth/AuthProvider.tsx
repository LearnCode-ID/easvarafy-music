'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { onProfileChanged } from '@/lib/auth/profileSync';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  ensureProfile,
  fetchProfile,
  homeForRole,
  removeOwnAvatar,
  updateOwnProfile,
  uploadOwnAvatar,
} from '@/lib/auth/profile';
import {
  closeAuthBrowser,
  isNativeApp,
  oauthRedirectUrl,
  onNativeAuthCallback,
  passwordResetRedirectUrl,
} from '@/lib/auth/native';
import { releaseImage } from '@/lib/social/profilePage';
import { isAdminRole, type Profile, type UserRole } from '@/lib/auth/types';
import { LoginPromptDialog } from './LoginPromptDialog';

interface AuthResult {
  error?: string;
  needsEmailConfirmation?: boolean;
  destination?: string;
}

interface AuthContextValue {
  ready: boolean;
  configured: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  role: UserRole | null;
  isAdmin: boolean;
  isBanned: boolean;
  /** True when a signed-in session exists (guest playback stays allowed without it). */
  isAuthenticated: boolean;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (patch: { name?: string; avatar_url?: string | null }) => Promise<AuthResult>;
  uploadAvatar: (file: File) => Promise<AuthResult>;
  removeAvatar: () => Promise<AuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (params: {
    name: string;
    email: string;
    password: string;
  }) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  /** Returns true when authenticated; otherwise opens the "Login dulu yuk" popup. */
  requireAuth: (message?: string) => boolean;
  openLoginPrompt: (message?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email atau password salah.',
  email_not_confirmed: 'Email belum dikonfirmasi. Cek inbox email kamu dulu ya.',
  user_not_found: 'Akun dengan email ini tidak ditemukan.',
  email_exists: 'Email ini sudah terdaftar. Coba login ya.',
  user_already_exists: 'Email ini sudah terdaftar. Coba login ya.',
  weak_password: 'Password terlalu lemah. Gunakan minimal 8 karakter.',
  same_password: 'Password baru tidak boleh sama dengan password lama.',
  over_email_send_rate_limit: 'Terlalu banyak permintaan email. Coba lagi beberapa menit.',
  over_request_rate_limit: 'Terlalu banyak percobaan. Coba lagi sebentar.',
  provider_disabled: 'Login Google belum diaktifkan di project Supabase.',
};

function translateAuthError(message?: string | null, code?: string | null): string {
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  const raw = (message || '').trim();
  if (!raw) return 'Terjadi kesalahan. Coba lagi.';
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) return AUTH_ERROR_MESSAGES.invalid_credentials;
  if (lower.includes('email not confirmed')) return AUTH_ERROR_MESSAGES.email_not_confirmed;
  if (lower.includes('already registered') || lower.includes('already exists'))
    return AUTH_ERROR_MESSAGES.email_exists;
  if (lower.includes('password should be at least')) return AUTH_ERROR_MESSAGES.weak_password;
  if (lower.includes('rate limit')) return AUTH_ERROR_MESSAGES.over_request_rate_limit;
  if (lower.includes('provider is not enabled')) return AUTH_ERROR_MESSAGES.provider_disabled;
  return raw;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptMessage, setPromptMessage] = useState<string | undefined>(undefined);
  const handledCallbackRef = useRef<string | null>(null);

  const activeUserRef = useRef<string | null>(null);
  const profileRequest = useRef(0);
  const loadProfile = useCallback(async (uid: string | null) => {
    const request = ++profileRequest.current;
    if (!uid || !isSupabaseConfigured) {
      setProfile(null);
      return null;
    }
    const next = (await fetchProfile(uid)) ?? (await ensureProfile());
    if (activeUserRef.current !== uid || request !== profileRequest.current) {
      releaseImage(next?.avatar_url);
      return null;
    }
    setProfile((previous) => {
      releaseImage(previous?.avatar_url);
      return next;
    });
    return next;
  }, []);

  const applySessionUser = useCallback(
    async (session: { user: { id: string; email?: string | null } } | null) => {
      if (!session?.user) {
        activeUserRef.current = null;
        setUserId(null);
        setEmail(null);
        setProfile((previous) => {
          releaseImage(previous?.avatar_url);
          return null;
        });
        return;
      }
      if (activeUserRef.current !== session.user.id)
        setProfile((previous) => {
          releaseImage(previous?.avatar_url);
          return null;
        });
      activeUserRef.current = session.user.id;
      setUserId(session.user.id);
      setEmail(session.user.email ?? null);
      const nextProfile = await loadProfile(session.user.id);
      if (nextProfile?.is_banned) {
        setPromptMessage('Akun kamu sedang diblokir. Hubungi admin Easvarafy ya.');
        setPromptOpen(true);
        await supabase.auth.signOut();
      }
    },
    [loadProfile]
  );

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return null;
    }
    // Refresh only: do not attempt account creation if a background read fails.
    const request = ++profileRequest.current;
    const next = await fetchProfile(userId);
    if (activeUserRef.current !== userId || request !== profileRequest.current) {
      releaseImage(next?.avatar_url);
      return null;
    }
    if (!next) return null; // Keep the last confirmed profile during network errors.
    setProfile(previous => { releaseImage(previous?.avatar_url); return next; });
    if (next.is_banned) await supabase.auth.signOut();
    return next;
  }, [userId]);

  useEffect(() => {
    if (!ready || !userId || !isSupabaseConfigured) return;
    let active = true, pending = false;
    const refresh = () => {
      if (!active || pending || document.visibilityState === 'hidden') return;
      pending = true;
      void refreshProfile().catch(() => {}).finally(() => { pending = false; });
    };
    // Realtime is an accelerator only; polling/focus also work when the
    // profiles table isn't included in Supabase's realtime publication.
    const channel = supabase.channel(`own-profile-sync:${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` }, refresh).subscribe();
    const off = onProfileChanged(userId, refresh);
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false; clearInterval(timer); off(); void supabase.removeChannel(channel);
      window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [ready, userId, refreshProfile]);

  const updateProfile = useCallback(
    async (patch: { name?: string; avatar_url?: string | null }): Promise<AuthResult> => {
      const result = await updateOwnProfile(patch);
      if (result.error) return { error: result.error };
      if (result.profile !== undefined) {
        setProfile((previous) => {
          if (result.profile?.id !== activeUserRef.current) return previous;
          releaseImage(previous?.avatar_url);
          return result.profile ?? null;
        });
      } else {
        await refreshProfile();
      }
      return {};
    },
    [refreshProfile]
  );

  const uploadAvatar = useCallback(
    async (file: File): Promise<AuthResult> => {
      const result = await uploadOwnAvatar(file);
      if (result.error) return { error: result.error };
      if (result.profile !== undefined) {
        setProfile((previous) => {
          if (result.profile?.id !== activeUserRef.current) return previous;
          releaseImage(previous?.avatar_url);
          return result.profile ?? null;
        });
      } else {
        await refreshProfile();
      }
      return {};
    },
    [refreshProfile]
  );

  const removeAvatar = useCallback(async (): Promise<AuthResult> => {
    const result = await removeOwnAvatar();
    if (result.error) return { error: result.error };
    if (result.profile !== undefined) {
      setProfile((previous) => {
        if (result.profile?.id !== activeUserRef.current) return previous;
        releaseImage(previous?.avatar_url);
        return result.profile ?? null;
      });
    } else {
      await refreshProfile();
    }
    return {};
  }, [refreshProfile]);

  // Bootstrap session + subscribe to auth changes.
  useEffect(() => {
    if (!isSupabaseConfigured) {
      queueMicrotask(() => setReady(true));
      return;
    }
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        await applySessionUser(data.session);
      } finally {
        if (!cancelled) setReady(true);
      }
    };
    void bootstrap();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySessionUser(session);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [applySessionUser]);

  /** Exchange a PKCE `code` coming from Supabase (web callback or APK deep link). */
  const exchangeCode = useCallback(
    async (code: string) => {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error)
        return {
          error: translateAuthError(error.message, error.code),
        } as AuthResult;
      const nextProfile = (await loadProfile(data.user?.id ?? null)) ?? (await ensureProfile());
      const target = homeForRole(nextProfile?.role ?? 'user');
      return { destination: target } as AuthResult;
    },
    [loadProfile]
  );

  // APK deep link: com.easvarafy.app://auth/callback?code=...
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const handle = async (url: string) => {
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        const errorDescription =
          parsed.searchParams.get('error_description') || parsed.searchParams.get('error');
        if (errorDescription) return;
        if (!code || handledCallbackRef.current === code) return;
        handledCallbackRef.current = code;
        const result = await exchangeCode(code);
        await closeAuthBrowser();
        router.replace(result.destination || '/');
      } catch {
        /* ignore malformed deep links */
      }
    };

    const cleanup = onNativeAuthCallback(handle);

    // Cold start from a deep link (app was closed).
    if (isNativeApp()) {
      void (async () => {
        try {
          const { App } = await import('@capacitor/app');
          const launch = await App.getLaunchUrl();
          if (launch?.url) await handle(launch.url);
        } catch {
          /* no launch url */
        }
      })();
    }

    return cleanup;
  }, [exchangeCode, router]);

  const signInWithEmail = useCallback(
    async (emailInput: string, password: string) => {
      if (!isSupabaseConfigured)
        return {
          error: 'Supabase belum dikonfigurasi. Isi .env.local dulu ya.',
        } as AuthResult;

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailInput.trim().toLowerCase(),
        password,
      });
      if (error)
        return {
          error: translateAuthError(error.message, error.code),
        } as AuthResult;

      const nextProfile = (await loadProfile(data.user?.id ?? null)) ?? (await ensureProfile());
      if (nextProfile?.is_banned)
        return {
          error: 'Akun kamu sedang diblokir. Hubungi admin Easvarafy ya.',
        } as AuthResult;

      return {
        destination: homeForRole(nextProfile?.role ?? 'user'),
      } as AuthResult;
    },
    [loadProfile]
  );

  const signUpWithEmail = useCallback(
    async ({
      name,
      email: emailInput,
      password,
    }: {
      name: string;
      email: string;
      password: string;
    }) => {
      if (!isSupabaseConfigured)
        return {
          error: 'Supabase belum dikonfigurasi. Isi .env.local dulu ya.',
        } as AuthResult;

      const normalizedEmail = emailInput.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: { name: name.trim(), full_name: name.trim() },
          emailRedirectTo:
            typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined,
        },
      });
      if (error)
        return {
          error: translateAuthError(error.message, error.code),
        } as AuthResult;

      // With email confirmation enabled there is no session yet — the profile row
      // is created right here (RLS allows insert for own id) and confirmed later.
      if (data.session?.user) {
        await ensureProfile({ name: name.trim() });
        return {
          destination: '/',
          needsEmailConfirmation: false,
        } as AuthResult;
      }

      // Try to pre-create the profile row so the admin panel sees the account.
      if (data.user?.id) {
        await supabase.from('profiles').insert({
          id: data.user.id,
          email: normalizedEmail,
          name: name.trim(),
          role: 'user',
        });
      }
      return {
        needsEmailConfirmation: true,
        destination: '/login',
      } as AuthResult;
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured)
      return {
        error: 'Supabase belum dikonfigurasi. Isi .env.local dulu ya.',
      } as AuthResult;

    const redirectTo = oauthRedirectUrl('/auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error)
      return {
        error: translateAuthError(error.message, error.code),
      } as AuthResult;
    if (!data?.url) return { error: 'Tidak bisa memulai login Google.' } as AuthResult;

    if (isNativeApp()) {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: data.url, presentationStyle: 'popover' });
      return {} as AuthResult;
    }

    window.location.href = data.url;
    return {} as AuthResult;
  }, []);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) await supabase.auth.signOut();
    setProfile(null);
    setUserId(null);
    setEmail(null);
    router.replace('/');
  }, [router]);

  const sendPasswordReset = useCallback(async (emailInput: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' } as AuthResult;
    const { error } = await supabase.auth.resetPasswordForEmail(emailInput.trim().toLowerCase(), {
      redirectTo: passwordResetRedirectUrl(),
    });
    if (error)
      return {
        error: translateAuthError(error.message, error.code),
      } as AuthResult;
    return {} as AuthResult;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' } as AuthResult;
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      return {
        error: translateAuthError(error.message, error.code),
      } as AuthResult;
    return {} as AuthResult;
  }, []);

  const openLoginPrompt = useCallback((message?: string) => {
    setPromptMessage(message);
    setPromptOpen(true);
  }, []);

  const isAuthenticated = Boolean(userId);
  const requireAuth = useCallback(
    (message?: string) => {
      if (isAuthenticated) return true;
      setPromptMessage(message);
      setPromptOpen(true);
      return false;
    },
    [isAuthenticated]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      configured: isSupabaseConfigured,
      userId,
      email,
      profile,
      role: profile?.role ?? (isAuthenticated ? 'user' : null),
      isAdmin: isAdminRole(profile?.role),
      isBanned: Boolean(profile?.is_banned),
      isAuthenticated,
      refreshProfile,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
      sendPasswordReset,
      updatePassword,
      requireAuth,
      openLoginPrompt,
    }),
    [
      ready,
      userId,
      email,
      profile,
      isAuthenticated,
      refreshProfile,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
      sendPasswordReset,
      updatePassword,
      requireAuth,
      openLoginPrompt,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <LoginPromptDialog
        open={promptOpen}
        message={promptMessage}
        onClose={() => setPromptOpen(false)}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
