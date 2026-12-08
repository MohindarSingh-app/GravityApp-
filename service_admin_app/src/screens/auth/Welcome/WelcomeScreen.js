import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AuthCanvas } from '../../../components/AuthCanvas';
import { Glyph } from '../../../components/Glyph';

const BUTTON_GRADIENT = [
  '#168BFF',
  '#1078F5',
  '#0B67E8',
  '#0757D8',
  '#064CCB',
  '#0642B9',
];

export function WelcomeScreen() {
  const navigation = useNavigation();
  const { width: screenWidth } = useWindowDimensions();
  const buttonHeight = Math.round(Math.max(54, Math.min(64, screenWidth * 0.15)));
  const buttonFontSize = Math.round(Math.max(17, Math.min(21, screenWidth * 0.05)));

  return (
    <AuthCanvas
      variant="welcome"
      headline={'Service\nAdmin'}
      detail={'Manage Services.\nBuild a Better Society.'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Get Started"
        accessibilityHint="Begin account registration"
        onPress={() => navigation.navigate('Register')}
        style={({ pressed }) => [
          styles.getStarted,
          {
            minHeight: buttonHeight,
            opacity: pressed ? 0.92 : 1,
          },
        ]}
      >
        <View pointerEvents="none" style={styles.gradientStops}>
          {BUTTON_GRADIENT.map((color) => (
            <View key={color} style={[styles.gradientStop, { backgroundColor: color }]} />
          ))}
        </View>
        <View pointerEvents="none" style={styles.getStartedContent}>
          <Glyph name="arrow-forward" color="#FFFFFF" size={28} />
          <Text style={[styles.getStartedText, { fontSize: buttonFontSize }]}>Get Started</Text>
        </View>
      </Pressable>
      <View style={styles.signInRow}>
        <View style={styles.divider} />
        <Text style={styles.signInText}>
          Already registered?{' '}
          <Text
            accessibilityRole="link"
            onPress={() => navigation.navigate('Login')}
            style={styles.signInAction}
          >
            Sign In
          </Text>
        </Text>
        <View style={styles.divider} />
      </View>
    </AuthCanvas>
  );
}

const styles = StyleSheet.create({
  getStarted: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 62,
    paddingHorizontal: 24,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#0A55C7',
    shadowColor: '#0A3F91',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 6,
  },
  gradientStops: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  gradientStop: {
    flex: 1,
  },
  getStartedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  getStartedText: {
    color: '#FFFFFF',
    lineHeight: 26,
    fontWeight: '800',
  },
  signInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 2,
  },
  signInText: {
    color: '#253B5B',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  signInAction: {
    color: '#0757D8',
    fontWeight: '800',
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: '#CDD9EA',
  },
});
