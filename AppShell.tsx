import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  Inbox,
  CalendarClock,
  FolderKanban,
  CheckSquare,
  FileText,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  ChevronLeft,
  Menu,
  X,
  Check,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext.tsx';
import { api } from '../../lib/api.ts';
import { formatDate, humanizeLabel } from '../../lib/format.ts';
import { Avatar } from '../ui/Primitives.tsx';

const NAV_ITEMS = [
  { to: '/dashboard', moduleKey: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, accentClass: 'text-[#1A73E8] dark:text-[#8AB4F8]', pillBg: 'bg-[#E8F0FE] dark:bg-[#8AB4F8]/16', dotHex: '#1A73E8' },
  { to: '/clients', moduleKey: 'clients', label: 'Clients', icon: Users, accentClass: 'text-[#1967D2] dark:text-[#8AB4F8]', pillBg: 'bg-[#E8F0FE] dark:bg-[#8AB4F8]/16', dotHex: '#4285F4' },
  { to: '/enquiries', moduleKey: 'enquiries', label: 'Enquiries', icon: Inbox, accentClass: 'text-[#D93025] dark:text-[#F28B82]', pillBg: 'bg-[#FCE8E6] dark:bg-[#F28B82]/16', dotHex: '#EA4335' },
  { to: '/followups', moduleKey: 'followups', label: 'Follow-ups', icon: CalendarClock, accentClass: 'text-[#E37400] dark:text-[#FDD663]', pillBg: 'bg-[#FEF7E0] dark:bg-[#FDD663]/16', dotHex: '#FBBC04' },
  { to: '/projects', moduleKey: 'projects', label: 'Projects', icon: FolderKanban, accentClass: 'text-[#1E8E3E] dark:text-[#81C995]', pillBg: 'bg-[#E6F4EA] dark:bg-[#81C995]/16', dotHex: '#34A853' },
  { to: '/tasks', moduleKey: 'tasks', label: 'Tasks', icon: CheckSquare, accentClass: 'text-[#188038] dark:text-[#81C995]', pillBg: 'bg-[#E6F4EA] dark:bg-[#81C995]/16', dotHex: '#1E8E3E' },
  { to: '/documents', moduleKey: 'documents', label: 'Documents', icon: FileText, accentClass: 'text-[#1A73E8] dark:text-[#8AB4F8]', pillBg: 'bg-[#E8F0FE] dark:bg-[#8AB4F8]/16', dotHex: '#4285F4' },
  { to: '/reports', moduleKey: 'reports', label: 'Reports', icon: BarChart3, accentClass: 'text-[#5F6368] dark:text-[#BDC1C6]', pillBg: 'bg-[#F1F3F4] dark:bg-[#35363A]', dotHex: '#5F6368' },
  { to: '/settings', moduleKey: 'settings', label: 'Settings', icon: Settings, accentClass: 'text-[#5F6368] dark:text-[#9AA0A6]', pillBg: 'bg-[#F1F3F4] dark:bg-[#35363A]', dotHex: '#5F6368' },
] as const;

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  path: string;
}

interface SearchResults {
  clients: SearchHit[];
  enquiries: SearchHit[];
  projects: SearchHit[];
  tasks: SearchHit[];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    settings,
    theme,
    currency,
    notifications,
    unreadCount,
    toggleTheme,
    setCurrency,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults>({
    clients: [],
    enquiries: [],
    projects: [],
    tasks: [],
  });
  const [searching, setSearching] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    if (!query.trim()) {
      setSearchResults({ clients: [], enquiries: [], projects: [], tasks: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get<SearchResults>(`/search?q=${encodeURIComponent(query.trim())}`);
        setSearchResults(res.data);
      } catch {
        // ignore transient search errors
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const pathSeg = location.pathname.split('/').filter(Boolean);
  const activeModule = pathSeg[0] || 'dashboard';
  const breadcrumb = pathSeg.length
    ? pathSeg.map((s) => (s.includes('_') ? 'Details' : humanizeLabel(s))).join(' / ')
    : 'Dashboard';

  const hasSearchHits =
    searchResults.clients.length +
      searchResults.enquiries.length +
      searchResults.projects.length +
      searchResults.tasks.length >
    0;

  return (
    <div
      data-module={activeModule}
      className="min-h-screen flex bg-[#F8F9FA] dark:bg-[#202124] text-[#202124] dark:text-[#E8EAED]"
    >
      {/* Mobile backdrop */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-[#202124]/45 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Clean Google Workspace Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col border-r border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#DADCE0] dark:border-[#3C4043] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#F8F9FA] dark:bg-[#35363A] border border-[#DADCE0] dark:border-[#5F6368]/60 flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M4 7L12 3L20 7L12 11L4 7Z" fill="#4285F4" />
                <path d="M4 12L12 16L20 12" stroke="#34A853" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 17L12 21L20 17" stroke="#FBBC04" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="7" r="1.4" fill="#EA4335" />
              </svg>
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <span className="block font-display font-bold text-base tracking-tight text-[#202124] dark:text-[#E8EAED] truncate">
                  ClientFlow
                </span>
                <span className="block text-[11px] text-[#5F6368] dark:text-[#9AA0A6] truncate">
                  {settings.companyName}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-full text-[#5F6368] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, accentClass, pillBg, dotHex }) => {
            const isActive =
              location.pathname === to || location.pathname.startsWith(`${to}/`);
            return (
              <NavLink
                key={to}
                to={to}
                title={collapsed ? label : undefined}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? `${accentClass}`
                    : 'text-[#5F6368] dark:text-[#BDC1C6] hover:text-[#202124] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#35363A]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="google-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className={`absolute inset-0 rounded-full ${pillBg}`}
                  />
                )}
                <Icon
                  className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                    isActive ? accentClass : 'text-[#5F6368] dark:text-[#9AA0A6]'
                  }`}
                />
                {!collapsed && <span className="relative z-10 truncate">{label}</span>}
                {!collapsed && isActive && (
                  <span
                    className="relative z-10 ml-auto h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: dotHex }}
                  />
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Collapse control */}
        <div className="hidden lg:flex p-3 border-t border-[#DADCE0] dark:border-[#3C4043]">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-full text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer"
          >
            <ChevronLeft
              className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
            />
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-full text-[#5F6368] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate flex items-center gap-2">
              <span
                className="hidden sm:inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--mod-accent)' }}
              />
              {breadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-full border border-[#DADCE0] dark:border-[#5F6368]/60 bg-[#F1F3F4] dark:bg-[#202124] hover:bg-white dark:hover:bg-[#35363A] px-3.5 py-1.5 text-xs text-[#5F6368] dark:text-[#BDC1C6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-[#80868B] dark:text-[#9AA0A6] ml-1">
                ⌘K
              </kbd>
            </button>

            {/* USD / INR Switcher */}
            <div
              className="flex items-center p-0.5 rounded-full border border-[#DADCE0] dark:border-[#5F6368]/60 bg-[#F1F3F4] dark:bg-[#202124]"
              role="group"
              aria-label="Currency selector"
            >
              {(['USD', 'INR'] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => setCurrency(code)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-full transition-all cursor-pointer whitespace-nowrap ${
                    currency === code
                      ? 'bg-[#1A73E8] text-white shadow-sm'
                      : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white'
                  }`}
                >
                  {code === 'USD' ? '$ USD' : '₹ INR'}
                </button>
              ))}
            </div>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-full border border-[#DADCE0] dark:border-[#5F6368]/60 bg-white dark:bg-[#292A2D] text-[#5F6368] dark:text-[#BDC1C6] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#FDD663]" /> : <Moon className="h-4 w-4 text-[#5F6368]" />}
            </button>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-full border border-[#DADCE0] dark:border-[#5F6368]/60 bg-white dark:bg-[#292A2D] text-[#5F6368] dark:text-[#BDC1C6] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-[#EA4335] text-[10px] font-mono font-semibold text-white flex items-center justify-center shadow-sm">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] shadow-xl overflow-hidden z-50"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[#DADCE0] dark:border-[#3C4043]">
                      <span className="text-sm font-semibold text-[#202124] dark:text-[#E8EAED]">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllNotificationsRead}
                          className="text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                          You are all caught up.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={async () => {
                              if (!n.read) await markNotificationRead(n.id);
                              setNotifOpen(false);
                              navigate(n.targetPath || '/dashboard');
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-[#F8F9FA] dark:hover:bg-[#35363A] transition-colors cursor-pointer ${
                              !n.read ? 'bg-[#E8F0FE]/60 dark:bg-[#8AB4F8]/10' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#202124] dark:text-[#E8EAED] truncate">
                                {n.title}
                              </span>
                              <span className="text-[11px] font-mono text-[#5F6368] dark:text-[#9AA0A6] shrink-0">
                                {formatDate(n.createdAt, 'MMM d')}
                              </span>
                            </div>
                            <p className="text-xs text-[#5F6368] dark:text-[#BDC1C6] mt-0.5 line-clamp-2">
                              {n.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile dropdown */}
            {user && (
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setProfileOpen((o) => !o)}
                  className="flex items-center gap-2 rounded-full p-1 pr-2.5 hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer shrink-0"
                >
                  <Avatar src={user.avatarUrl} name={user.name} size="sm" />
                  <span className="hidden md:block text-xs font-medium text-[#202124] dark:text-[#E8EAED] max-w-[120px] truncate">
                    {user.name}
                  </span>
                </button>
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 mt-2 w-56 rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] shadow-xl py-1.5 z-50"
                    >
                      <div className="px-4 py-2.5 border-b border-[#DADCE0] dark:border-[#3C4043]">
                        <p className="text-sm font-semibold text-[#202124] dark:text-[#E8EAED] truncate">
                          {user.name}
                        </p>
                        <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] truncate">
                          {user.email} · {humanizeLabel(user.role)}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/settings');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#202124] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] cursor-pointer"
                      >
                        <Settings className="h-4 w-4 text-[#5F6368] dark:text-[#9AA0A6]" /> Profile & Settings
                      </button>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          void logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#D93025] dark:text-[#F28B82] hover:bg-[#FCE8E6] dark:hover:bg-[#EA4335]/12 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4" /> Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Global Search Modal */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4 bg-[#202124]/45 backdrop-blur-[2px]"
            onClick={() => setSearchOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-xl rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 px-4 py-3 border-b border-[#DADCE0] dark:border-[#3C4043]">
                <Search className="h-4 w-4 text-[#1A73E8] dark:text-[#8AB4F8] shrink-0" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search clients, enquiries, projects, tasks…"
                  className="flex-1 bg-transparent text-sm text-[#202124] dark:text-[#E8EAED] placeholder:text-[#80868B] focus:outline-none"
                />
                <button
                  onClick={() => setSearchOpen(false)}
                  className="text-xs font-mono text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-white cursor-pointer"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2">
                {!query.trim() ? (
                  <p className="px-3 py-8 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                    Type to search across Clients, Enquiries, Projects, and Tasks.
                  </p>
                ) : searching ? (
                  <p className="px-3 py-8 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                    Searching…
                  </p>
                ) : !hasSearchHits ? (
                  <p className="px-3 py-8 text-center text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                    No matches found for "{query}".
                  </p>
                ) : (
                  (
                    [
                      ['Clients', searchResults.clients],
                      ['Enquiries', searchResults.enquiries],
                      ['Projects', searchResults.projects],
                      ['Tasks', searchResults.tasks],
                    ] as const
                  ).map(([label, items]) =>
                    items.length > 0 ? (
                      <div key={label} className="mb-3 last:mb-0">
                        <div className="px-3 py-1 text-xs font-semibold text-[#1A73E8] dark:text-[#8AB4F8]">
                          {label}
                        </div>
                        {items.map((hit) => (
                          <button
                            key={hit.id}
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(hit.path);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer"
                          >
                            <div className="text-sm font-medium text-[#202124] dark:text-[#E8EAED] truncate">
                              {hit.title}
                            </div>
                            <div className="text-xs text-[#5F6368] dark:text-[#9AA0A6] truncate">
                              {hit.subtitle}
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : null
                  )
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
