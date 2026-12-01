import { render, screen } from '@testing-library/react';
import App from './App';
import { getNavItemsForRole } from './components/Layout';

test('renders TuitionPulse sign in screen', () => {
  render(<App />);
  expect(screen.getByText(/TuitionPulse/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
});

test('enforces strict role separation in navigation items', () => {
  const adminIds = getNavItemsForRole('admin').map((i) => i.id);
  expect(adminIds).toContain('users');
  expect(adminIds).not.toContain('lms');

  const teacherIds = getNavItemsForRole('teacher').map((i) => i.id);
  expect(teacherIds).toContain('lms');
  expect(teacherIds).not.toContain('users');

  const staffIds = getNavItemsForRole('staff').map((i) => i.id);
  expect(staffIds).toEqual(['attendance', 'fees', 'students']);

  const studentIds = getNavItemsForRole('student').map((i) => i.id);
  expect(studentIds).toEqual(['portal', 'student-lms']);
});
