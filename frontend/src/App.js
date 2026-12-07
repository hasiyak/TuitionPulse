import React, { useEffect, useMemo, useState } from 'react';
import Layout, { getNavItemsForRole } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AttendancePage from './pages/AttendancePage';
import ClassesPage from './pages/ClassesPage';
import FeesPage from './pages/FeesPage';
import LmsPage from './pages/LmsPage';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import ProfilePage from './pages/ProfilePage';
import StudentPortalPage from './pages/StudentPortalPage';
import StudentsPage from './pages/StudentsPage';
import UsersPage from './pages/UsersPage';

const PAGE_META = {
  overview: {
    title: 'Institute Overview',
    subtitle: 'Analytics, LKR revenue split, and session attendance snapshot',
  },
  attendance: {
    title: 'QR Attendance & Absentee Alerts',
    subtitle: 'Live QR card scanning with unpaid fee warnings and parent notifications',
  },
  classes: {
    title: 'Classes & Enrollments',
    subtitle: 'Manage A/L schedules, cover images, LKR monthly fees, and rosters',
  },
  students: {
    title: 'Student Directory',
    subtitle: 'Global student search, QR ID cards, and class enrollment manager',
  },
  fees: {
    title: 'Monthly LKR Fee Tracking',
    subtitle: 'Mark monthly Paid/Unpaid status and print official LKR receipts',
  },
  users: {
    title: 'Teachers & Staff Accounts',
    subtitle: 'Create, edit, and activate or deactivate Teacher and Card Marker accounts',
  },
  lms: {
    title: 'LMS Tutes & Recordings',
    subtitle: 'Upload PDF tutes and publish class video links by month',
  },
  portal: {
    title: 'My QR ID Card & Status',
    subtitle: 'Digital TuitionPulse pass, monthly LKR fees, and attendance history',
  },
  'student-classes': {
    title: 'My Classes & Institute Timetable',
    subtitle: 'Your enrolled A/L classes, halls, lecturers, and full institute schedule',
  },
  'student-lms': {
    title: 'My LMS Tutes & Recordings',
    subtitle: 'Download PDF tutes and watch recordings for your enrolled classes',
  },
  profile: {
    title: 'My Profile & Security',
    subtitle: 'Update your personal details and change your account password',
  },
};

function DashboardShell() {
  const { user, loading, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState(null);

  const allowedTabs = useMemo(() => {
    if (!user?.role) return [];
    return getNavItemsForRole(user.role).map((item) => item.id);
  }, [user?.role]);

  useEffect(() => {
    if (!user?.role) {
      setActiveTab('');
      return;
    }
    if (!activeTab || !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0] || '');
    }
  }, [user?.role, activeTab, allowedTabs]);

  if (loading) {
    return (
      <div className="tp-ambient-bg flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
            Loading TuitionPulse...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <LoginPage />;
  }

  const currentTab = allowedTabs.includes(activeTab) ? activeTab : allowedTabs[0];
  const meta = PAGE_META[currentTab] || { title: 'TuitionPulse', subtitle: '' };

  const handleOpenSession = (sessionObj) => {
    setSelectedSessionId(sessionObj?.id || null);
    setActiveTab('attendance');
  };

  return (
    <Layout
      activeTab={currentTab}
      onSelectTab={(tab) => {
        if (tab !== 'attendance') setSelectedSessionId(null);
        setActiveTab(tab);
      }}
      pageTitle={meta.title}
      pageSubtitle={meta.subtitle}
    >
      {currentTab === 'overview' ? <OverviewPage onOpenSession={handleOpenSession} /> : null}
      {currentTab === 'attendance' ? (
        <AttendancePage initialSessionId={selectedSessionId} />
      ) : null}
      {currentTab === 'classes' ? <ClassesPage /> : null}
      {currentTab === 'students' ? <StudentsPage /> : null}
      {currentTab === 'fees' ? <FeesPage /> : null}
      {currentTab === 'users' && user.role === 'admin' ? <UsersPage /> : null}
      {currentTab === 'lms' && user.role === 'teacher' ? <LmsPage /> : null}
      {currentTab === 'portal' && user.role === 'student' ? (
        <StudentPortalPage section="portal" />
      ) : null}
      {currentTab === 'student-classes' && user.role === 'student' ? (
        <StudentPortalPage section="student-classes" />
      ) : null}
      {currentTab === 'student-lms' && user.role === 'student' ? (
        <StudentPortalPage section="student-lms" />
      ) : null}
      {currentTab === 'profile' ? <ProfilePage /> : null}
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <DashboardShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
