import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  Keyboard,
  QrCode,
  Volume2,
  X,
} from 'lucide-react';
import api from '../api/client';
import { formatLKR, getApiErrorMessage, playScanBeep } from '../utils/formatters';
import StatusBadge from './StatusBadge';

export default function QrScannerModal({
  isOpen,
  onClose,
  session,
  classInfo,
  roster = [],
  onAttendanceUpdated,
}) {
  const [manualInput, setManualInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const [markingPaid, setMarkingPaid] = useState(false);

  const scannerRef = useRef(null);
  const lastScanRef = useRef({ token: '', ts: 0 });
  const regionId = 'tp-qr-reader-region';

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        const state = instance.getState?.();
        if (state === 2 || state === 3) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // Ignore cleanup errors when camera wasn't active
      }
    }
    setCameraActive(false);
  }, []);

  const submitScan = useCallback(
    async (tokenOrCode, method = 'qr') => {
      const cleaned = String(tokenOrCode || '').trim();
      if (!cleaned || !session?.id) return;

      setScanning(true);
      setScanError('');
      try {
        const res = await api.post('/attendance/scan', {
          session_id: session.id,
          qr_token: cleaned,
          method,
          status: 'present',
        });
        const data = res.data;
        setLastResult(data);
        playScanBeep(data.fee_warning ? 'warning' : 'success');
        if (typeof onAttendanceUpdated === 'function') {
          onAttendanceUpdated();
        }
      } catch (err) {
        setScanError(getApiErrorMessage(err, 'Could not mark attendance for that QR token.'));
        playScanBeep('error');
      } finally {
        setScanning(false);
      }
    },
    [session?.id, onAttendanceUpdated]
  );

  const startCamera = useCallback(async () => {
    setCameraError('');
    await stopCamera();
    try {
      const html5Qr = new Html5Qrcode(regionId);
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastScanRef.current.token &&
            now - lastScanRef.current.ts < 2500
          ) {
            return;
          }
          lastScanRef.current = { token: decodedText, ts: now };
          submitScan(decodedText, 'qr');
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setCameraActive(true);
    } catch (err) {
      setCameraActive(false);
      scannerRef.current = null;
      setCameraError(
        err?.message?.includes('NotFound') || err?.name === 'NotFoundError'
          ? 'No camera detected on this device. Use the manual QR token / student code input below.'
          : 'Camera permission denied or unavailable. You can still scan using the manual input below.'
      );
    }
  }, [stopCamera, submitScan]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setLastResult(null);
      setScanError('');
      setCameraError('');
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    submitScan(manualInput.trim(), 'qr');
    setManualInput('');
  };

  const handleQuickMarkPaid = async () => {
    if (!lastResult?.student?.id || !session?.class_id || !lastResult?.billing_month) return;
    setMarkingPaid(true);
    try {
      await api.post('/fees/mark', {
        student_id: lastResult.student.id,
        class_id: session.class_id,
        billing_month: lastResult.billing_month,
        status: 'paid',
      });
      setLastResult((prev) =>
        prev
          ? {
              ...prev,
              fee_status: 'paid',
              fee_warning: false,
            }
          : prev
      );
      playScanBeep('success');
      if (typeof onAttendanceUpdated === 'function') {
        onAttendanceUpdated();
      }
    } catch (err) {
      setScanError(getApiErrorMessage(err, 'Failed to mark fee as paid.'));
    } finally {
      setMarkingPaid(false);
    }
  };

  if (!isOpen || !session) return null;

  const unmarkedStudents = roster.filter((r) => r.status === 'unmarked');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                QR Attendance Scanner
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {session.class_title} · {session.session_date}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Result / Unpaid Fee Warning Banner */}
          {lastResult ? (
            <div
              className={`rounded-2xl border-2 p-4 transition-all ${
                lastResult.fee_warning
                  ? 'border-rose-500 bg-rose-50 dark:border-rose-500/80 dark:bg-rose-950/50'
                  : 'border-emerald-500 bg-emerald-50 dark:border-emerald-500/80 dark:bg-emerald-950/40'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  {lastResult.fee_warning ? (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {lastResult.student?.full_name}
                      </span>
                      <span className="rounded-md bg-white/80 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
                        {lastResult.student?.student_code}
                      </span>
                      <StatusBadge
                        status={lastResult.fee_status}
                        label={
                          lastResult.fee_warning
                            ? `${lastResult.billing_month} UNPAID`
                            : `${lastResult.billing_month} PAID`
                        }
                      />
                    </div>
                    <p
                      className={`mt-1 text-xs font-semibold ${
                        lastResult.fee_warning
                          ? 'text-rose-800 dark:text-rose-200'
                          : 'text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      {lastResult.fee_warning
                        ? `UNPAID LKR FEE WARNING: ${
                            classInfo?.monthly_fee_lkr
                              ? formatLKR(classInfo.monthly_fee_lkr)
                              : 'Monthly fee'
                          } is pending for ${lastResult.billing_month}.`
                        : `Attendance recorded (${
                            lastResult.already_marked ? 'already checked in earlier' : 'checked in now'
                          }) — monthly fee is up to date.`}
                    </p>
                  </div>
                </div>

                {lastResult.fee_warning ? (
                  <button
                    type="button"
                    disabled={markingPaid}
                    onClick={handleQuickMarkPaid}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    {markingPaid ? 'Marking...' : 'Mark Fee Paid'}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {scanError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              {scanError}
            </div>
          ) : null}

          {/* Webcam QR Reader Section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Live Webcam Scanner
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <Volume2 className="h-3 w-3" /> Audio Beep On
                </span>
              </div>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </button>
              )}
            </div>

            <div
              id={regionId}
              className={`mt-3 overflow-hidden rounded-xl bg-slate-900/90 ${
                cameraActive ? 'min-h-[260px]' : 'hidden'
              }`}
            />

            {!cameraActive && !cameraError ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Click &ldquo;Start Camera&rdquo; to scan student QR ID cards via webcam, or use manual QR
                token / student code entry below.
              </p>
            ) : null}

            {cameraError ? (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
                {cameraError}
              </p>
            ) : null}
          </div>

          {/* Manual QR Token / Student Code Fallback */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Keyboard className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Manual QR Token or Student Code (Handheld Scanner / Fallback)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="e.g. TPQR-2026-0001 or TP-2026-0001"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={scanning || !manualInput.trim()}
                className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {scanning ? 'Scanning...' : 'Check In'}
              </button>
            </div>
          </form>

          {/* Quick-Test Enrolled Unmarked Pills */}
          {unmarkedStudents.length > 0 ? (
            <div>
              <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Quick Check-In (Unmarked Students in This Session):
              </p>
              <div className="flex flex-wrap gap-2">
                {unmarkedStudents.map((stu) => (
                  <button
                    key={stu.student_id}
                    type="button"
                    disabled={scanning}
                    onClick={() => submitScan(stu.qr_token, 'qr')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/60"
                  >
                    <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                      {stu.student_code}
                    </span>
                    <span>{stu.full_name}</span>
                    {stu.fee_status === 'unpaid' ? (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        Unpaid
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
