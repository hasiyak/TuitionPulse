import React from 'react';

const TONE_MAP = {
  indigo: {
    icon: 'bg-gradient-to-br from-indigo-500/15 to-violet-500/15 text-indigo-600 ring-1 ring-indigo-500/20 dark:from-indigo-500/25 dark:to-violet-500/20 dark:text-indigo-300',
    bar: 'from-indigo-500 to-violet-500',
  },
  emerald: {
    icon: 'bg-gradient-to-br from-emerald-500/15 to-teal-500/15 text-emerald-600 ring-1 ring-emerald-500/20 dark:from-emerald-500/25 dark:to-teal-500/20 dark:text-emerald-300',
    bar: 'from-emerald-500 to-teal-500',
  },
  amber: {
    icon: 'bg-gradient-to-br from-amber-500/15 to-orange-500/15 text-amber-600 ring-1 ring-amber-500/20 dark:from-amber-500/25 dark:to-orange-500/20 dark:text-amber-300',
    bar: 'from-amber-500 to-orange-500',
  },
  rose: {
    icon: 'bg-gradient-to-br from-rose-500/15 to-pink-500/15 text-rose-600 ring-1 ring-rose-500/20 dark:from-rose-500/25 dark:to-pink-500/20 dark:text-rose-300',
    bar: 'from-rose-500 to-pink-500',
  },
  sky: {
    icon: 'bg-gradient-to-br from-sky-500/15 to-cyan-500/15 text-sky-600 ring-1 ring-sky-500/20 dark:from-sky-500/25 dark:to-cyan-500/20 dark:text-sky-300',
    bar: 'from-sky-500 to-cyan-500',
  },
};

export default function StatCard({ title, value, subtitle, icon: Icon, tone = 'indigo' }) {
  const palette = TONE_MAP[tone] || TONE_MAP.indigo;
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-card backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/95">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-85 ${palette.bar}`}
      />
      <div className="flex items-start justify-between gap-4 pt-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {value}
          </p>
          {subtitle ? (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          ) : null}
        </div>
        {Icon ? (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${palette.icon}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
