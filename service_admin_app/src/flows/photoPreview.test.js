import { act, create } from 'react-test-renderer';
import { Image, Modal } from 'react-native';
import { PhotoPreviewGrid } from '../components/ui/PhotoPreviewGrid';

jest.mock('../theme/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      danger: '#ff0000',
      onDanger: '#ffffff',
      surface: '#ffffff',
      surfaceSecondary: '#eeeeee',
    },
    radius: { input: 8 },
    type: { small: {} },
  }),
}));

jest.mock('../components/Glyph', () => ({ Glyph: () => null }));

describe('photo previews', () => {
  it('opens the selected photo in a full-size modal and removes by index', () => {
    const onRemove = jest.fn();
    const photo = { fileName: 'fault.jpg', previewUri: 'file:///fault.jpg' };
    let tree;
    act(() => {
      tree = create(<PhotoPreviewGrid photos={[photo]} onRemove={onRemove} />);
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Preview fault.jpg' }).props.onPress();
    });

    const modal = tree.root.findByType(Modal);
    expect(modal.props.visible).toBe(true);
    expect(tree.root.findAllByType(Image).some((image) => (
      image.props.resizeMode === 'contain'
      && image.props.source.uri === photo.previewUri
    ))).toBe(true);

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Remove fault.jpg' }).props.onPress();
    });
    expect(onRemove).toHaveBeenCalledWith(0);

    act(() => tree.unmount());
  });
});
