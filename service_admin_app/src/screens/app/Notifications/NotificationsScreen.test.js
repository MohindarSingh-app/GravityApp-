import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { customerApi, notificationApi } from '../../../api/resources';
import { NotificationsScreen } from './NotificationsScreen';

const mockNavigation = { goBack: jest.fn(), navigate: jest.fn() };

jest.mock('@react-navigation/native', () => {
  const ReactModule = require('react');
  return {
    useNavigation: () => mockNavigation,
    useFocusEffect: (callback) => ReactModule.useEffect(() => {
      callback();
    }, [callback]),
  };
});

jest.mock('../../../api/resources', () => ({
  customerApi: {
    serviceRequest: jest.fn(),
    decideServiceQuote: jest.fn(),
    repairTicket: jest.fn(),
    setRepairTicketStatus: jest.fn(),
  },
  notificationApi: {
    list: jest.fn(),
    markRead: jest.fn(),
  },
}));

jest.mock('../../../components/AppBar', () => ({ AppBar: () => null }));
jest.mock('../../../components/Banner', () => ({ Banner: () => null }));
jest.mock('../../../components/EmptyState', () => ({ EmptyState: () => null }));
jest.mock('../../../components/Glyph', () => ({ Glyph: () => null }));
jest.mock('../../../components/Screen', () => ({
  Screen: ({ children, header }) => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, null, header, children);
  },
}));
jest.mock('../../../components/ui/Card', () => ({
  Card: ({ children }) => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, null, children);
  },
}));
jest.mock('../../../components/Facts', () => ({
  Facts: ({ rows }) => {
    const ReactModule = require('react');
    const { Text, View } = require('react-native');
    return ReactModule.createElement(
      View,
      null,
      rows.map((row) => ReactModule.createElement(Text, { key: row.label }, `${row.label}: ${row.value}`)),
    );
  },
}));
jest.mock('../../../components/Button', () => ({
  Button: ({ title, onPress }) => {
    const ReactModule = require('react');
    const { Pressable, Text } = require('react-native');
    return ReactModule.createElement(
      Pressable,
      { accessibilityRole: 'button', accessibilityLabel: title, onPress },
      ReactModule.createElement(Text, null, title),
    );
  },
}));
jest.mock('../../../theme/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      primary: 'blue',
      primaryLight: 'lightblue',
      surface: 'white',
      surfaceSecondary: 'gray',
      border: 'gray',
      textTertiary: 'gray',
      textSecondary: 'gray',
      overlay: 'black',
      danger: 'red',
    },
    type: { display: {}, muted: {}, heading: {}, small: {}, body: {} },
  }),
}));

const quoteNotification = {
  id: 'service-quote:quote-1',
  action: 'customer.service.quote.pending',
  title: 'Estimate awaiting your approval',
  message: 'Partner estimate for request QS-2026-000001 · ₹1,250',
  entityType: 'service_quote',
  entityId: 'request-1',
  createdAt: '2026-12-08T11:00:00.000Z',
  isRead: false,
};

const serviceRequest = {
  id: 'request-1',
  requestNumber: 'QS-2026-000001',
  quote: {
    id: 'quote-1',
    revision: 1,
    status: 'pending_customer',
    serviceCharge: 1000,
    partsTotal: 250,
    totalAmount: 1250,
    parts: [{ name: 'Cooling fan', quantity: 1, lineTotal: 250 }],
  },
};

describe('NotificationsScreen service estimate actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    notificationApi.list.mockResolvedValue({ notifications: [quoteNotification] });
    customerApi.serviceRequest.mockResolvedValue({ serviceRequest });
    customerApi.decideServiceQuote.mockResolvedValue({
      serviceRequest: {
        ...serviceRequest,
        quote: { ...serviceRequest.quote, status: 'approved' },
      },
    });
  });

  it('opens a pending estimate from the bell inbox and approves it there', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<NotificationsScreen />);
    });
    const item = tree.root.findByProps({
      accessibilityLabel: 'Unread notification: Estimate awaiting your approval',
    });
    await act(async () => item.props.onPress());

    expect(customerApi.serviceRequest).toHaveBeenCalledWith('request-1');
    expect(tree.root.findByProps({ accessibilityLabel: 'Approve estimate' })).toBeDefined();
    expect(tree.root.findByProps({ accessibilityLabel: 'Decline service · visit fee applies' })).toBeDefined();
    expect(notificationApi.markRead).not.toHaveBeenCalled();

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Approve estimate' }).props.onPress();
    });
    expect(customerApi.decideServiceQuote).toHaveBeenCalledWith('request-1', { decision: 'approve' });
    expect(tree.root.findAllByType(require('react-native').Text).some((node) =>
      node.props.children === 'Estimate approved.')).toBe(true);
    act(() => tree.unmount());
  });
});
