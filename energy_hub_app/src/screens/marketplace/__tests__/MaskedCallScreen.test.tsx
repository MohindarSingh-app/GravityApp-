import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { UserPreferencesProvider } from '../../../providers/UserPreferencesProvider';
import { MaskedCallScreen } from '../MaskedCallScreen';

jest.mock('../../../components/AppHeader', () => ({
  AppHeader: ({ title }: { title: string }) => {
    const ReactModule = require('react');
    const { Text } = require('react-native');
    return ReactModule.createElement(Text, null, title);
  },
  goBackOrHome: jest.fn(),
}));

describe('MaskedCallScreen', () => {
  it('keeps calling fail-closed and directs partners to private messages without exposing numbers', () => {
    const navigation = { canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() };
    const screen = render(
      <UserPreferencesProvider>
        <MaskedCallScreen
          navigation={navigation}
          route={{
            params: {
              jobId: 7,
              job: {
                id: 7,
                title: 'VFD repair',
                customerPhone: '9876543210',
                partnerPhone: '9123456780',
              },
            },
          }}
        />
      </UserPreferencesProvider>
    );

    expect(screen.getByText('Masked calling is coming soon')).toBeTruthy();
    expect(screen.getByText(/No personal numbers are shared/)).toBeTruthy();
    expect(screen.queryByText('9876543210')).toBeNull();
    expect(screen.queryByText('9123456780')).toBeNull();

    fireEvent.press(screen.getByText('Open job messages'));
    expect(navigation.navigate).toHaveBeenCalledWith('JobMessages', {
      jobId: 7,
      job: expect.objectContaining({ title: 'VFD repair' }),
    });
  });
});
