import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Clock,
  Edit3,
  Image as ImageIcon,
  MapPin,
  Percent,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { formatLKR, getApiErrorMessage } from '../utils/formatters';

const EMPTY_CLASS_FORM = {
  title: '',
  subject: '',
  grade_batch: '2026 A/L',
  teacher_id: '',
  monthly_fee_lkr: '3500',
  institute_commission_pct: '20',
  schedule_day: 'Saturday',
  schedule_time: '08:00 AM - 11:00 AM',
  hall_name: '',
  is_active: true,
};

export default function ClassesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const isTeacher = user?.role === 'teacher';

  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [form, setForm] = useState(EMPTY_CLASS_FORM);
  const [saving, setSaving] = useState(false);

  // Cover image state for Create / Edit modal
  const [coverFile, setCoverFile] = useState(null);
  const [coverFilePreview, setCoverFilePreview] = useState('');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [existingCoverUrl, setExistingCoverUrl] = useState('');
  const [coverRemoved, setCoverRemoved] = useState(false);

  // Roster & Enroll modal state
  const [rosterClass, setRosterClass] = useState(null);
  const [rosterStudents, setRosterStudents] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [rosterLoading, setRosterLoading] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    if (!coverFile) {
      setCoverFilePreview('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(coverFile);
    setCoverFilePreview(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [coverFile]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = [api.get('/classes', { params: { include_inactive: 'true' } })];
      if (isAdmin) {
        requests.push(api.get('/users', { params: { role: 'teacher' } }));
      }
      const [clsRes, teachersRes] = await Promise.all(requests);
      let clsList = clsRes.data?.classes || [];
      if (isTeacher && user?.id) {
        clsList = clsList.filter((c) => Number(c.teacher_id) === Number(user.id));
      }
      setClasses(clsList);
      if (teachersRes) {
        const activeTeachers = (teachersRes.data?.users || []).filter((t) => t.role === 'teacher');
        setTeachers(activeTeachers);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load classes.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isTeacher, user?.id]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const resetCoverState = (cls = null) => {
    setCoverFile(null);
    setCoverRemoved(false);
    if (cls) {
      const rawCover = cls.cover_image || '';
      const isHttp = /^https?:\/\//i.test(rawCover);
      setCoverUrlInput(isHttp ? rawCover : '');
      setExistingCoverUrl(resolveAssetUrl(cls.cover_image_url) || '');
    } else {
      setCoverUrlInput('');
      setExistingCoverUrl('');
    }
  };

  const openCreateModal = () => {
    setEditingClass(null);
    setForm({
      ...EMPTY_CLASS_FORM,
      teacher_id: isAdmin && teachers[0] ? String(teachers[0].id) : '',
    });
    resetCoverState(null);
    setModalOpen(true);
  };

  const openEditModal = (cls) => {
    setEditingClass(cls);
    setForm({
      title: cls.title || '',
      subject: cls.subject || '',
      grade_batch: cls.grade_batch || '2026 A/L',
      teacher_id: cls.teacher_id ? String(cls.teacher_id) : '',
      monthly_fee_lkr: String(cls.monthly_fee_lkr ?? ''),
      institute_commission_pct: String(cls.institute_commission_pct ?? 20),
      schedule_day: cls.schedule_day || '',
      schedule_time: cls.schedule_time || '',
      hall_name: cls.hall_name || '',
      is_active: Boolean(cls.is_active),
    });
    resetCoverState(cls);
    setModalOpen(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const trimmedUrl = coverUrlInput.trim();
      const payload = {
        title: form.title.trim(),
        subject: form.subject.trim(),
        grade_batch: form.grade_batch.trim(),
        monthly_fee_lkr: Number(form.monthly_fee_lkr),
        schedule_day: form.schedule_day.trim(),
        schedule_time: form.schedule_time.trim(),
        hall_name: form.hall_name.trim(),
        is_active: form.is_active,
      };
      if (isAdmin) {
        if (form.teacher_id) payload.teacher_id = Number(form.teacher_id);
        payload.institute_commission_pct = Number(form.institute_commission_pct);
      }
      if (!coverFile) {
        if (trimmedUrl) {
          payload.cover_image = trimmedUrl;
        } else if (editingClass && coverRemoved) {
          payload.cover_image = null;
        }
      }

      let savedClass;
      if (editingClass) {
        const res = await api.patch(`/classes/${editingClass.id}`, payload);
        savedClass = res.data?.class;
      } else {
        const res = await api.post('/classes', payload);
        savedClass = res.data?.class;
      }

      const savedId = savedClass?.id || editingClass?.id;
      if (savedId) {
        if (coverFile) {
          const formData = new FormData();
          formData.append('file', coverFile);
          await api.post(`/classes/${savedId}/image`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } else if (editingClass && coverRemoved && !trimmedUrl) {
          await api.delete(`/classes/${savedId}/image`);
        }
      }

      setModalOpen(false);
      resetCoverState(null);
      await loadClasses();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save class.'));
    } finally {
      setSaving(false);
    }
  };

  const openRosterModal = async (cls) => {
    setRosterClass(cls);
    setRosterLoading(true);
    setSelectedStudentId('');
    try {
      const [rosterRes, studentsRes] = await Promise.all([
        api.get(`/classes/${cls.id}/students`),
        api.get('/students'),
      ]);
      setRosterStudents(rosterRes.data?.students || []);
      setAllStudents(studentsRes.data?.students || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load class roster.'));
    } finally {
      setRosterLoading(false);
    }
  };

  const handleEnroll = async (e) => {
    e.preventDefault();
    if (!rosterClass || !selectedStudentId) return;
    setEnrolling(true);
    try {
      await api.post(`/classes/${rosterClass.id}/enroll`, {
        student_id: Number(selectedStudentId),
      });
      const rosterRes = await api.get(`/classes/${rosterClass.id}/students`);
      setRosterStudents(rosterRes.data?.students || []);
      setSelectedStudentId('');
      await loadClasses();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to enroll student.'));
    } finally {
      setEnrolling(false);
    }
  };

  const enrolledIdSet = new Set(rosterStudents.map((s) => s.id));
  const availableToEnroll = allStudents.filter((s) => !enrolledIdSet.has(s.id));

  const previewCoverSrc =
    coverFilePreview ||
    coverUrlInput.trim() ||
    (!coverRemoved && existingCoverUrl ? existingCoverUrl : '');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {isTeacher ? 'My Assigned Classes' : 'Tuition Classes & Enrollments'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTeacher
              ? 'View your class schedules, LKR monthly fees, commission split, and student rosters'
              : 'Manage A/L schedules, assign Teachers, set institute commission %, and manage rosters'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-indigo-700 hover:to-violet-700"
        >
          <Plus className="h-4 w-4" />
          New Class
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No classes assigned yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {classes.map((cls) => {
            const commPct = Number(cls.institute_commission_pct ?? 20);
            const coverUrl = resolveAssetUrl(cls.cover_image_url);
            const hasCover = Boolean(coverUrl);

            return (
              <div
                key={cls.id}
                style={hasCover ? { backgroundImage: `url("${coverUrl}")` } : undefined}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border shadow-sm transition-shadow hover:shadow-md ${
                  hasCover
                    ? 'border-slate-800/70 bg-slate-900 bg-cover bg-center text-white'
                    : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                {hasCover ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/75 to-slate-900/40"
                  />
                ) : null}

                <div className="relative z-10 flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          hasCover
                            ? 'bg-white/15 text-white ring-1 ring-inset ring-white/25 backdrop-blur-xs'
                            : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                        }`}
                      >
                        {cls.grade_batch}
                      </span>
                      <StatusBadge
                        status={cls.is_active ? 'active' : 'inactive'}
                        label={cls.is_active ? 'Active' : 'Archived'}
                      />
                    </div>
                    <h3
                      className={`mt-3 text-base font-bold ${
                        hasCover ? 'text-white drop-shadow-xs' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {cls.title}
                    </h3>
                    <p
                      className={`mt-0.5 text-xs font-medium ${
                        hasCover ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {cls.subject} · {cls.teacher_name || 'Assigned Teacher'}
                    </p>

                    <div
                      className={`mt-4 space-y-2 text-xs ${
                        hasCover ? 'text-slate-100' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Clock
                          className={`h-3.5 w-3.5 ${hasCover ? 'text-indigo-300' : 'text-slate-400'}`}
                        />
                        <span>
                          {cls.schedule_day}, {cls.schedule_time}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin
                          className={`h-3.5 w-3.5 ${hasCover ? 'text-indigo-300' : 'text-slate-400'}`}
                        />
                        <span>{cls.hall_name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <BookOpen
                          className={`h-3.5 w-3.5 ${hasCover ? 'text-indigo-300' : 'text-slate-400'}`}
                        />
                        <span
                          className={`font-semibold tabular-nums ${
                            hasCover ? 'text-white' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatLKR(cls.monthly_fee_lkr)} / month
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Percent
                          className={`h-3.5 w-3.5 ${hasCover ? 'text-indigo-300' : 'text-slate-400'}`}
                        />
                        <span>
                          Split: {commPct}% Institute / {100 - commPct}% Teacher
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`mt-5 flex items-center justify-between border-t pt-4 ${
                      hasCover ? 'border-white/15' : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openRosterModal(cls)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        hasCover
                          ? 'bg-white/15 text-white ring-1 ring-inset ring-white/25 backdrop-blur-xs hover:bg-white/25'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Roster ({cls.enrolled_count})
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(cls)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        hasCover
                          ? 'border-white/25 bg-slate-950/40 text-white backdrop-blur-xs hover:bg-slate-950/65'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingClass ? 'Edit Tuition Class' : 'Create Tuition Class'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Class Title
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. 2026 A/L Combined Maths - Paper Class"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="Combined Mathematics"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Batch / Grade
                  </label>
                  <input
                    type="text"
                    required
                    value={form.grade_batch}
                    onChange={(e) => setForm({ ...form, grade_batch: e.target.value })}
                    placeholder="2026 A/L"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {isAdmin ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Assign Teacher
                    </label>
                    <select
                      value={form.teacher_id}
                      onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">Select Teacher...</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name} ({t.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Institute Commission (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      required
                      value={form.institute_commission_pct}
                      onChange={(e) =>
                        setForm({ ...form, institute_commission_pct: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Monthly Fee (LKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    required
                    value={form.monthly_fee_lkr}
                    onChange={(e) => setForm({ ...form, monthly_fee_lkr: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Schedule Day
                  </label>
                  <input
                    type="text"
                    required
                    value={form.schedule_day}
                    onChange={(e) => setForm({ ...form, schedule_day: e.target.value })}
                    placeholder="Saturday"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Time Slot
                  </label>
                  <input
                    type="text"
                    required
                    value={form.schedule_time}
                    onChange={(e) => setForm({ ...form, schedule_time: e.target.value })}
                    placeholder="08:00 AM - 11:00 AM"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Hall / Center
                  </label>
                  <input
                    type="text"
                    required
                    value={form.hall_name}
                    onChange={(e) => setForm({ ...form, hall_name: e.target.value })}
                    placeholder="Hall A - Sasip Colombo"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Card Cover / Background Image */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Card Cover / Background Image
                    </span>
                  </div>
                  {previewCoverSrc ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverFile(null);
                        setCoverUrlInput('');
                        setCoverRemoved(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove Image
                    </button>
                  ) : null}
                </div>

                {/* Live Preview Thumbnail */}
                <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  {previewCoverSrc ? (
                    <div
                      style={{ backgroundImage: `url("${previewCoverSrc}")` }}
                      className="relative flex h-28 items-end bg-slate-900 bg-cover bg-center p-3 text-white"
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/60 to-slate-900/20"
                      />
                      <div className="relative z-10 min-w-0">
                        <p className="truncate text-xs font-bold">
                          {form.title || 'Class Card Preview'}
                        </p>
                        <p className="truncate text-[11px] text-slate-200">
                          {coverFile ? coverFile.name : 'Cover background active'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-20 items-center justify-center gap-2 text-xs text-slate-400">
                      <ImageIcon className="h-4 w-4" />
                      <span>No cover image selected</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Upload Image (PNG / JPG / WebP)
                    </label>
                    <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50/60 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400 dark:hover:bg-indigo-950/30">
                      <Upload className="h-3.5 w-3.5" />
                      <span className="truncate">
                        {coverFile ? coverFile.name : 'Choose Image File'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const picked = e.target.files?.[0] || null;
                          if (picked) {
                            setCoverFile(picked);
                            setCoverUrlInput('');
                            setCoverRemoved(false);
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Or Paste Image URL
                    </label>
                    <input
                      type="url"
                      value={coverUrlInput}
                      onChange={(e) => {
                        setCoverUrlInput(e.target.value);
                        setCoverFile(null);
                        setCoverRemoved(false);
                      }}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {editingClass ? (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  Class is currently active
                </label>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingClass ? 'Save Changes' : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Roster & Enrollment Modal */}
      {rosterClass ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Class Roster — {rosterClass.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {rosterStudents.length} enrolled students · Fee {formatLKR(rosterClass.monthly_fee_lkr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterClass(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <form onSubmit={handleEnroll} className="flex flex-wrap gap-2">
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">Select a student to enroll...</option>
                  {availableToEnroll.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.student_code} — {s.full_name} ({s.school || 'A/L'})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!selectedStudentId || enrolling}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  {enrolling ? 'Enrolling...' : 'Enroll Student'}
                </button>
              </form>

              {rosterLoading ? (
                <p className="text-sm text-slate-500">Loading roster...</p>
              ) : rosterStudents.length === 0 ? (
                <p className="text-sm text-slate-500">No students enrolled in this class yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Student</th>
                        <th className="px-4 py-2.5">Parent Phone</th>
                        <th className="px-4 py-2.5 text-right">Current Month Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rosterStudents.map((stu) => (
                        <tr key={stu.id}>
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            {stu.student_code}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {stu.full_name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {stu.school}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                            {stu.parent_phone}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <StatusBadge status={stu.current_month_fee_status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
