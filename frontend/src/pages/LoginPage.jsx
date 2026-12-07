import React, { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CreditCard,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getApiErrorMessage } from '../utils/formatters';

const DEMO_ACCOUNTS = [
  {
    label: 'Teacher',
    email: 'teacher@tuitionpulse.lk',
    roleHint: 'Classes, LMS & Payouts',
    icon: GraduationCap,
  },
  {
    label: 'Staff / Card Marker',
    email: 'staff@tuitionpulse.lk',
    roleHint: 'QR Scan, Fees & Alerts',
    icon: UserCheck,
  },
  {
    label: 'Student',
    email: 'student1@tuitionpulse.lk',
    roleHint: 'QR Pass, Classes & LMS',
    icon: Users,
  },
  {
    label: 'Admin',
    email: 'admin@tuitionpulse.lk',
    roleHint: 'Institute & Staff Ops',
    icon: ShieldCheck,
  },
];

const HIGHLIGHTS = [
  {
    title: 'Instant QR Gate Check-In',
    desc: 'Live webcam & scanner check-in with automatic unpaid LKR fee warnings.',
    icon: QrCode,
  },
  {
    title: 'Institute vs. Teacher Split',
    desc: 'Real-time LKR monthly revenue tracking with configurable commission %.',
    icon: CreditCard,
  },
  {
    title: 'Parent Absentee Alerts',
    desc: 'One-click WhatsApp parent links and email logs for absent students.',
    icon: BellRing,
  },
  {
    title: 'Class Tutes & Recordings',
    desc: 'Organized PDF tute downloads and YouTube/Drive video links by month.',
    icon: Video,
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState('teacher@tuitionpulse.lk');
  const [password, setPassword] = useState('Pulse@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleQuickFill = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Pulse@2026');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="tp-ambient-bg relative flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      {/* Top-right theme switcher */}
      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 shadow-card backdrop-blur-xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-4 w-4 text-amber-400" />
              Light Mode
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-indigo-600" />
              Dark Mode
            </>
          )}
        </button>
      </div>

      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-elevated backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:grid-cols-12">
        {/* Left Creative Showcase Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-7 text-white sm:p-10 lg:col-span-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -right-12 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl"
          />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-indigo-100 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Sri Lankan A/L Tuition Operations
            </div>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/30">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">TuitionPulse</h1>
                <p className="text-xs text-indigo-200/90">
                  Attendance, LKR Fee Splits &amp; Student LMS
                </p>
              </div>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-slate-300">
              Built for modern Sri Lankan A/L tuition institutes — unite QR gate scanning,
              card-marking fee receipts, WhatsApp parent alerts, and class tutes in one workspace.
            </p>

            <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Icon className="h-4 w-4 text-indigo-300" />
                      {item.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mini Stats Preview Card */}
          <div className="relative z-10 mt-7 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-xs backdrop-blur-xs">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                Live Institute Snapshot
              </p>
              <p className="mt-0.5 font-semibold text-white">
                Combined Maths · Physics · Chemistry
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-bold text-emerald-300">80% / 20%</p>
              <p className="text-[10px] text-slate-400">Teacher / Institute</p>
            </div>
          </div>
        </div>

        {/* Right Elevated Sign-In Card */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-6">
          <div className="mb-6">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Sign in to your workspace
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter your institute credentials or pick a demo role below
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                {error}
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@tuitionpulse.lk"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick-fill Demo Accounts */}
          <div className="mt-7 border-t border-slate-200/80 pt-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Quick-Fill Demo Accounts
              </p>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Pulse@2026
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const Icon = acct.icon;
                const isSelected = email.toLowerCase() === acct.email;
                return (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => handleQuickFill(acct.email)}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/80 shadow-xs dark:border-indigo-500 dark:bg-indigo-950/50'
                        : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg shadow-xs ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-indigo-600 dark:bg-slate-800 dark:text-indigo-400'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {acct.label}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {acct.roleHint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
