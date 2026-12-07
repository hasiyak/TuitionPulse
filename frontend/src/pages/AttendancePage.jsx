import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  QrCode,
  RotateCcw,
  UserCheck,
  X,
} from 'lucide-react';
import api from '../api/client';
import QrScannerModal from '../components/QrScannerModal';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import {
  formatDate,
  formatDateTime,
  getApiErrorMessage,
  getTodayISO,
  playScanBeep,
} from '../utils/formatters';

export default function AttendancePage({ initialSessionId = null }) {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';

  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(
    initialSessionId ? String(initialSessionId) : ''
  );
  const [sessionDetail, setSessionDetail] = useState(null);
  const [roster, setRoster] = useState([]);
  const [recordMap, setRecordMap] = useState({});
  const [billingMonth, setBillingMonth] = useState('');

  // New / Get Session form
  const [newClassId, setNewClassId] = useState('');
  const [newDate, setNewDate] = useState(() => getTodayISO());
  const [newTopic, setNewTopic] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);

  // Scanner, Alerts & Undo confirmation state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [alertResult, setAlertResult] = useState(null);
  const [sendingAlerts, setSendingAlerts] = useState(false);
  const [manualFeedback, setManualFeedback] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [removingRecord, setRemovingRecord] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState('');

  const loadBase = useCallback(async () => {
    try {
      const [clsRes, sessRes] = await Promise.all([
        api.get('/classes', isTeacher ? { params: { mine: 'true' } } : undefined),
        api.get('/sessions'),
      ]);
      const clsList = clsRes.data?.classes || [];
      const ownedClassIds = new Set(clsList.map((c) => Number(c.id)));
      const rawSessions = sessRes.data?.sessions || [];
      const sessList = isTeacher
        ? rawSessions.filter((s) => ownedClassIds.has(Number(s.class_id)))
        : rawSessions;
      setClasses(clsList);
      setSessions(sessList);

      setNewClassId((prev) => prev || (clsList[0] ? String(clsList[0].id) : ''));
      setSelectedSessionId((prev) => {
        if (initialSessionId && sessList.some((s) => String(s.id) === String(initialSessionId))) {
          return String(initialSessionId);
        }
        if (prev && sessList.some((s) => String(s.id) === String(prev))) return prev;
        return sessList[0] ? String(sessList[0].id) : '';
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load sessions and classes.'));
    }
  }, [initialSessionId, isTeacher]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const loadSessionRoster = useCallback(async (sessId) => {
    if (!sessId) {
      setSessionDetail(null);
      setRoster([]);
      setRecordMap({});
      return;
    }
    setLoadingRoster(true);
    setError('');
    try {
      const res = await api.get(`/sessions/${sessId}/attendance`);
      const recMap = {};
      (res.data?.records || []).forEach((r) => {
        recMap[r.student_id] = r.id;
      });
      setSessionDetail(res.data?.session || null);
      setRoster(res.data?.roster || []);
      setRecordMap(recMap);
      setBillingMonth(res.data?.billing_month || '');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load session attendance roster.'));
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      setAlertResult(null);
      setManualFeedback(null);
      loadSessionRoster(selectedSessionId);
    }
  }, [selectedSessionId, loadSessionRoster]);

  const handleStartOrOpenSession = async (e) => {
    e.preventDefault();
    if (!newClassId) return;
    setCreatingSession(true);
    setError('');
    try {
      const res = await api.post('/sessions', {
        class_id: Number(newClassId),
        session_date: newDate,
        topic: newTopic.trim() || undefined,
      });
      const sess = res.data?.session;
      setNewTopic('');
      await loadBase();
      if (sess?.id) {
        setSelectedSessionId(String(sess.id));
        await loadSessionRoster(sess.id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not start or open session.'));
    } finally {
      setCreatingSession(false);
    }
  };

  const handleManualMarkPresent = async (student) => {
    if (!sessionDetail?.id) return;
    setError('');
    try {
      const res = await api.post('/attendance/scan', {
        session_id: sessionDetail.id,
        qr_token: student.qr_token || student.student_code,
        method: 'manual',
        status: 'present',
      });
      setManualFeedback({ ...res.data, type: 'marked' });
      playScanBeep(res.data?.fee_warning ? 'warning' : 'success');
      await loadSessionRoster(sessionDetail.id);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not mark student present.'));
    }
  };

  const handleConfirmRemoveAttendance = async () => {
    if (!confirmRemove?.recordId || !sessionDetail?.id) return;
    setRemovingRecord(true);
    setError('');
    try {
      await api.delete(`/attendance/${confirmRemove.recordId}`);
      setManualFeedback({
        type: 'removed',
        student: {
          full_name: confirmRemove.fullName,
          student_code: confirmRemove.studentCode,
        },
      });
      setConfirmRemove(null);
      await loadSessionRoster(sessionDetail.id);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to remove attendance mark.'));
    } finally {
      setRemovingRecord(false);
    }
  };

  const handleSendAbsenteeAlerts = async () => {
    if (!sessionDetail?.id) return;
    setSendingAlerts(true);
    setError('');
    try {
      const res = await api.post(`/sessions/${sessionDetail.id}/absentee-alerts`);
      setAlertResult(res.data);
      await loadSessionRoster(sessionDetail.id);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to send absentee alerts.'));
    } finally {
      setSendingAlerts(false);
    }
  };

  const activeClassInfo = classes.find((c) => c.id === sessionDetail?.class_id);
  const presentCount = roster.filter((r) => r.status === 'present' || r.status === 'late').length;
  const unmarkedCount = roster.filter((r) => r.status === 'unmarked').length;
  const unpaidInRoster = roster.filter((r) => r.fee_status === 'unpaid').length;

  return (
    <div className="space-y-6">
      {/* Start / Open Class Session Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Start or Select Class Session
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick a class and date to open today&apos;s QR check-in gate or review an earlier session
            </p>
          </div>
          {sessionDetail ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <QrCode className="h-4 w-4" />
                Open Live QR Scanner
              </button>
              <button
                type="button"
                disabled={sendingAlerts}
                onClick={handleSendAbsenteeAlerts}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
              >
                <BellRing className="h-4 w-4" />
                {sendingAlerts ? 'Sending Alerts...' : 'Send Absentee Alerts'}
              </button>
            </div>
          ) : null}
        </div>

        <form onSubmit={handleStartOrOpenSession} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Class
            </label>
            <select
              value={newClassId}
              onChange={(e) => setNewClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Session Date
            </label>
            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Lesson Topic (Optional)
            </label>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="e.g. Integration Past Papers"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={creatingSession || !newClassId}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <CalendarPlus className="h-4 w-4" />
              {creatingSession ? 'Opening...' : 'Start / Open'}
            </button>
          </div>
        </form>

        {/* Existing Sessions Picker */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Active Session:
          </label>
          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="min-w-[280px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {sessions.length === 0 ? (
              <option value="">No sessions yet — start one above</option>
            ) : (
              sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.session_date} · {s.class_title} ({s.present_count} present)
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Manual Mark / Undo Feedback Banner */}
      {manualFeedback ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-5 py-3.5 ${
            manualFeedback.type === 'removed'
              ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100'
              : manualFeedback.fee_warning
                ? 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500/80 dark:bg-rose-950/50 dark:text-rose-100'
                : 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-500/80 dark:bg-emerald-950/40 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-3">
            {manualFeedback.type === 'removed' ? (
              <RotateCcw className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : manualFeedback.fee_warning ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <p className="text-sm font-medium">
              {manualFeedback.type === 'removed' ? (
                <>
                  Attendance mark removed for{' '}
                  <span className="font-bold">{manualFeedback.student?.full_name}</span> (
                  {manualFeedback.student?.student_code}). Status reverted to unmarked.
                </>
              ) : (
                <>
                  <span className="font-bold">{manualFeedback.student?.full_name}</span> (
                  {manualFeedback.student?.student_code}) marked present.{' '}
                  {manualFeedback.fee_warning
                    ? `WARNING: ${manualFeedback.billing_month} fee is UNPAID!`
                    : `${manualFeedback.billing_month} fee is PAID.`}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setManualFeedback(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Absentee Alerts Results Panel */}
      {alertResult ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-5 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Absentee Alerts Dispatched ({alertResult.absent_count} absent students)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sent at {formatDateTime(alertResult.alerts_sent_at)}. Click WhatsApp buttons below
                to notify parents directly.
              </p>
            </div>
          </div>

          {alertResult.alerts?.length === 0 ? (
            <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              100% of enrolled students are present — no absentee alerts needed.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {alertResult.alerts.map((al) => (
                <div
                  key={al.student_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {al.student_name}{' '}
                      <span className="font-mono text-xs text-slate-500">({al.student_code})</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Mail className="h-3.5 w-3.5" />
                      Email: <StatusBadge status={al.email_status} />
                    </p>
                  </div>
                  <a
                    href={al.whatsapp_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Parent
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Session Roster Table */}
      {sessionDetail ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {sessionDetail.class_title} — {formatDate(sessionDetail.session_date)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {sessionDetail.topic || 'Regular Session'} · Billing Month: {billingMonth}
                {sessionDetail.alerts_sent_at
                  ? ` · Alerts sent ${formatDateTime(sessionDetail.alerts_sent_at)}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                Present: {presentCount}
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Unmarked: {unmarkedCount}
              </span>
              <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                Unpaid Fees: {unpaidInRoster}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">QR Token</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">{billingMonth} Fee</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingRoster ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                      Loading session roster...
                    </td>
                  </tr>
                ) : roster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                      No students enrolled in this class yet.
                    </td>
                  </tr>
                ) : (
                  roster.map((row) => {
                    const resolvedRecordId = row.record_id || recordMap[row.student_id];
                    const isMarked = row.status === 'present' || row.status === 'late';
                    return (
                      <tr
                        key={row.student_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {row.full_name}
                          </p>
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {row.student_code}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                          {row.qr_token}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3">
                          {row.method ? <StatusBadge status={row.method} /> : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.fee_status} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          {row.status === 'unmarked' ? (
                            <button
                              type="button"
                              onClick={() => handleManualMarkPresent(row)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              Mark Present
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <span className="hidden text-xs text-slate-400 sm:inline">
                                {row.marked_at ? formatDateTime(row.marked_at) : 'Checked in'}
                              </span>
                              {isMarked && resolvedRecordId ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmRemove({
                                      recordId: resolvedRecordId,
                                      fullName: row.full_name,
                                      studentCode: row.student_code,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Remove
                                </button>
                              ) : null}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Remove / Undo Attendance Confirmation Modal */}
      {confirmRemove ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Undo Attendance Mark
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <p className="text-sm text-slate-700 dark:text-slate-200">
                Remove attendance mark for{' '}
                <span className="font-bold">{confirmRemove.fullName}</span> (
                <span className="font-mono text-xs">{confirmRemove.studentCode}</span>)?
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                The student will revert to unmarked in this session and present/absent counts will
                update immediately.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRemove(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={removingRecord}
                  onClick={handleConfirmRemoveAttendance}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {removingRecord ? 'Removing...' : 'Yes, Remove Mark'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        session={sessionDetail}
        classInfo={activeClassInfo}
        roster={roster}
        onAttendanceUpdated={() => loadSessionRoster(selectedSessionId)}
      />
    </div>
  );
}
