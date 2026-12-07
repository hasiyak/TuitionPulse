import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Plus, Printer, Receipt, XCircle } from 'lucide-react';
import api from '../api/client';
import ReceiptModal from '../components/ReceiptModal';
import StatusBadge from '../components/StatusBadge';
import {
  formatDateTime,
  formatLKR,
  getApiErrorMessage,
  getCurrentMonth,
} from '../utils/formatters';

export default function FeesPage() {
  const [fees, setFees] = useState([]);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);

  const [classFilter, setClassFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState(() => getCurrentMonth());
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [error, setError] = useState('');

  // Quick mark modal for any student/class/month
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickForm, setQuickForm] = useState({
    student_id: '',
    class_id: '',
    billing_month: getCurrentMonth(),
    status: 'paid',
  });
  const [quickSaving, setQuickSaving] = useState(false);

  const loadFeesAndMeta = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (classFilter) params.class_id = classFilter;
      if (monthFilter) params.month = monthFilter;
      if (statusFilter) params.status = statusFilter;

      const [feesRes, clsRes, stuRes] = await Promise.all([
        api.get('/fees', { params }),
        api.get('/classes'),
        api.get('/students'),
      ]);
      setFees(feesRes.data?.fees || []);
      setClasses(clsRes.data?.classes || []);
      setStudents(stuRes.data?.students || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load fee records.'));
    } finally {
      setLoading(false);
    }
  }, [classFilter, monthFilter, statusFilter]);

  useEffect(() => {
    loadFeesAndMeta();
  }, [loadFeesAndMeta]);

  const handleToggleStatus = async (feeRow) => {
    const nextStatus = feeRow.status === 'paid' ? 'unpaid' : 'paid';
    setUpdatingId(feeRow.id);
    setError('');
    try {
      await api.post('/fees/mark', {
        student_id: feeRow.student_id,
        class_id: feeRow.class_id,
        billing_month: feeRow.billing_month,
        status: nextStatus,
      });
      await loadFeesAndMeta();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update fee payment status.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleQuickMarkSubmit = async (e) => {
    e.preventDefault();
    if (!quickForm.student_id || !quickForm.class_id) return;
    setQuickSaving(true);
    setError('');
    try {
      await api.post('/fees/mark', {
        student_id: Number(quickForm.student_id),
        class_id: Number(quickForm.class_id),
        billing_month: quickForm.billing_month,
        status: quickForm.status,
      });
      setQuickOpen(false);
      await loadFeesAndMeta();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to record fee payment.'));
    } finally {
      setQuickSaving(false);
    }
  };

  const totalCollectedLkr = fees
    .filter((f) => f.status === 'paid')
    .reduce((sum, f) => sum + Number(f.amount_lkr || 0), 0);
  const unpaidCount = fees.filter((f) => f.status === 'unpaid').length;

  return (
    <div className="space-y-6">
      {/* Filters & Summary Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="paid">Paid Only</option>
              <option value="unpaid">Unpaid Only</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuickForm({
                student_id: students[0] ? String(students[0].id) : '',
                class_id: classes[0] ? String(classes[0].id) : '',
                billing_month: monthFilter || getCurrentMonth(),
                status: 'paid',
              });
              setQuickOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Record Fee Payment
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
          <div className="rounded-xl bg-emerald-50 px-3.5 py-2 font-semibold text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
            Collected (Filtered): {formatLKR(totalCollectedLkr)}
          </div>
          <div className="rounded-xl bg-rose-50 px-3.5 py-2 font-semibold text-rose-700 tabular-nums dark:bg-rose-950/60 dark:text-rose-300">
            Unpaid Records: {unpaidCount}
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Fee Records Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Month</th>
                <th className="px-4 py-3 text-right">Amount (LKR)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Receipt No</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                    Loading fee records...
                  </td>
                </tr>
              ) : fees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500">
                    No fee records match the selected filters.
                  </td>
                </tr>
              ) : (
                fees.map((fee) => (
                  <tr
                    key={fee.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {fee.student_name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {fee.student_code}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                      {fee.class_title}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {fee.billing_month}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatLKR(fee.amount_lkr)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={fee.status} />
                    </td>
                    <td className="px-4 py-3">
                      {fee.receipt_no ? (
                        <div>
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            <Receipt className="h-3.5 w-3.5" />
                            {fee.receipt_no}
                          </span>
                          <p className="text-[11px] text-slate-400">
                            {formatDateTime(fee.paid_at)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        {fee.status === 'paid' && fee.receipt_no ? (
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(fee)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            Print / Save Receipt
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={updatingId === fee.id}
                          onClick={() => handleToggleStatus(fee)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            fee.status === 'paid'
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {fee.status === 'paid' ? (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              Mark Unpaid
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark Paid
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Record Fee Modal */}
      {quickOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Record Monthly LKR Fee
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleQuickMarkSubmit} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Student
                </label>
                <select
                  required
                  value={quickForm.student_id}
                  onChange={(e) => setQuickForm({ ...quickForm, student_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.student_code} — {s.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Class
                </label>
                <select
                  required
                  value={quickForm.class_id}
                  onChange={(e) => setQuickForm({ ...quickForm, class_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({formatLKR(c.monthly_fee_lkr)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Billing Month
                  </label>
                  <input
                    type="month"
                    required
                    value={quickForm.billing_month}
                    onChange={(e) => setQuickForm({ ...quickForm, billing_month: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Status
                  </label>
                  <select
                    value={quickForm.status}
                    onChange={(e) => setQuickForm({ ...quickForm, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quickSaving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {quickSaving ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
