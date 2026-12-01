import React from 'react';
import { CheckCircle2, GraduationCap, Printer, X } from 'lucide-react';
import { formatDateTime, formatLKR } from '../utils/formatters';

export default function ReceiptModal({ receipt, studentInfo = null, onClose }) {
  if (!receipt) return null;

  const studentName = receipt.student_name || studentInfo?.full_name || 'Student';
  const studentCode = receipt.student_code || studentInfo?.student_code || '—';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Actions (hidden in print) */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Official LKR Fee Receipt
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div id="tp-printable-receipt" className="p-6 text-slate-900 dark:text-slate-100">
          <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold tracking-tight">TuitionPulse</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sri Lankan A/L Tuition Institute · Official Fee Receipt
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              PAID
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-800/60">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Receipt No
              </span>
              <span className="mt-0.5 block font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                {receipt.receipt_no || '—'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Payment Date
              </span>
              <span className="mt-0.5 block font-medium">
                {formatDateTime(receipt.paid_at)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Student Name
              </span>
              <span className="mt-0.5 block font-semibold">{studentName}</span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Student Code
              </span>
              <span className="mt-0.5 block font-mono font-semibold">{studentCode}</span>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Class</th>
                  <th className="px-4 py-2.5">Month</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-200 dark:border-slate-700">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{receipt.class_title}</p>
                    {receipt.class_subject ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Subject: {receipt.class_subject}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono">{receipt.billing_month}</td>
                  <td className="px-4 py-3 text-right text-sm font-bold tabular-nums">
                    {formatLKR(receipt.amount_lkr)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-dashed border-slate-300 pt-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <span>
              Collected by:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {receipt.marked_by_name || 'TuitionPulse Desk'}
              </strong>
            </span>
            <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
              Total Paid: {formatLKR(receipt.amount_lkr)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
