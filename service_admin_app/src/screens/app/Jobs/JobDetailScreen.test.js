import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { customerApi, fieldApi } from '../../../api/resources';
import { JobDetailScreen } from './JobDetailScreen';

let mockRouteParams;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (callback) => require('react').useEffect(callback, [callback]),
}));

jest.mock('../../../api/resources', () => ({
  customerApi: {
    decideServiceQuote: jest.fn(),
  },
  fieldApi: {
    job: jest.fn(),
    jobs: jest.fn(),
  },
}));

jest.mock('../../../components/AppBar', () => ({ AppBar: () => null }));
jest.mock('../../../components/Banner', () => ({ Banner: () => null }));
jest.mock('../../../components/Skeleton', () => ({ SkeletonStack: () => null }));
jest.mock('../../../components/Screen', () => ({
  Screen: ({ children }) => {
    const ReactModule = require('react');
    const { View: ViewComponent } = require('react-native');
    return ReactModule.createElement(ViewComponent, null, children);
  },
}));
jest.mock('../../../components/ui/Card', () => ({
  Card: ({ children }) => {
    const ReactModule = require('react');
    const { View: ViewComponent } = require('react-native');
    return ReactModule.createElement(ViewComponent, null, children);
  },
}));
jest.mock('../../../components/ui/StatusBadge', () => ({
  StatusBadge: ({ label }) => {
    const ReactModule = require('react');
    const { Text: TextComponent } = require('react-native');
    return ReactModule.createElement(TextComponent, null, label);
  },
}));
jest.mock('../../../components/Button', () => ({
  Button: ({ title, onPress, loading }) => {
    const ReactModule = require('react');
    const { Pressable: PressableComponent, Text: TextComponent } = require('react-native');
    return ReactModule.createElement(
      PressableComponent,
      { accessibilityLabel: title, onPress, disabled: loading },
      ReactModule.createElement(TextComponent, null, title),
    );
  },
}));
jest.mock('../../../theme/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      background: 'white',
      border: 'gray',
      success: 'green',
      surface: 'white',
      text: 'black',
      textSecondary: 'gray',
      textTertiary: 'gray',
    },
    type: { heading: {}, small: {} },
  }),
}));

const pendingQuote = {
  id: 'quote-1',
  revision: 1,
  status: 'pending_customer',
  serviceCharge: 1000,
  partsTotal: 250,
  subtotalAmount: 1250,
  gstRate: 0,
  gstAmount: 0,
  totalAmount: 1250,
  parts: [{ name: 'Fuse', quantity: 1, lineTotal: 250 }],
};

async function renderScreen() {
  let tree;
  await act(async () => {
    tree = renderer.create(<JobDetailScreen />);
    await new Promise((resolve) => setImmediate(resolve));
  });
  return tree;
}

function screenText(tree) {
  return tree.root.findAllByType(Text).map((node) => node.props.children).join(' ');
}

describe('JobDetailScreen Quick Service estimate decision', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = {
      jobId: 'qs:request-1',
      job: { id: 'qs:request-1', source: 'quick_service' },
    };
    fieldApi.job.mockResolvedValue({
      job: {
        ...mockRouteParams.job,
        status: 'in_progress',
        estimateAmount: pendingQuote.totalAmount,
        quote: pendingQuote,
      },
    });
    customerApi.decideServiceQuote.mockImplementation(async (_id, { decision }) => ({
      serviceRequest: {
        status: 'in_progress',
        quote: { ...pendingQuote, status: decision === 'approve' ? 'approved' : 'rejected' },
      },
    }));
  });

  it('shows the pending estimate and submits customer approval', async () => {
    const tree = await renderScreen();
    let text = screenText(tree);
    expect(text).toContain('Total if approved');
    expect(text).toContain('Approve estimate');
    expect(text).toContain('Decline estimate · visit fee only');

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Approve estimate' }).props.onPress();
      await Promise.resolve();
    });

    expect(customerApi.decideServiceQuote).toHaveBeenCalledWith('request-1', { decision: 'approve' });
    text = screenText(tree);
    expect(text).toContain('Estimate approved. The partner can continue the work.');
    expect(text).not.toContain('Approve estimate');
    act(() => tree.unmount());
  });

  it('submits customer decline for a pending estimate', async () => {
    const tree = await renderScreen();

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Decline estimate · visit fee only' }).props.onPress();
      await Promise.resolve();
    });

    expect(customerApi.decideServiceQuote).toHaveBeenCalledWith('request-1', { decision: 'reject' });
    expect(screenText(tree)).toContain('Estimate declined. Only the server-calculated visit/travel fee applies.');
    act(() => tree.unmount());
  });
});
