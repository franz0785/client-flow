import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { api, extractErrorMessage } from '../lib/api.ts';
import { ArcticLoginScene } from '../components/three/ArcticLoginScene.tsx';

type Mode = 'login' | 'register' | 'forgot';

const REMEMBER_KEY = 'cf_remember_email';

export function AuthPage() {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, notify } = useApp();

  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem(REMEMBER_KEY) || '');
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem(REMEMBER_KEY)));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const fillDemoCredentials = () => {
    setMode('login');
    setEmail('demo@clientflow.com');
    setPassword('Demo@12345');
    setError('');
    setInfoMessage('Demo credentials filled. Click Sign In to launch ClientFlow.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        if (rememberMe) localStorage.setItem(REMEMBER_KEY, email);
        else localStorage.removeItem(REMEMBER_KEY);
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        await registerWithEmail(name, email, password, title);
      } else {
        const res = await api.post<{ message: string }>('/auth/forgot-password', { email });
        setInfoMessage(res.data.message);
        notify('Password reset request queued.', 'info');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to complete request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(extractErrorMessage(err, 'Google Sign-In was cancelled or failed.'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const authInputCls =
    'w-full rounded-lg border border-[#DADCE0] bg-white px-3.5 py-2.5 text-sm text-[#202124] placeholder:text-[#80868B] focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/25 focus:border-[#1A73E8] transition-all';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#F8F9FA] flex flex-col">
      {/* Bright Google-colored 3D scene */}
      <ArcticLoginScene />

      {/* Subtle readability wash on right side */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F8F9FA]/10 via-[#F8F9FA]/35 to-[#F8F9FA]/90" />

      {/* Top minimal brand bar */}
      <header className="relative z-10 flex items-center justify-between px-6 sm:px-10 py-6">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-white border border-[#DADCE0] flex items-center justify-center shadow-sm">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M4 7L12 3L20 7L12 11L4 7Z" fill="#4285F4" />
              <path d="M4 12L12 16L20 12" stroke="#34A853" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 17L12 21L20 17" stroke="#FBBC04" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="12" cy="7" r="1.4" fill="#EA4335" />
            </svg>
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-[#202124]">
            ClientFlow
          </span>
        </div>
        <span className="hidden sm:inline text-xs font-medium text-[#5F6368] tracking-wide">
          BASIXERA TECH
        </span>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 grid lg:grid-cols-12 items-center px-6 sm:px-10 lg:px-16 pb-10 gap-10 max-w-[1440px] w-full mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="hidden lg:block lg:col-span-6 xl:col-span-7 pr-8"
        >
          <div className="flex items-center gap-1.5 mb-4">
            <span className="h-1.5 w-8 rounded-full bg-[#4285F4]" />
            <span className="h-1.5 w-5 rounded-full bg-[#EA4335]" />
            <span className="h-1.5 w-5 rounded-full bg-[#FBBC04]" />
            <span className="h-1.5 w-6 rounded-full bg-[#34A853]" />
          </div>
          <h1 className="text-4xl xl:text-5xl font-semibold tracking-tight text-[#202124] leading-tight text-balance">
            Manage every client project with clarity and speed.
          </h1>
          <p className="mt-4 text-base text-[#5F6368] max-w-lg leading-relaxed">
            From first enquiry and follow-up reminders to milestones, documents, and dual-currency USD/INR reports — organized in one clean, familiar workspace.
          </p>
        </motion.div>

        {/* Clean Google Sign-In Card */}
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 xl:col-span-5 w-full max-w-md mx-auto lg:ml-auto lg:mr-0 rounded-2xl border border-[#DADCE0] bg-white/96 p-7 sm:p-8 shadow-[0_8px_30px_rgba(60,64,67,0.12)] overflow-hidden relative"
        >
          {/* Classic 4-color top bar */}
          <div className="absolute top-0 left-0 right-0 h-1 grid grid-cols-4">
            <span className="bg-[#4285F4]" />
            <span className="bg-[#EA4335]" />
            <span className="bg-[#FBBC04]" />
            <span className="bg-[#34A853]" />
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-[#202124]">
            {mode === 'login'
              ? 'Sign in to ClientFlow'
              : mode === 'register'
              ? 'Create your account'
              : 'Reset password'}
          </h2>
          <p className="mt-1.5 text-sm text-[#5F6368]">
            {mode === 'login'
              ? 'Access the BASIXERA TECH delivery workspace.'
              : mode === 'register'
              ? 'Start managing clients, projects, and tasks.'
              : 'Enter your email address to receive recovery steps.'}
          </p>

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={googleBusy || submitting}
                className="mt-6 w-full flex items-center justify-center gap-3 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] py-2.5 px-4 text-sm font-medium text-[#202124] transition-colors cursor-pointer disabled:opacity-50"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                </svg>
                <span>{googleBusy ? 'Connecting Google…' : 'Continue with Google'}</span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="flex-1 h-px bg-[#DADCE0]" />
                <span className="text-xs text-[#5F6368]">or with email</span>
                <div className="flex-1 h-px bg-[#DADCE0]" />
              </div>
            </>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-[#F28B82] bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#A50E0E]">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 rounded-lg border border-[#8AB4F8] bg-[#E8F0FE] px-3.5 py-2.5 text-xs text-[#174EA6]">
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Full Name</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" className={authInputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Job Title</label>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project Manager" className={authInputCls} />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className={authInputCls}
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Password</label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={mode === 'register' ? 8 : 1}
                    className={`${authInputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5F6368] hover:text-[#202124] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 text-[#5F6368] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#DADCE0] accent-[#1A73E8]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#1A73E8] hover:bg-[#1765CC] disabled:opacity-50 py-2.5 px-4 text-sm font-medium text-white shadow-sm transition-all cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Please wait…'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                  ? 'Create Account'
                  : 'Send Reset Instructions'}
              </span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#202124]">Demo Account</p>
                <p className="text-[11px] font-mono text-[#5F6368] truncate">
                  demo@clientflow.com · Demo@12345
                </p>
              </div>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="rounded-lg border border-[#DADCE0] bg-white hover:bg-[#E8F0FE] hover:border-[#1A73E8]/40 px-3 py-1.5 text-xs font-medium text-[#1A73E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Fill Demo
              </button>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-[#5F6368]">
            {mode === 'login' ? (
              <>
                New to ClientFlow?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
                >
                  Create account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
                >
                  Back to sign in
                </button>
              </>
            )}
          </p>
        </motion.div>
      </main>
    </div>
  );
}
