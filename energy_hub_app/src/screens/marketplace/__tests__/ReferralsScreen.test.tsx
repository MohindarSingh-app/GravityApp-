import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { ReferralsScreen } from '../ReferralsScreen';

jest.mock('../../../providers/UserPreferencesProvider', () => {
  const { createThemeColors } = require('../../../components/theme');
  return {
    useUserPreferences: () => ({ colors: createThemeColors('light', 'ocean') }),
  };
});

describe('ReferralsScreen', () => {
  it('shows accepted-service commission details and archives referrals after three services', () => {
    render(<ReferralsScreen navigation={{ goBack: jest.fn() }} />);

    expect(screen.getByText('Demo preview. Referral links and commission amounts shown here are sample data and are not tracked or paid.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: /View Aman Sharma/ }));
    expect(screen.getByText('Electrical inspection')).toBeTruthy();
    expect(screen.getByText('Dec 5, 2026 · 10:25 AM')).toBeTruthy();
    expect(screen.getByText('+₹480')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Close referral details'));
    fireEvent.press(screen.getByRole('tab', { name: 'Archived (1)' }));
    expect(screen.getByRole('button', { name: /View Neha Sharma, Commission limit reached/ })).toBeTruthy();
  });
});
