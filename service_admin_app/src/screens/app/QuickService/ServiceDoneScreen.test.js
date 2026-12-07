import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { customerApi } from '../../../api/resources';
import { ServiceDoneScreen } from './ServiceDoneScreen';

let mockRouteParams;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ getParent: () => null, navigate: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: jest.fn(),
}));

jest.mock('../../../api/resources', () => ({
  customerApi: {
    serviceCancellationEstimate: jest.fn(),
    cancelServiceRequest: jest.fn(),
    serviceRequest: jest.fn(),
    servicePayment: jest.fn(),
    serviceRating: jest.fn(),
    decideServiceQuote: jest.fn(),
    completeDemoServicePayment: jest.fn(),
    createServicePaymentLink: jest.fn(),
    submitServiceRating: jest.fn(),
  },
}));

jest.mock('../../../components/Button', () => ({
  Button: ({ title, onPress }) => {
    const ReactModule = require('react');
    const { Pressable: PressableComponent, Text: TextComponent } = require('react-native');
    return ReactModule.createElement(
      PressableComponent,
      { accessibilityLabel: title, onPress },
      ReactModule.createElement(TextComponent, null, title),
    );
  },
}));

jest.mock('../../../components/FlowScreen', () => ({
  FlowScreen: ({ children, footer }) => {
    const ReactModule = require('react');
    const { View: ViewComponent } = require('react-native');
    return ReactModule.createElement(ViewComponent, null, children, footer);
  },
}));

jest.mock('../../../components/EmptyState', () => ({ EmptyState: () => null }));
jest.mock('../../../components/Facts', () => ({ Facts: () => null }));
jest.mock('../../../components/ui/StatusBadge', () => ({ StatusBadge: () => null }));
jest.mock('../../../theme/ThemeContext', () => ({
  useTheme: () => ({
    type: { display: {}, muted: {}, body: {} },
    colors: { success: 'green', surface: 'white', border: 'gray', text: 'black' },
  }),
}));

const request = {
  id: 'request-1',
  requestNumber: 'QS-1',
  status: 'assigned',
  statusLabel: 'Specialist assigned',
  siteName: 'Plant 1',
  companyName: 'Example Industries',
  selections: [],
  answers: [],
};

const estimate = {
  amount: 24,
  totalBillableDistanceKm: 2,
  trackingQuality: 'verified',
};

function renderScreen() {
  let tree;
  act(() => {
    tree = renderer.create(<ServiceDoneScreen />);
  });
  return tree;
}

describe('ServiceDoneScreen cancellation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = {
      serviceRequest: request,
      confirmation: { requestNumber: 'QS-1', serviceRequestId: 'request-1' },
    };
    customerApi.serviceCancellationEstimate.mockResolvedValue({ cancellationEstimate: estimate });
    customerApi.cancelServiceRequest.mockResolvedValue({
      serviceRequest: { ...request, status: 'cancelled', statusLabel: 'Cancelled' },
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the live estimate and sends the customer-confirmed amount', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = renderScreen();
    const cancelAction = tree.root.findByProps({ accessibilityLabel: 'Cancel request' });

    await act(async () => {
      await cancelAction.props.onPress();
    });

    expect(customerApi.serviceCancellationEstimate).toHaveBeenCalledWith('request-1');
    expect(alertSpy).toHaveBeenCalledWith(
      'Review cancellation estimate',
      expect.stringContaining('₹24'),
      expect.any(Array),
    );

    const actions = alertSpy.mock.calls[0][2];
    await act(async () => {
      await actions.find((action) => action.text === 'Confirm cancellation').onPress();
    });

    expect(customerApi.cancelServiceRequest).toHaveBeenCalledWith('request-1', {
      note: 'Cancelled by customer from Quick Service.',
      confirmCancellationFee: true,
      expectedCancellationFee: 24,
    });
    expect(tree.root.findAllByType(Text).some((node) =>
      String(node.props.children).includes('Cancelled'))).toBe(true);
    act(() => tree.unmount());
  });

  it('asks the customer to confirm again when the tracked travel estimate changes', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const changedEstimate = { ...estimate, amount: 36, totalBillableDistanceKm: 3 };
    const conflict = Object.assign(new Error('Estimate changed'), {
      code: 'CANCELLATION_FEE_CHANGED',
      details: changedEstimate,
    });
    customerApi.cancelServiceRequest
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({
        serviceRequest: { ...request, status: 'cancelled', statusLabel: 'Cancelled' },
      });
    const tree = renderScreen();
    const cancelAction = tree.root.findByProps({ accessibilityLabel: 'Cancel request' });

    await act(async () => {
      await cancelAction.props.onPress();
    });
    const firstConfirm = alertSpy.mock.calls[0][2]
      .find((action) => action.text === 'Confirm cancellation');
    await act(async () => {
      await firstConfirm.onPress();
    });

    expect(alertSpy).toHaveBeenCalledTimes(2);
    expect(alertSpy.mock.calls[1][1]).toContain('₹36');
    const updatedConfirm = alertSpy.mock.calls[1][2]
      .find((action) => action.text === 'Confirm cancellation');
    await act(async () => {
      await updatedConfirm.onPress();
    });

    expect(customerApi.cancelServiceRequest).toHaveBeenLastCalledWith('request-1', {
      note: 'Cancelled by customer from Quick Service.',
      confirmCancellationFee: true,
      expectedCancellationFee: 36,
    });
    act(() => tree.unmount());
  });
});
