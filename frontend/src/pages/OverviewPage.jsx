import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CreditCard,
  QrCode,
  TrendingUp,
  Users,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import { formatDate, formatLKR, getApiErrorMessage, getCurrentMonth } from '../utils/formatters';

export default function OverviewPage({ onOpenSession }) {
  const [month, setMonth] = useState(() => getCurrentMonth());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/analytics/overview', { params: { month } });
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load analytics overview.'));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  return (
    <div className="space-y-6">
      {/* Month Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Institute Performance Summary
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time student attendance, LKR monthly collections, and class metrics
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Billing Month:
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              title="Total Students"
              value={data.total_students}
              subtitle="Registered A/L profiles"
              icon={Users}
              tone="indigo"
            />
            <StatCard
              title="Active Classes"
              value={data.total_classes}
              subtitle="Running batches"
              icon={BookOpen}
              tone="sky"
            />
            <StatCard
              title="Monthly Revenue"
              value={formatLKR(data.monthly_revenue_lkr)}
              subtitle={`Collected in ${data.billing_month}`}
              icon={CreditCard}
              tone="emerald"
            />
            <StatCard
              title="Unpaid Fees"
              value={data.unpaid_fees_count}
              subtitle={`Pending for ${data.billing_month}`}
              icon={AlertCircle}
              tone="rose"
            />
            <StatCard
              title="Attendance Rate"
              value={`${data.attendance_rate_percent}%`}
              subtitle="Across all sessions"
              icon={TrendingUp}
              tone="amber"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Class Breakdown Table */}
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Class Breakdown ({data.billing_month})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="px-5 py-3">Class</th>
                      <th className="px-4 py-3 text-right">Enrolled</th>
                      <th className="px-4 py-3 text-right">Paid / Unpaid</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                      <th className="px-5 py-3 text-right">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {(data.class_breakdown || []).map((cls) => (
                      <tr
                        key={cls.class_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {cls.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {cls.subject} · Fee {formatLKR(cls.monthly_fee_lkr)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                          {cls.enrolled_count}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {cls.paid_count}
                          </span>
                          <span className="mx-1 text-slate-400">/</span>
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {cls.unpaid_count}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {formatLKR(cls.revenue_lkr)}
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          <div className="inline-flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                                style={{ width: `${Math.min(100, cls.attendance_rate_percent)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {cls.attendance_rate_percent}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Sessions */}
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recent Sessions
                </h3>
                <CalendarDays className="h-4 w-4 text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {(data.recent_sessions || []).length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                    No sessions created yet.
                  </p>
                ) : (
                  (data.recent_sessions || []).map((sess) => (
                    <div
                      key={sess.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {sess.class_title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDate(sess.session_date)} · {sess.present_count} present
                        </p>
                      </div>
                      {typeof onOpenSession === 'function' ? (
                        <button
                          type="button"
                          onClick={() => onOpenSession(sess)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          Scan
                        </button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
