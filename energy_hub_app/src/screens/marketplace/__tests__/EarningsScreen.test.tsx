import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { UserPreferencesProvider } from '../../../providers/UserPreferencesProvider';
import { EarningsScreen } from '../EarningsScreen';

const mockGetEarningsSummary = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockListEarnings = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockListDisputes = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock('../../../services/api', () => ({
  apiService: {
    getEarningsSummary: (...args: unknown[]) => mockGetEarningsSummary(...args),
    listEarnings: (...args: unknown[]) => mockListEarnings(...args),
    listDisputes: (...args: unknown[]) => mockListDisputes(...args),
  },
}));

jest.mock('../../../providers/UserPreferencesProvider', () => ({
  useUserPreferences: () => ({
    colors: {
      background: '#ffffff',
      primary: '#155eef',
    },
  }),
  UserPreferencesProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../../../providers/AuthProvider', () => ({
  useAuth: () => ({ user: { role: 'service_partner' }, previewRole: null }),
}));

jest.mock('../../../components/AppHeader', () => ({
  AppHeader: () => null,
}));

describe('EarningsScreen', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps earnings visible and reports a dispute-list error independently', async () => {
    mockGetEarningsSummary.mockResolvedValue({
      data: { totalNet: 1000, pendingAmount: 300 },
    });
    mockListEarnings.mockResolvedValue({ data: [] });
    mockListDisputes.mockRejectedValue({
      response: { data: { message: 'Dispute service unavailable.' } },
    });

    render(
      <UserPreferencesProvider>
        <EarningsScreen navigation={{}} />
      </UserPreferencesProvider>,
    );

    await new Promise<void>((resolve) => setImmediate(() => resolve()));

    expect(JSON.stringify(screen.toJSON())).toContain('All-time net earnings');
    expect(JSON.stringify(screen.toJSON())).toContain('Dispute service unavailable');
  });
});
