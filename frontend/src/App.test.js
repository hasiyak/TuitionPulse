import { render, screen } from '@testing-library/react';
import App from './App';

test('renders TuitionPulse sign in screen', () => {
  render(<App />);
  expect(screen.getByText(/TuitionPulse/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
});
