import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { api, setAuthToken, extractErrorMessage } from '../lib/api.ts';
import { auth, signInWithGoogle, signOutFirebase, syncFirebaseUserProfile } from '../lib/firebase.ts';
import type {
  User,
  CompanySettings,
  CurrencyCode,
  NotificationItem,
} from '../types/index.ts';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  settings: CompanySettings;
  theme: 'dark' | 'light';
  currency: CurrencyCode;
  usdToInrRate: number;
  notifications: NotificationItem[];
  unreadCount: number;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string, title?: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  toggleTheme: () => void;
  setTheme: (next: 'dark' | 'light') => void;
  setCurrency: (next: CurrencyCode) => void;
  notify: (message: string, type?: Toast['type']) => void;
}

const DEFAULT_SETTINGS: CompanySettings = {
  companyName: 'BASIXERA TECH',
  tagline: 'Digital Engineering & AI Product Studio',
  email: 'hello@basixeratech.com',
  phone: '+91 44 4800 9200',
  website: 'https://basixeratech.com',
  address: 'Olympia Tech Park, Guindy, Chennai, India',
  defaultCurrency: 'USD',
  usdToInrRate: 84,
  timezone: 'Asia/Kolkata',
  updatedAt: new Date().toISOString(),
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('cf_theme_v2');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem('cf_currency');
    return saved === 'INR' ? 'INR' : 'USD';
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Apply Tailwind v4 `.dark` class cleanly to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('cf_theme_v2', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('cf_currency', currency);
  }, [currency]);

  const notify = useCallback((message: string, type: Toast['type'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await api.get<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/notifications'
      );
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // ignore if signed out
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await api.get<{ settings: CompanySettings }>('/settings');
      setSettings(res.data.settings);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get<{ user: User; settings: CompanySettings }>('/auth/me');
    setUser(res.data.user);
    setSettings(res.data.settings);
  }, []);

  // Rehydrate Google Firebase auth session on boot (never stores custom JWTs in localStorage)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (fbUser && !user) {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await api.post<{ token: string; user: User }>('/auth/google', { idToken });
          if (!active) return;
          setAuthToken(res.data.token);
          setUser(res.data.user);
          await Promise.all([refreshSettings(), refreshNotifications()]);
          void syncFirebaseUserProfile({ theme, currency });
        } catch {
          setAuthToken(null);
          setUser(null);
        }
      }
      if (active) setAuthLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      await Promise.all([refreshSettings(), refreshNotifications()]);
      notify(`Welcome back, ${res.data.user.name}.`, 'success');
    },
    [notify, refreshNotifications, refreshSettings]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string, title?: string) => {
      const res = await api.post<{ token: string; user: User }>('/auth/register', {
        name,
        email,
        password,
        title,
      });
      setAuthToken(res.data.token);
      setUser(res.data.user);
      await Promise.all([refreshSettings(), refreshNotifications()]);
      notify('Account created. Welcome to ClientFlow!', 'success');
    },
    [notify, refreshNotifications, refreshSettings]
  );

  const loginWithGoogle = useCallback(async () => {
    const credential = await signInWithGoogle();
    const idToken = await credential.user.getIdToken();
    const res = await api.post<{ token: string; user: User }>('/auth/google', { idToken });
    setAuthToken(res.data.token);
    setUser(res.data.user);
    await Promise.all([refreshSettings(), refreshNotifications()]);
    void syncFirebaseUserProfile({ theme, currency });
    notify(`Signed in as ${res.data.user.name}.`, 'success');
  }, [currency, notify, refreshNotifications, refreshSettings, theme]);

  const logout = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    try {
      await signOutFirebase();
    } catch {
      // ignore if email/password session only
    }
    notify('You have been signed out.', 'info');
  }, [notify]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    },
    []
  );

  const markAllNotificationsRead = useCallback(async () => {
    await api.put('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const setTheme = useCallback(
    (next: 'dark' | 'light') => {
      setThemeState(next);
      if (user) {
        api.put('/auth/profile', { themePreference: next }).catch((e) =>
          console.warn(extractErrorMessage(e))
        );
      }
    },
    [user]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [setTheme, theme]);

  const setCurrency = useCallback(
    (next: CurrencyCode) => {
      setCurrencyState(next);
      if (user) {
        api.put('/auth/profile', { currencyPreference: next }).catch((e) =>
          console.warn(extractErrorMessage(e))
        );
      }
      notify(`Currency switched to ${next === 'INR' ? 'INR (₹)' : 'USD ($)'}.`, 'info');
    },
    [notify, user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        settings,
        theme,
        currency,
        usdToInrRate: settings.usdToInrRate || 84,
        notifications,
        unreadCount,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        refreshUser,
        refreshNotifications,
        refreshSettings,
        markNotificationRead,
        markAllNotificationsRead,
        toggleTheme,
        setTheme,
        setCurrency,
        notify,
      }}
    >
      {children}
      {/* Toast viewport */}
      <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              toast.type === 'error'
                ? 'bg-[#FCE8E6] dark:bg-[#3C1E1B] border-[#F28B82] dark:border-[#EA4335]/50 text-[#A50E0E] dark:text-[#F28B82]'
                : toast.type === 'info'
                ? 'bg-[#E8F0FE] dark:bg-[#292A2D] border-[#8AB4F8] dark:border-[#5F6368] text-[#174EA6] dark:text-[#E8EAED]'
                : 'bg-[#E6F4EA] dark:bg-[#1E3524] border-[#81C995] dark:border-[#34A853]/50 text-[#137333] dark:text-[#81C995]'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
