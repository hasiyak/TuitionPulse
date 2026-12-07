import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CalendarDays,
  CreditCard,
  PieChart,
  QrCode,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatLKR, getApiErrorMessage, getCurrentMonth } from '../utils/formatters';

export default function OverviewPage({ onOpenSession }) {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';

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

  const totalCollected = Number(data?.total_collected_lkr ?? data?.monthly_revenue_lkr ?? 0);
  const instituteShare = Number(
    data?.institute_share_lkr ??
      (data?.class_breakdown || []).reduce((acc, cls) => {
        const rev = Number(cls.revenue_lkr || 0);
        const pct = Number(cls.institute_commission_pct ?? 20);
        return acc + (cls.institute_share_lkr ?? (rev * pct) / 100);
      }, 0)
  );
  const teacherPayouts = Number(
    data?.teacher_payouts_lkr ?? Math.max(0, totalCollected - instituteShare)
  );

  const institutePct =
    totalCollected > 0 ? Math.round((instituteShare / totalCollected) * 1000) / 10 : 20;
  const teacherPct =
    totalCollected > 0 ? Math.max(0, Math.round((100 - institutePct) * 10) / 10) : 80;

  return (
    <div className="space-y-6">
      {/* Month Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-4 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isTeacher
              ? 'My Class Financial & Attendance Summary'
              : 'Institute Financial & Operations Summary'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time student attendance, LKR fee collections, and Institute vs. Teacher revenue split
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Primary Financial Split Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              title="Total Collected (LKR)"
              value={formatLKR(totalCollected)}
              subtitle={`Gross fees paid in ${data.billing_month}`}
              icon={CreditCard}
              tone="emerald"
            />
            <StatCard
              title={isTeacher ? 'Institute Commission (LKR)' : 'Institute Share (LKR)'}
              value={formatLKR(instituteShare)}
              subtitle="Hall & institute commission share"
              icon={Building2}
              tone="indigo"
            />
            <StatCard
              title={isTeacher ? 'Your Net Payout (LKR)' : 'Teacher Payouts (LKR)'}
              value={formatLKR(teacherPayouts)}
              subtitle="Net teacher earnings after commission"
              icon={Wallet}
              tone="sky"
            />
          </div>

          {/* Visual Revenue Split Bar */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PieChart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Revenue Split Ratio ({data.billing_month})
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                  Institute {institutePct}% ({formatLKR(instituteShare)})
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Teacher {teacherPct}% ({formatLKR(teacherPayouts)})
                </span>
              </div>
            </div>
            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, institutePct))}%` }}
              />
              <div
                className="bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, teacherPct))}%` }}
              />
            </div>
          </div>

          {/* Operational KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Students"
              value={data.total_students}
              subtitle={isTeacher ? 'Enrolled in your classes' : 'Registered A/L profiles'}
              icon={Users}
              tone="indigo"
            />
            <StatCard
              title="Active Classes"
              value={data.total_classes}
              subtitle={isTeacher ? 'Your running batches' : 'Running batches'}
              icon={BookOpen}
              tone="sky"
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
              subtitle="Across recorded sessions"
              icon={TrendingUp}
              tone="amber"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Class Breakdown Table with Revenue Split */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-card dark:border-slate-800 dark:bg-slate-900/95 lg:col-span-2">
              <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Class Revenue Split &amp; Attendance ({data.billing_month})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                      <th className="px-5 py-3">Class</th>
                      <th className="px-3 py-3 text-right">Paid / Unpaid</th>
                      <th className="px-3 py-3 text-right">Collected</th>
                      <th className="px-3 py-3 text-right">Comm. %</th>
                      <th className="px-3 py-3 text-right">Institute</th>
                      <th className="px-3 py-3 text-right">Teacher</th>
                      <th className="px-5 py-3 text-right">Att.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {(data.class_breakdown || []).map((cls) => {
                      const commPct = Number(cls.institute_commission_pct ?? 20);
                      const collected = Number(cls.revenue_lkr || 0);
                      const instVal = Number(cls.institute_share_lkr ?? (collected * commPct) / 100);
                      const teacherVal = Number(cls.teacher_payout_lkr ?? collected - instVal);
                      return (
                        <tr
                          key={cls.class_id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {cls.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {cls.teacher_name ? `${cls.teacher_name} · ` : ''}
                              {cls.enrolled_count} enrolled · {formatLKR(cls.monthly_fee_lkr)}
                            </p>
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {cls.paid_count}
                            </span>
                            <span className="mx-1 text-slate-400">/</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              {cls.unpaid_count}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-right text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatLKR(collected)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-500 dark:text-slate-400">
                            {commPct}%
                          </td>
                          <td className="px-3 py-3.5 text-right text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                            {formatLKR(instVal)}
                          </td>
                          <td className="px-3 py-3.5 text-right text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatLKR(teacherVal)}
                          </td>
                          <td className="px-5 py-3.5 text-right text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                            {cls.attendance_rate_percent}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Sessions */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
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
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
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
