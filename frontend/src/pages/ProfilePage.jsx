import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Mail,
  Phone,
  QrCode,
  Save,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../utils/formatters';

const ROLE_LABELS = {
  admin: 'Institute Admin',
  teacher: 'Teacher',
  staff: 'Staff / Card Marker',
  student: 'Student',
};

function getInitials(name) {
  if (!name) return 'TP';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const isStudent = user?.role === 'student';

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    school: '',
    al_stream: 'Physical Science',
    batch_year: '2026',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);

  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showPwd, setShowPwd] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMessage, setPwdMessage] = useState(null);

  useEffect(() => {
    if (!user) return;
    const stu = user.student || {};
    setForm({
      full_name: user.full_name || '',
      phone: user.phone || '',
      school: stu.school || '',
      al_stream: stu.al_stream || 'Physical Science',
      batch_year: stu.batch_year ? String(stu.batch_year) : '2026',
      parent_name: stu.parent_name || '',
      parent_phone: stu.parent_phone || '',
      parent_email: stu.parent_email || '',
    });
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
      };
      if (isStudent) {
        payload.school = form.school.trim();
        payload.al_stream = form.al_stream;
        payload.batch_year = Number(form.batch_year || 2026);
        payload.parent_name = form.parent_name.trim();
        payload.parent_phone = form.parent_phone.trim();
        payload.parent_email = form.parent_email.trim();
      }
      const res = await api.patch('/auth/me', payload);
      if (res.data?.user) {
        updateUser(res.data.user);
      }
      setProfileMessage({
        type: 'success',
        text: 'Your profile details were updated successfully.',
      });
    } catch (err) {
      setProfileMessage({
        type: 'error',
        text: getApiErrorMessage(err, 'Could not update profile details.'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMessage(null);

    if (pwdForm.new_password.length < 6) {
      setPwdMessage({
        type: 'error',
        text: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdMessage({
        type: 'error',
        text: 'New password and confirmation do not match.',
      });
      return;
    }

    setSavingPwd(true);
    try {
      const res = await api.post('/auth/change-password', {
        current_password: pwdForm.current_password,
        new_password: pwdForm.new_password,
      });
      setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
      setPwdMessage({
        type: 'success',
        text: res.data?.message || 'Password updated successfully.',
      });
    } catch (err) {
      setPwdMessage({
        type: 'error',
        text: getApiErrorMessage(err, 'Failed to change password.'),
      });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sleek Profile Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-950 p-6 text-white shadow-elevated sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-sky-500/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-xl font-bold text-white shadow-lg ring-4 ring-white/15">
              {getInitials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold tracking-tight text-white">
                  {user?.full_name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-100 ring-1 ring-white/25 backdrop-blur-xs">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {ROLE_LABELS[user?.role] || user?.role}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-indigo-200/90">
                <Mail className="h-3.5 w-3.5" />
                {user?.email}
              </p>
            </div>
          </div>

          {isStudent && user?.student ? (
            <div className="flex flex-wrap gap-2">
              <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-xs">
                <span className="block text-[10px] uppercase tracking-wider text-indigo-200">
                  Student Code
                </span>
                <span className="font-mono text-xs font-bold text-white">
                  {user.student.student_code}
                </span>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-xs">
                <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-indigo-200">
                  <QrCode className="h-3 w-3" /> QR Token
                </span>
                <span className="font-mono text-xs font-bold text-white">
                  {user.student.qr_token}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Personal Details Form */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-card dark:border-slate-800 dark:bg-slate-900/95 lg:col-span-2">
          <div className="mb-5 flex items-center gap-2.5 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Personal Details
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Keep your contact details{isStudent ? ', school, and parent information' : ''} up to date
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            {profileMessage ? (
              <div
                className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                  profileMessage.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                }`}
              >
                {profileMessage.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : null}
                <span>{profileMessage.text}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="94771234567"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {isStudent ? (
              <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <GraduationCap className="h-4 w-4 text-indigo-500" />
                  A/L Academic &amp; Parent Details
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      School
                    </label>
                    <input
                      type="text"
                      value={form.school}
                      onChange={(e) => setForm({ ...form, school: e.target.value })}
                      placeholder="Royal College, Colombo 07"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      A/L Stream
                    </label>
                    <select
                      value={form.al_stream}
                      onChange={(e) => setForm({ ...form, al_stream: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="Physical Science">Physical Science</option>
                      <option value="Biological Science">Biological Science</option>
                      <option value="Commerce">Commerce</option>
                      <option value="Technology">Technology</option>
                      <option value="Arts">Arts</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Batch Year
                    </label>
                    <input
                      type="number"
                      min="2020"
                      max="2035"
                      value={form.batch_year}
                      onChange={(e) => setForm({ ...form, batch_year: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Parent Name *
                    </label>
                    <div className="relative">
                      <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={form.parent_name}
                        onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Parent WhatsApp (947...) *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.parent_phone}
                      onChange={(e) => setForm({ ...form, parent_phone: e.target.value })}
                      placeholder="94771234567"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Parent Email
                    </label>
                    <input
                      type="email"
                      value={form.parent_email}
                      onChange={(e) => setForm({ ...form, parent_email: e.target.value })}
                      placeholder="parent@example.lk"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-card dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mb-5 flex items-center gap-2.5 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Change Password
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use at least 6 characters
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            {pwdMessage ? (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  pwdMessage.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                }`}
              >
                {pwdMessage.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : null}
                <span>{pwdMessage.text}</span>
              </div>
            ) : null}

            {[
              {
                key: 'current_password',
                visKey: 'current',
                label: 'Current Password *',
                placeholder: 'Enter current password',
              },
              {
                key: 'new_password',
                visKey: 'next',
                label: 'New Password *',
                placeholder: 'Minimum 6 characters',
              },
              {
                key: 'confirm_password',
                visKey: 'confirm',
                label: 'Confirm New Password *',
                placeholder: 'Re-enter new password',
              },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {field.label}
                </label>
                <div className="relative">
                  <input
                    type={showPwd[field.visKey] ? 'text' : 'password'}
                    required
                    value={pwdForm[field.key]}
                    onChange={(e) => setPwdForm({ ...pwdForm, [field.key]: e.target.value })}
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPwd((prev) => ({ ...prev, [field.visKey]: !prev[field.visKey] }))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={`Toggle ${field.label} visibility`}
                  >
                    {showPwd[field.visKey] ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}

            <button
              type="submit"
              disabled={savingPwd}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <KeyRound className="h-4 w-4" />
              {savingPwd ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
