import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Printer,
  Video,
} from 'lucide-react';
import api, { downloadProtectedMaterial, resolveAssetUrl } from '../api/client';
import ReceiptModal from '../components/ReceiptModal';
import StatusBadge from '../components/StatusBadge';
import {
  formatDate,
  formatDateTime,
  formatLKR,
  getApiErrorMessage,
} from '../utils/formatters';

export default function StudentPortalPage({ section = 'portal' }) {
  const [cardData, setCardData] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [classFilter, setClassFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [error, setError] = useState('');

  const qrWrapRef = useRef(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const matParams = {};
      if (classFilter) matParams.class_id = classFilter;
      if (monthFilter) matParams.month = monthFilter;

      const [cardRes, matRes] = await Promise.all([
        api.get('/students/me/card'),
        api.get('/materials', { params: matParams }),
      ]);
      setCardData(cardRes.data);
      setMaterials(matRes.data?.materials || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load student portal data.'));
    } finally {
      setLoading(false);
    }
  }, [classFilter, monthFilter]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleDownloadQrPass = () => {
    const canvas = qrWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cardData?.student?.student_code || 'tuitionpulse'}-qr-card.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadTute = async (mat) => {
    setDownloadingId(mat.id);
    setError('');
    try {
      await downloadProtectedMaterial(mat.id, mat.title || `tute-${mat.id}.pdf`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not download PDF tute.'));
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading && !cardData) {
    return (
      <div className="space-y-4">
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  const student = cardData?.student;
  const enrollments = cardData?.enrollments || [];
  const attendanceHistory = cardData?.attendance_history || [];
  const feePayments = cardData?.fee_payments || [];
  const unpaidFees = feePayments.filter((f) => f.status === 'unpaid');

  if (section === 'student-lms') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              My LMS Tutes &amp; Class Recordings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Download PDF tutes and watch recordings for your enrolled classes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Enrolled Classes</option>
              {enrollments.map((enr) => (
                <option key={enr.class_id} value={enr.class_id}>
                  {enr.class_title}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {materials.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No tutes or recordings published for this filter yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {materials.map((mat) => {
                const isPdf = mat.material_type === 'tute_pdf';
                return (
                  <div
                    key={mat.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isPdf
                            ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                            : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400'
                        }`}
                      >
                        {isPdf ? <FileText className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {mat.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {mat.class_title} · Month {mat.month_label}
                        </p>
                      </div>
                    </div>

                    {isPdf ? (
                      <button
                        type="button"
                        disabled={downloadingId === mat.id}
                        onClick={() => handleDownloadTute(mat)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === mat.id ? 'Downloading...' : 'Download PDF'}
                      </button>
                    ) : (
                      <a
                        href={mat.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Recording
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {unpaidFees.length > 0 ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="text-xs sm:text-sm">
            <p className="font-bold">
              You have {unpaidFees.length} pending monthly class fee
              {unpaidFees.length > 1 ? 's' : ''}.
            </p>
            <p className="mt-0.5 opacity-90">
              Please settle your LKR fee at the institute card-marking desk before your next class.
            </p>
          </div>
        </div>
      ) : null}

      {/* Digital QR ID Card + Enrolled Classes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <GraduationCap className="h-3.5 w-3.5" />
              Digital Student Pass
            </span>
            <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
              {student?.student_code}
            </span>
          </div>

          <div className="mt-5 flex flex-col items-center text-center">
            <div
              ref={qrWrapRef}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <QRCodeCanvas
                value={cardData?.qr_token || student?.qr_token || ''}
                size={176}
                level="M"
              />
            </div>

            <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              {student?.full_name}
            </h2>
            <p className="mt-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {cardData?.qr_token || student?.qr_token}
            </p>

            <div className="mt-4 w-full space-y-1.5 rounded-xl bg-slate-50 p-3 text-left text-xs dark:bg-slate-800/60">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">School</span>
                <span className="text-right font-medium text-slate-800 dark:text-slate-200">
                  {student?.school || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Stream</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {student?.al_stream} · {student?.batch_year}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Parent</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {student?.parent_name}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadQrPass}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              Save QR Card (PNG)
            </button>
          </div>
        </div>

        {/* Monthly Fee Payment Status */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly LKR Fee Status
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {enrollments.length} enrolled classes
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-5 py-3">Class</th>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Fee (LKR)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {feePayments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-xs text-slate-500">
                        No fee records yet.
                      </td>
                    </tr>
                  ) : (
                    feePayments.map((fee) => (
                      <tr key={fee.id}>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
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
                        <td className="px-5 py-3 text-right">
                          {fee.status === 'paid' && fee.receipt_no ? (
                            <button
                              type="button"
                              onClick={() => setActiveReceipt(fee)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                            >
                              <Printer className="h-3 w-3" />
                              {fee.receipt_no}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Attendance History */}
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Attendance History
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {attendanceHistory.length} check-ins
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-4 py-3">Class &amp; Topic</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attendanceHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-6 text-center text-xs text-slate-500">
                        No attendance history recorded yet.
                      </td>
                    </tr>
                  ) : (
                    attendanceHistory.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                          <p>{formatDate(rec.session_date)}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatDateTime(rec.marked_at)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {rec.class_title || 'Class Session'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {rec.topic || 'Regular Session'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={rec.method} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <StatusBadge status={rec.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Quick Enrolled Classes Summary */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Enrolled Classes
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {enrollments.map((enr) => {
                const coverUrl = resolveAssetUrl(enr.cover_image_url);
                const hasCover = Boolean(coverUrl);
                return (
                  <div
                    key={enr.id}
                    style={hasCover ? { backgroundImage: `url("${coverUrl}")` } : undefined}
                    className={`relative overflow-hidden rounded-xl border p-3.5 ${
                      hasCover
                        ? 'min-h-[88px] border-slate-800 bg-slate-900 bg-cover bg-center text-white shadow-xs'
                        : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    {hasCover ? (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/75 to-slate-900/45"
                      />
                    ) : null}
                    <div className="relative z-10">
                      <p
                        className={`text-xs font-semibold ${
                          hasCover ? 'text-white' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {enr.class_title}
                      </p>
                      <p
                        className={`mt-1 text-xs font-medium tabular-nums ${
                          hasCover ? 'text-indigo-200' : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {formatLKR(enr.monthly_fee_lkr)} / month
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <ReceiptModal
        receipt={activeReceipt}
        studentInfo={student}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
