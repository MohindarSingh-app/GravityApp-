import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { ServiceOptionCard } from './ServiceFields';

jest.mock('../../../components/Button', () => ({ Button: () => null }));
jest.mock('../../../components/Glyph', () => ({ Glyph: () => null }));
jest.mock('../../../components/ManufacturerPicker', () => ({ ManufacturerPicker: () => null }));
jest.mock('../../../components/OptionGroup', () => ({ OptionGroup: () => null }));
jest.mock('../../../components/TextField', () => ({ TextField: () => null }));
jest.mock('../../../components/ui/Select', () => ({ Select: () => null }));
jest.mock('../../../flows/useCatalog', () => ({ useCatalog: () => ({ groups: {} }) }));
jest.mock('../../../components/forms/FormNavigation', () => ({
  useFormNavigationField: () => ({ activate: jest.fn(), advance: jest.fn() }),
}));
jest.mock('../../../theme/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      border: 'gray',
      onAccent: 'white',
      primary: 'blue',
      primaryLight: 'lightblue',
      surface: 'white',
      danger: 'red',
      text: 'black',
    },
    radius: { card: 8, chip: 8 },
    type: { heading: {}, small: {}, label: {}, muted: {} },
  }),
}));

const option = {
  code: 'fault',
  name: 'A long work type name that should stay readable',
  summary: 'A detailed summary that explains the selected work type.',
};

function textNodes(tree) {
  return tree.root.findAllByType(Text);
}

describe('ServiceOptionCard compact selection', () => {
  it('truncates unselected compact text and expands selected text', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <ServiceOptionCard option={option} compact selected={false} onPress={() => {}} />,
      );
    });
    expect(textNodes(tree).map((node) => node.props.numberOfLines)).toEqual([2, 2]);

    await act(async () => {
      tree.update(
        <ServiceOptionCard option={option} compact selected onPress={() => {}} />,
      );
    });
    expect(textNodes(tree).map((node) => node.props.numberOfLines)).toEqual([undefined, undefined]);
    act(() => tree.unmount());
  });
});
