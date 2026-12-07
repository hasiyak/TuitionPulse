import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import api, { downloadProtectedMaterial } from '../api/client';
import { formatDateTime, getApiErrorMessage, getCurrentMonth } from '../utils/formatters';

export default function LmsPage() {
  const [materials, setMaterials] = useState([]);
  const [classes, setClasses] = useState([]);
  const [classFilter, setClassFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState('');

  // Upload PDF Tute modal
  const [tuteModalOpen, setTuteModalOpen] = useState(false);
  const [tuteForm, setTuteForm] = useState({
    class_id: '',
    month_label: getCurrentMonth(),
    title: '',
    file: null,
  });
  const [uploadingTute, setUploadingTute] = useState(false);

  // Add Recording modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recForm, setRecForm] = useState({
    class_id: '',
    month_label: getCurrentMonth(),
    title: '',
    external_url: '',
  });
  const [savingRec, setSavingRec] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (classFilter) params.class_id = classFilter;
      if (monthFilter) params.month = monthFilter;

      const [matRes, clsRes] = await Promise.all([
        api.get('/materials', { params }),
        api.get('/classes', { params: { mine: 'true' } }),
      ]);
      const clsList = clsRes.data?.classes || [];
      setMaterials(matRes.data?.materials || []);
      setClasses(clsList);
      if (clsList[0]) {
        setTuteForm((prev) => ({ ...prev, class_id: prev.class_id || String(clsList[0].id) }));
        setRecForm((prev) => ({ ...prev, class_id: prev.class_id || String(clsList[0].id) }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load learning materials.'));
    } finally {
      setLoading(false);
    }
  }, [classFilter, monthFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUploadTute = async (e) => {
    e.preventDefault();
    if (!tuteForm.file) {
      setError('Please select a PDF file to upload.');
      return;
    }
    setUploadingTute(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('class_id', tuteForm.class_id);
      formData.append('month_label', tuteForm.month_label);
      formData.append('title', tuteForm.title.trim());
      formData.append('file', tuteForm.file);

      await api.post('/materials/tute', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setTuteModalOpen(false);
      setTuteForm((prev) => ({ ...prev, title: '', file: null }));
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to upload PDF tute.'));
    } finally {
      setUploadingTute(false);
    }
  };

  const handleAddRecording = async (e) => {
    e.preventDefault();
    setSavingRec(true);
    setError('');
    try {
      await api.post('/materials/recording', {
        class_id: Number(recForm.class_id),
        month_label: recForm.month_label,
        title: recForm.title.trim(),
        external_url: recForm.external_url.trim(),
      });
      setRecModalOpen(false);
      setRecForm((prev) => ({ ...prev, title: '', external_url: '' }));
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to publish recording link.'));
    } finally {
      setSavingRec(false);
    }
  };

  const handleDownloadPdf = async (mat) => {
    setDownloadingId(mat.id);
    setError('');
    try {
      await downloadProtectedMaterial(mat.id, mat.title || `tute-${mat.id}.pdf`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to download PDF tute.'));
    } finally {
      setDownloadingId(null);
    }
  };

  // Group materials by Class + Month
  const grouped = materials.reduce((acc, item) => {
    const key = `${item.class_title || 'Class'} · ${item.month_label}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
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

          {monthFilter ? (
            <button
              type="button"
              onClick={() => setMonthFilter('')}
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              All Months
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setError('');
              setTuteModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Upload className="h-4 w-4" />
            Upload PDF Tute
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setRecModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Link2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Add Recording Link
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Grouped LMS Cards */}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : Object.keys(grouped).length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <FolderOpen className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            No learning materials found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Upload a PDF tute or add a YouTube/Google Drive class recording link above.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([groupLabel, items]) => (
            <div
              key={groupLabel}
              className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="border-b border-slate-200/80 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{groupLabel}</h3>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((mat) => {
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
                          {isPdf ? (
                            <FileText className="h-5 w-5" />
                          ) : (
                            <Video className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {mat.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {isPdf ? 'PDF Tute' : 'Video Recording'} · Month {mat.month_label} ·
                            Added {formatDateTime(mat.created_at)}
                          </p>
                        </div>
                      </div>

                      {isPdf ? (
                        <button
                          type="button"
                          disabled={downloadingId === mat.id}
                          onClick={() => handleDownloadPdf(mat)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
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
                          Watch Recording
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload PDF Tute Modal */}
      {tuteModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Upload PDF Tute
              </h3>
              <button
                type="button"
                onClick={() => setTuteModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadTute} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Class *
                </label>
                <select
                  required
                  value={tuteForm.class_id}
                  onChange={(e) => setTuteForm({ ...tuteForm, class_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Month (YYYY-MM) *
                </label>
                <input
                  type="month"
                  required
                  value={tuteForm.month_label}
                  onChange={(e) => setTuteForm({ ...tuteForm, month_label: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Tute Title *
                </label>
                <input
                  type="text"
                  required
                  value={tuteForm.title}
                  onChange={(e) => setTuteForm({ ...tuteForm, title: e.target.value })}
                  placeholder="e.g. Organic Chemistry Mechanisms - Tute 02"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  PDF Document (.pdf) *
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  required
                  onChange={(e) =>
                    setTuteForm({ ...tuteForm, file: e.target.files?.[0] || null })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTuteModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingTute}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {uploadingTute ? 'Uploading...' : 'Upload PDF'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add Recording Link Modal */}
      {recModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Add Class Recording Link
              </h3>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddRecording} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Class *
                </label>
                <select
                  required
                  value={recForm.class_id}
                  onChange={(e) => setRecForm({ ...recForm, class_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Month (YYYY-MM) *
                </label>
                <input
                  type="month"
                  required
                  value={recForm.month_label}
                  onChange={(e) => setRecForm({ ...recForm, month_label: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Recording Title *
                </label>
                <input
                  type="text"
                  required
                  value={recForm.title}
                  onChange={(e) => setRecForm({ ...recForm, title: e.target.value })}
                  placeholder="e.g. Week 02 Past Paper Seminar Video"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  YouTube / Google Drive / Vimeo URL *
                </label>
                <input
                  type="url"
                  required
                  value={recForm.external_url}
                  onChange={(e) => setRecForm({ ...recForm, external_url: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRec}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingRec ? 'Publishing...' : 'Publish Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
