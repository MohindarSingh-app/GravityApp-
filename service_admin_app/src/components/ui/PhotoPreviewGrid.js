import { useState } from 'react';
import {
  Image,
  Modal as NativeModal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Glyph } from '../Glyph';

export function PhotoPreviewGrid({ photos = [], onRemove }) {
  const { colors, type, radius } = useTheme();
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  if (!photos.length) return null;

  return (
    <>
      <View style={styles.grid}>
        {photos.map((photo, index) => {
          const uri = photo.previewUri || photo.uri;
          const label = photo.fileName || `Photo ${index + 1}`;
          const removeIndex = photo.attachmentIndex === undefined ? index : photo.attachmentIndex;
          return (
            <View key={`${label}-${index}`} style={styles.item}>
              {uri ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${label}`}
                  onPress={() => setSelectedPhoto(photo)}
                  style={[styles.imageFrame, { borderRadius: radius.input }]}
                >
                  <Image source={{ uri }} style={styles.image} resizeMode="cover" />
                </Pressable>
              ) : (
                <View style={[styles.missing, { backgroundColor: colors.surfaceSecondary, borderRadius: radius.input }]}>
                  <Text style={[type.small, styles.missingText]}>Preview unavailable</Text>
                </View>
              )}
              {onRemove ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${label}`}
                  onPress={() => onRemove(removeIndex)}
                  hitSlop={8}
                  style={[styles.remove, { backgroundColor: colors.danger, borderColor: colors.surface }]}
                >
                  <Glyph name="close" color={colors.onDanger} size={12} />
                </Pressable>
              ) : null}
              {photo.fileName ? (
                <Text style={[type.small, styles.caption]} numberOfLines={1}>{photo.fileName}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <ImagePreviewModal
        visible={Boolean(selectedPhoto)}
        uri={selectedPhoto && (selectedPhoto.previewUri || selectedPhoto.uri)}
        title={selectedPhoto && selectedPhoto.fileName}
        onClose={() => setSelectedPhoto(null)}
      />
    </>
  );
}

export function ImagePreviewModal({ visible, uri, title, onClose }) {
  const { width, height } = useWindowDimensions();
  if (!visible || !uri) return null;

  return (
    <NativeModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modal}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close image preview"
          onPress={onClose}
          style={styles.backdrop}
        />
        <View accessibilityViewIsModal style={styles.modalContent}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close image preview"
            onPress={onClose}
            hitSlop={10}
            style={styles.closeButton}
          >
            <Glyph name="close" color="#FFFFFF" size={22} />
          </Pressable>
          <Image
            source={{ uri }}
            resizeMode="contain"
            style={{ width: width - 32, height: Math.max(220, height - 160) }}
            accessibilityLabel={title || 'Photo preview'}
          />
          {title ? <Text style={styles.title} numberOfLines={1}>{title}</Text> : null}
        </View>
      </View>
    </NativeModal>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  item: {
    width: 96,
    gap: 4,
    position: 'relative',
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 1,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  missing: {
    width: '100%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  missingText: {
    textAlign: 'center',
  },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    maxWidth: '100%',
  },
  modal: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingTop: 40,
  },
  closeButton: {
    position: 'absolute',
    zIndex: 1,
    top: 0,
    right: 8,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    maxWidth: '90%',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
