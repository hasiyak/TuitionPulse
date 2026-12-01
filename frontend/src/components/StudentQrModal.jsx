import React, { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, GraduationCap, X } from 'lucide-react';

export default function StudentQrModal({ student, onClose }) {
  const canvasWrapRef = useRef(null);

  if (!student) return null;

  const handleDownloadPng = () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `${student.student_code || 'student'}-qr-id.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Student Digital QR ID Card
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 text-center">
          <div
            ref={canvasWrapRef}
            className="mx-auto inline-flex rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <QRCodeCanvas value={student.qr_token} size={184} level="M" includeMargin={false} />
          </div>

          <p className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            {student.full_name}
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            {student.student_code} · Token: {student.qr_token}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-left text-xs dark:bg-slate-800/60">
            <div>
              <span className="block text-[10px] uppercase text-slate-400">School</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {student.school || '—'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-400">A/L Stream & Batch</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {student.al_stream || '—'} ({student.batch_year})
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Download className="h-4 w-4" />
            Download QR Pass (PNG)
          </button>
        </div>
      </div>
    </div>
  );
}
