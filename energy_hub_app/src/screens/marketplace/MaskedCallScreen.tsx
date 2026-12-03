import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { AppHeader, goBackOrHome } from '../../components/AppHeader';
import { registerThemeStyles, theme } from '../../components/theme';
import { useUserPreferences } from '../../providers/UserPreferencesProvider';

interface MaskedCallScreenProps {
  route: { params: { jobId: number; job?: any } };
  navigation: any;
}

export const MaskedCallScreen: React.FC<MaskedCallScreenProps> = ({ route, navigation }) => {
  const { colors } = useUserPreferences();
  const job = route.params.job;
  const jobId = route.params.jobId || job?.id;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader title="Private calling unavailable" subtitle={job?.referenceId || (jobId ? `Job #${jobId}` : undefined)} onBack={() => goBackOrHome(navigation)} />
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.ringWrap}>
            <Text style={styles.phoneIcon}>☎</Text>
          </View>
          <Text style={styles.heroTitle}>Masked calling is coming soon</Text>
          <Text style={styles.heroCopy}>
            Secure calling is unavailable until an India-compliant provider and legal review are complete. No personal numbers are shared. Use private in-app messages meanwhile.
          </Text>
        </View>

        <View style={styles.factsCard}>
          <View style={[styles.factRow, styles.lastFactRow]}>
            <Text style={styles.factLabel}>Job</Text>
            <Text style={styles.factValue}>{job?.title || job?.equipment || 'Service visit'}</Text>
          </View>
        </View>

        <View style={styles.privacyCard}>
          <Text style={styles.privacyIcon}>i</Text>
          <Text style={styles.privacyText}>
            Do not exchange personal numbers. Use the private in-app job conversation instead.
          </Text>
        </View>

        <AppButton
          title="Open job messages"
          onPress={() => navigation.navigate('JobMessages', { jobId, job })}
          disabled={!jobId}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

const build_styles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.primaryBackground },
  page: { padding: theme.spacing.md, paddingBottom: 48 },
  heroCard: { backgroundColor: theme.colors.primaryLight, borderWidth: 1, borderColor: theme.colors.borderStrong, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, alignItems: 'center', marginBottom: theme.spacing.md },
  ringWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.colors.primaryAction, alignItems: 'center', justifyContent: 'center', marginBottom: theme.spacing.sm },
  phoneIcon: { color: theme.colors.white, fontSize: 26, fontWeight: '800' },
  heroTitle: { color: theme.colors.brandInk, fontSize: 15, fontWeight: '800' },
  heroCopy: { color: theme.colors.brandInk, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  factsCard: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.md },
  factRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.divider },
  lastFactRow: { borderBottomWidth: 0 },
  factLabel: { color: theme.colors.secondaryText, fontSize: 12 },
  factValue: { flex: 1, color: theme.colors.mainText, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  privacyCard: { flexDirection: 'row', gap: 8, backgroundColor: theme.colors.surfaceVariant, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.md },
  privacyIcon: { color: theme.colors.brandInk, fontWeight: '800' },
  privacyText: { flex: 1, color: theme.colors.secondaryText, fontSize: 11, lineHeight: 16 },
  activeCard: { backgroundColor: theme.colors.success, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.md },
  activeTitle: { color: theme.colors.white, fontSize: 13, fontWeight: '800' },
  activeCopy: { color: theme.colors.white, fontSize: 12, lineHeight: 17, marginTop: 4 },
  error: { color: theme.colors.error, fontSize: 12, marginBottom: theme.spacing.sm },
});

let styles = build_styles();
registerThemeStyles(() => { styles = build_styles(); });
