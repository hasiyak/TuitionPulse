import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  MessageCircle,
  Plus,
  QrCode,
  Search,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import api from '../api/client';
import StudentQrModal from '../components/StudentQrModal';
import { useAuth } from '../context/AuthContext';
import { formatLKR, getApiErrorMessage } from '../utils/formatters';

const EMPTY_STUDENT_FORM = {
  full_name: '',
  email: '',
  password: '',
  phone: '',
  school: '',
  al_stream: 'Physical Science',
  batch_year: 2026,
  parent_name: '',
  parent_phone: '9477',
  parent_email: '',
  class_ids: [],
};

export default function StudentsPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.role === 'teacher';

  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_STUDENT_FORM);
  const [saving, setSaving] = useState(false);
  const [qrStudent, setQrStudent] = useState(null);

  // Class Enrollment Manager modal
  const [managingStudent, setManagingStudent] = useState(null);
  const [togglingClassId, setTogglingClassId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (classFilter) params.class_id = classFilter;

      const [studentsRes, classesRes] = await Promise.all([
        api.get('/students', { params }),
        api.get('/classes'),
      ]);
      const freshStudents = studentsRes.data?.students || [];
      setStudents(freshStudents);
      setClasses(classesRes.data?.classes || []);

      setManagingStudent((prev) => {
        if (!prev) return null;
        return freshStudents.find((s) => s.id === prev.id) || prev;
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load students.'));
    } finally {
      setLoading(false);
    }
  }, [search, classFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const toggleClassInForm = (classId) => {
    setForm((prev) => {
      const exists = prev.class_ids.includes(classId);
      return {
        ...prev,
        class_ids: exists
          ? prev.class_ids.filter((id) => id !== classId)
          : [...prev.class_ids, classId],
      };
    });
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        batch_year: Number(form.batch_year),
      };
      if (!payload.password) delete payload.password;
      const res = await api.post('/students', payload);
      setCreateOpen(false);
      setForm(EMPTY_STUDENT_FORM);
      await loadData();
      if (res.data?.student) {
        setQrStudent(res.data.student);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to register student.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnrollment = async (student, cls, isCurrentlyEnrolled) => {
    setTogglingClassId(cls.id);
    setError('');
    try {
      if (isCurrentlyEnrolled) {
        await api.post(`/classes/${cls.id}/unenroll`, { student_id: student.id });
      } else {
        await api.post(`/classes/${cls.id}/enroll`, { student_id: student.id });
      }
      await loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          `Failed to ${isCurrentlyEnrolled ? 'unenroll' : 'enroll'} student.`
        )
      );
    } finally {
      setTogglingClassId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Global Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name, TP- code, parent phone (947...), or school..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All Classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.title}
              </option>
            ))}
          </select>
        </div>

        {canCreate ? (
          <button
            type="button"
            onClick={() => {
              setError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Register Student
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Students Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">School &amp; Stream</th>
                <th className="px-4 py-3">Enrolled Classes</th>
                <th className="px-4 py-3">Parent Contact</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                    No students match your search or class filter.
                  </td>
                </tr>
              ) : (
                students.map((stu) => (
                  <tr
                    key={stu.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {stu.full_name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                        {stu.student_code} · {stu.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {stu.school || '—'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {stu.al_stream || 'A/L'} ({stu.batch_year})
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(stu.enrollments || []).length === 0 ? (
                          <span className="text-xs text-slate-400">No enrollments</span>
                        ) : (
                          stu.enrollments.map((enr) => (
                            <span
                              key={enr.id}
                              className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {enr.class_title}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {stu.parent_name}
                      </p>
                      <a
                        href={`https://wa.me/${stu.parent_phone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        <MessageCircle className="h-3 w-3" />
                        +{stu.parent_phone}
                      </a>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setManagingStudent(stu)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Manage Classes
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrStudent(stu)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <QrCode className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                          View QR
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

      {/* Manage Class Enrollments Modal */}
      {managingStudent ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Manage Class Enrollments
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {managingStudent.full_name} ({managingStudent.student_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingStudent(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-6">
              {classes.length === 0 ? (
                <p className="text-sm text-slate-500">No active classes available.</p>
              ) : (
                classes.map((cls) => {
                  const isEnrolled = (managingStudent.enrollments || []).some(
                    (e) => Number(e.class_id) === Number(cls.id)
                  );
                  const isBusy = togglingClassId === cls.id;
                  return (
                    <div
                      key={cls.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        isEnrolled
                          ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {cls.title}
                          </p>
                          {isEnrolled ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Enrolled
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {cls.schedule_day} · {formatLKR(cls.monthly_fee_lkr)} / month
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleEnrollment(managingStudent, cls, isEnrolled)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          isEnrolled
                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                      >
                        {isEnrolled ? (
                          <>
                            <UserMinus className="h-3.5 w-3.5" />
                            {isBusy ? 'Updating...' : 'Unenroll'}
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            {isBusy ? 'Updating...' : 'Enroll'}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Register Student Modal */}
      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Register New A/L Student
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStudent} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="Kasun Perera"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="kasun@tuitionpulse.lk"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    School
                  </label>
                  <input
                    type="text"
                    value={form.school}
                    onChange={(e) => setForm({ ...form, school: e.target.value })}
                    placeholder="Royal College, Colombo 07"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    A/L Stream &amp; Batch
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={form.al_stream}
                      onChange={(e) => setForm({ ...form, al_stream: e.target.value })}
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="Physical Science">Physical Science</option>
                      <option value="Biological Science">Biological Science</option>
                      <option value="Commerce">Commerce</option>
                      <option value="Technology">Technology</option>
                      <option value="Arts">Arts</option>
                    </select>
                    <input
                      type="number"
                      value={form.batch_year}
                      onChange={(e) => setForm({ ...form, batch_year: e.target.value })}
                      className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Parent Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.parent_name}
                    onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                    placeholder="Nimal Perera"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Parent WhatsApp (947XXXXXXXX) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.parent_phone}
                    onChange={(e) => setForm({ ...form, parent_phone: e.target.value })}
                    placeholder="94771234567"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Parent Email
                  </label>
                  <input
                    type="email"
                    value={form.parent_email}
                    onChange={(e) => setForm({ ...form, parent_email: e.target.value })}
                    placeholder="parent@example.lk"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Initial Password (default Pulse@2026)
                  </label>
                  <input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Pulse@2026"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Enroll in Classes
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {classes.map((cls) => (
                    <label
                      key={cls.id}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={form.class_ids.includes(cls.id)}
                        onChange={() => toggleClassInForm(cls.id)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      <span className="truncate">{cls.title}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? 'Registering...' : 'Register & Generate QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <StudentQrModal student={qrStudent} onClose={() => setQrStudent(null)} />
    </div>
  );
}
