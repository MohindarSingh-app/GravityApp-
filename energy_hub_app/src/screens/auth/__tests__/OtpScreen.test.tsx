import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { OtpScreen } from '../OtpScreen';
import { UserPreferencesProvider } from '../../../providers/UserPreferencesProvider';

const mockLogin = jest.fn<(...args: unknown[]) => Promise<void>>();
const mockVerifyOtp = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock('../../../providers/AuthProvider', () => ({
  useAuth: () => ({ login: mockLogin }),
}));

jest.mock('../../../services/api', () => ({
  apiService: {
    verifyOtp: (...args: unknown[]) => mockVerifyOtp(...args),
    loginRequestOtp: jest.fn(),
  },
}));

jest.mock('../../../../../shared/api-config', () => ({ DEMO_MODE_ENABLED: false }));

describe('OtpScreen', () => {
  it('shows and fills a server-provided development OTP without demo-build mode', () => {
    const navigation = { replace: jest.fn() };
    const screen = render(
      <UserPreferencesProvider>
        <OtpScreen
          route={{ params: { mobile: '9000000015', purpose: 'login', devOtp: '482910' } }}
          navigation={navigation}
        />
      </UserPreferencesProvider>
    );

    expect(screen.getByText('Development OTP: 482910 · Tap to fill')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Fill development OTP'));
    expect(screen.getByLabelText('One-time password').props.value).toBe('482910');
  });

  it('routes a provisioned administrator to dispatcher scheduling', async () => {
    mockLogin.mockResolvedValue(undefined);
    mockVerifyOtp.mockResolvedValue({
      success: true,
      data: {
        token: 'admin-token',
        refreshToken: 'admin-refresh-token',
        user: {
          id: 8,
          mobile: '9000000015',
          email: 'admin@example.com',
          role: 'admin',
          status: 'approved',
        },
        requiresRegistration: false,
      },
    });
    const navigation = { replace: jest.fn() };
    const screen = render(
      <UserPreferencesProvider>
        <OtpScreen
          route={{ params: { mobile: '9000000015', purpose: 'login' } }}
          navigation={navigation}
        />
      </UserPreferencesProvider>
    );

    fireEvent.changeText(screen.getByLabelText('One-time password'), '123456');
    fireEvent.press(screen.getByText('Verify & Continue'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith(
      'admin-token',
      expect.objectContaining({ id: 8, role: 'admin' }),
      { name: 'AdminSchedule' },
    ));
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('clears the exhausted OTP and shows the server attempt-limit message', async () => {
    mockVerifyOtp.mockRejectedValue({
      response: { data: { message: 'Too many incorrect attempts. Request a new OTP.' } },
    });
    const navigation = { replace: jest.fn() };
    const screen = render(
      <UserPreferencesProvider>
        <OtpScreen
          route={{ params: { mobile: '9000000015', purpose: 'login', devOtp: '482910' } }}
          navigation={navigation}
        />
      </UserPreferencesProvider>
    );

    fireEvent.press(screen.getByLabelText('Fill development OTP'));
    fireEvent.press(screen.getByText('Verify & Continue'));

    await waitFor(() => {
      expect(screen.getByText('Too many incorrect attempts. Request a new OTP.')).toBeTruthy();
      expect(screen.getByLabelText('One-time password').props.value).toBe('');
    });
  });
});
