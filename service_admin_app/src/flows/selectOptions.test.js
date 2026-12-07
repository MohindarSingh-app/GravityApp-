import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { Select } from '../components/ui/Select';

jest.mock('../components/ui/BottomSheet', () => {
  const ReactModule = require('react');
  return {
    BottomSheet: ({ visible, children }) => (
      visible ? ReactModule.createElement(ReactModule.Fragment, null, children) : null
    ),
  };
});

jest.mock('../components/forms/FormNavigation', () => ({
  useFormNavigationField: () => ({ activate: jest.fn(), advance: jest.fn() }),
}));

jest.mock('../components/Glyph', () => ({
  Glyph: () => null,
}));

jest.mock('../theme/ThemeContext', () => {
  const { createColors, createType, radius } = require('../theme/tokens');
  const colors = createColors();
  return {
    useTheme: () => ({ colors, type: createType(colors), radius }),
  };
});

describe('Select option loading and selection', () => {
  it('shows loading rather than an unavailable-options error while choices load', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <Select label="Industry" value="" options={[]} loading onChange={jest.fn()} />,
      );
    });

    expect(renderer.root.findByProps({ accessibilityLabel: 'Industry' }).props.accessibilityState.disabled).toBe(true);
    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === 'Loading choices…')).toBe(true);
    expect(renderer.root.findAllByType(Text).some((node) => (
      typeof node.props.children === 'string' && node.props.children.includes('Choices are not available')
    ))).toBe(false);
    act(() => renderer.unmount());
  });

  it('opens populated choices and returns the selected value', () => {
    const onChange = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <Select
          label="Industry"
          value=""
          options={[{ value: 'manufacturing', label: 'Manufacturing' }]}
          onChange={onChange}
        />,
      );
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: 'Industry' }).props.onPress();
    });
    const option = renderer.root.findAll((node) => (
      node.props.accessibilityState
      && typeof node.props.accessibilityState.selected === 'boolean'
    ))[0];
    act(() => option.props.onPress());

    expect(onChange).toHaveBeenCalledWith('manufacturing');
    act(() => renderer.unmount());
  });
});
