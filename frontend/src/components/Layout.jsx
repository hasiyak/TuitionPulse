import React, { useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const ROLE_LABELS = {
  admin: 'Admin',
  teacher: 'Teacher',
  staff: 'Card Marker',
  student: 'Student',
};

const ROLE_BADGE_TONES = {
  admin: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
  teacher: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
  staff: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
  student: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
};

export function getNavItemsForRole(role) {
  if (role === 'admin') {
    return [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'attendance', label: 'Attendance & QR', icon: QrCode },
      { id: 'classes', label: 'Classes', icon: BookOpen },
      { id: 'students', label: 'Students', icon: Users },
      { id: 'fees', label: 'Fees (LKR)', icon: CreditCard },
      { id: 'users', label: 'Teachers & Staff', icon: ShieldCheck },
      { id: 'profile', label: 'My Profile', icon: UserCog },
    ];
  }
  if (role === 'teacher') {
    return [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'attendance', label: 'Attendance & QR', icon: QrCode },
      { id: 'classes', label: 'Classes', icon: BookOpen },
      { id: 'students', label: 'Students', icon: Users },
      { id: 'fees', label: 'Fees (LKR)', icon: CreditCard },
      { id: 'lms', label: 'LMS Tutes & Videos', icon: Video },
      { id: 'profile', label: 'My Profile', icon: UserCog },
    ];
  }
  if (role === 'staff') {
    return [
      { id: 'attendance', label: 'QR Attendance', icon: QrCode },
      { id: 'fees', label: 'Fees (LKR)', icon: CreditCard },
      { id: 'students', label: 'Students', icon: Users },
      { id: 'profile', label: 'My Profile', icon: UserCog },
    ];
  }
  return [
    { id: 'portal', label: 'My QR ID & Status', icon: QrCode },
    { id: 'student-classes', label: 'My Classes', icon: BookOpen },
    { id: 'student-lms', label: 'Tutes & Recordings', icon: Video },
    { id: 'profile', label: 'My Profile', icon: UserCog },
  ];
}

function getInitials(name) {
  if (!name) return 'TP';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Layout({ activeTab, onSelectTab, pageTitle, pageSubtitle, children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = getNavItemsForRole(user?.role);
  const roleLabel = ROLE_LABELS[user?.role] || user?.role;
  const roleTone = ROLE_BADGE_TONES[user?.role] || ROLE_BADGE_TONES.teacher;

  const handleSelect = (id) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800/80">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            TuitionPulse
          </p>
          <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            A/L Institute Ops &amp; LMS
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
                  : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                  isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 p-4 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => handleSelect('profile')}
          className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
            activeTab === 'profile'
              ? 'border-indigo-300 bg-indigo-50/80 dark:border-indigo-700 dark:bg-indigo-950/50'
              : 'border-slate-200/70 bg-slate-50/80 hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white shadow-xs">
            {getInitials(user?.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {user?.full_name}
              </p>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${roleTone}`}
              >
                {roleLabel}
              </span>
            </div>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">Edit profile &amp; password</span>
              <ChevronRight className="h-3 w-3 shrink-0" />
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={logout}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="tp-ambient-bg min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/95 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      ) : null}

      {/* Main content area */}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/80">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                  {pageTitle}
                </h1>
                {pageSubtitle ? (
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {pageSubtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelect('profile')}
                className="hidden items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 sm:inline-flex"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-indigo-600 text-[10px] font-bold text-white">
                  {getInitials(user?.full_name)}
                </span>
                <span className="max-w-[120px] truncate">{user?.full_name}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${roleTone}`}>
                  {roleLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-indigo-600" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
