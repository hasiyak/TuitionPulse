import { render, screen } from '@testing-library/react';
import App from './App';
import { API_BASE_URL, resolveAssetUrl } from './api/client';
import { getNavItemsForRole } from './components/Layout';

test('renders TuitionPulse sign in screen', () => {
  render(<App />);
  expect(screen.getByText(/TuitionPulse/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
});

test('enforces strict role separation and includes profile & student classes navigation', () => {
  const adminIds = getNavItemsForRole('admin').map((i) => i.id);
  expect(adminIds).toContain('users');
  expect(adminIds).toContain('profile');
  expect(adminIds).not.toContain('lms');

  const teacherIds = getNavItemsForRole('teacher').map((i) => i.id);
  expect(teacherIds).toContain('lms');
  expect(teacherIds).toContain('profile');
  expect(teacherIds).not.toContain('users');

  const staffIds = getNavItemsForRole('staff').map((i) => i.id);
  expect(staffIds).toEqual(['attendance', 'fees', 'students', 'profile']);

  const studentIds = getNavItemsForRole('student').map((i) => i.id);
  expect(studentIds).toEqual(['portal', 'student-classes', 'student-lms', 'profile']);
});

test('resolveAssetUrl resolves relative API paths and preserves external URLs', () => {
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  expect(resolveAssetUrl(null)).toBeNull();
  expect(resolveAssetUrl('')).toBeNull();
  expect(resolveAssetUrl('https://cdn.example.com/banner.jpg')).toBe(
    'https://cdn.example.com/banner.jpg'
  );
  expect(resolveAssetUrl('blob:http://localhost:3000/abc')).toBe('blob:http://localhost:3000/abc');
  expect(resolveAssetUrl('/api/v1/classes/1/image?v=123')).toBe(
    `${origin}/api/v1/classes/1/image?v=123`
  );
});
