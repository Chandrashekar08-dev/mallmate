import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '@/app/App';

describe('Phase 1 & 2: AppShell, ThemeToggle, and Auth/Malls routing', () => {
  it('shows onboarding on first visit and allows skipping to auth', () => {
    localStorage.removeItem('mallmate-onboarded');
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(screen.getByText('Find your way inside any mall')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('Sign in to MallMate')).toBeInTheDocument();
  });

  it('renders bottom navigation tabs and switches theme on Profile page', () => {
    localStorage.setItem('mallmate-onboarded', '1');
    window.history.pushState({}, '', '/malls');
    render(<App />);
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Map' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Parking' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assistant' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Profile and settings' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
